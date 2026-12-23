import { HttpException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { inspectInstagramExport } from "@creator-pulse/video";
import { hasInstagramTestNarrationCredit } from "@creator-pulse/contracts";
import type {
  InstagramPublishFailure,
  InstagramPublishStatus,
} from "@creator-pulse/contracts";
import type { VideoService } from "../video/video.service.js";
import type { InstagramMediaHandoff } from "./media-handoff.js";
import {
  MetaPublishError,
  type InstagramPublishProvider,
  type PublishAccess,
} from "./publish-provider.js";
import { publishPollInterval } from "./publish.service.js";
import { verifyInstagramDelivery } from "./verify-delivery.js";
import type {
  InstagramPublishJob,
  InstagramPublishStore,
} from "./publish-store.js";

const maxPolls = 5;
const leaseMs = 120_000;

export class InstagramPublishRunner {
  constructor(
    private readonly store: Pick<
      InstagramPublishStore,
      "claim" | "save" | "release" | "get"
    >,
    private readonly videos: Pick<VideoService, "readExportOutput">,
    private readonly handoff: Pick<
      InstagramMediaHandoff,
      "issue" | "revokeJob"
    > | null,
    private readonly access: (owner: string) => Promise<PublishAccess | null>,
    private readonly provider: InstagramPublishProvider,
    private readonly enabled: () => boolean,
    private readonly now = Date.now,
    private readonly verifyDelivery = verifyInstagramDelivery,
    private readonly directUpload = false,
    private readonly inspect: (
      bytes: Buffer,
      ffprobe?: string,
    ) => Promise<{ passes: boolean }> = inspectInstagramExport,
  ) {}

  async process(id: string) {
    const lease = randomUUID();
    const job = await this.store.claim(id, lease, this.now(), leaseMs);
    if (!job) return;
    const save = (change: Parameters<InstagramPublishStore["save"]>[3]) =>
      this.store.save(id, lease, this.now(), change);
    try {
      switch (job.status) {
        case "queued":
          await this.create(job, save);
          break;
        case "creating":
          await this.fail(save, "container_unknown");
          break;
        case "processing":
          await this.poll(job, save, false);
          break;
        case "publishing":
        case "checking":
          await this.poll(job, save, true);
          break;
        case "published":
          await this.resolvePermalink(job, save);
          break;
      }
    } finally {
      try {
        const current = await this.store.get(job.owner, job._id);
        if (
          current?.leaseId === lease &&
          current.status !== "creating" &&
          current.status !== "processing"
        )
          await this.handoff?.revokeJob(job.owner, job._id, job.attemptId);
      } catch {
        // The grant reader also checks job state. Mongo TTL removes leftovers.
      }
      await this.store.release(id, lease);
    }
  }

  private async destination(job: InstagramPublishJob, readOnly = false) {
    const access = await this.access(job.owner);
    if (
      !access ||
      access.accountId !== job.accountId ||
      access.businessId !== job.businessId ||
      (!readOnly && access.connectionId !== job.connectionId)
    )
      return null;
    return access;
  }

  private async hasExport(job: InstagramPublishJob) {
    try {
      const { media, export: output } = await this.videos.readExportOutput(
        job.owner,
        job.projectId,
        job.exportId,
      );
      return (
        media._id === job.mediaId &&
        media.sha256 === job.sourceSha256 &&
        media.mimeType === "video/mp4" &&
        (output.manifest.narration.synthesis?.license !==
          "noncommercial_test" ||
          (this.directUpload &&
            process.env.INSTAGRAM_NONCOMMERCIAL_TEST_ENABLED === "true" &&
            hasInstagramTestNarrationCredit(job.caption)))
      );
    } catch (error) {
      if (
        error instanceof HttpException &&
        [400, 404, 409, 410].includes(error.getStatus())
      )
        return false;
      throw error;
    }
  }

  private fail(save: Save, failure: InstagramPublishFailure) {
    const status: InstagramPublishStatus =
      failure === "connection_changed"
        ? "reconnect_required"
        : failure === "container_expired"
          ? "expired"
          : "failed";
    return save({ status, failure, retryable: true, nextRunAt: null });
  }

  private failure(
    error: unknown,
    fallback: InstagramPublishFailure,
  ): InstagramPublishFailure {
    if (error instanceof MetaPublishError) {
      if (error.kind === "authorization") return "connection_changed";
      if (error.kind === "rate_limit") return "rate_limited";
    }
    return fallback;
  }

  private async quota(access: PublishAccess) {
    try {
      const { used, limit } = await this.provider.quota(access);
      return used < limit ? null : "quota_reached";
    } catch (error) {
      return this.failure(error, "integration_unavailable");
    }
  }

  private async create(job: InstagramPublishJob, save: Save) {
    if (!this.enabled() || (!this.handoff && !this.directUpload))
      return save({ nextRunAt: this.now() + publishPollInterval });
    const access = await this.destination(job);
    if (!access) return this.fail(save, "connection_changed");
    if (!(await this.hasExport(job)))
      return this.fail(save, "export_unavailable");
    const quota = await this.quota(access);
    if (quota) return this.fail(save, quota);
    if (!(await save({ status: "creating" }))) return;
    if (this.directUpload) return this.uploadLocal(job, save, access);
    let grant: Awaited<ReturnType<InstagramMediaHandoff["issue"]>>;
    try {
      grant = await this.handoff!.issue({
        owner: job.owner,
        jobId: job._id,
        attemptId: job.attemptId,
        projectId: job.projectId,
        exportId: job.exportId,
        connectionId: job.connectionId,
        sourceSha256: job.sourceSha256,
      });
    } catch {
      return this.fail(
        save,
        (await this.destination(job))
          ? "export_unavailable"
          : "connection_changed",
      );
    }
    try {
      await this.verifyDelivery(grant.url, job.sourceSha256);
    } catch {
      return this.fail(save, "integration_unavailable");
    }
    const fence = await save({});
    if (!fence) return;
    if (!this.enabled()) return this.fail(save, "integration_unavailable");
    const current = await this.destination(job);
    if (!current || current.token !== access.token)
      return this.fail(save, "connection_changed");
    if (this.now() >= fence.leaseUntil) return;
    let containerId: string;
    try {
      containerId = await this.provider.create(current, {
        videoUrl: grant.url,
        caption: job.caption,
        shareToFeed: job.shareToFeed,
      });
    } catch (error) {
      const fallback =
        error instanceof MetaPublishError && error.kind === "rejected"
          ? "container_failed"
          : "container_unknown";
      return this.fail(save, this.failure(error, fallback));
    }
    return save({
      status: "processing",
      containerId,
      polls: 0,
      nextRunAt: this.now(),
    });
  }

  private async uploadLocal(
    job: InstagramPublishJob,
    save: Save,
    access: PublishAccess,
  ) {
    try {
      if (!this.provider.createUpload || !this.provider.upload)
        return this.fail(save, "integration_unavailable");
      const output = await this.videos.readExportOutput(
        job.owner,
        job.projectId,
        job.exportId,
      );
      if (
        output.media.sha256 !== job.sourceSha256 ||
        output.media._id !== job.mediaId ||
        !(
          await this.inspect(
            output.bytes,
            process.env.VIDEO_FFPROBE_PATH ?? "ffprobe",
          )
        ).passes
      )
        return this.fail(save, "export_unavailable");
      const current = await this.destination(job);
      const fence = await save({});
      if (!fence || this.now() >= fence.leaseUntil) return;
      if (!this.enabled()) return this.fail(save, "integration_unavailable");
      if (!current || current.token !== access.token)
        return this.fail(save, "connection_changed");
      const containerId = await this.provider.createUpload(current, {
        caption: job.caption,
        shareToFeed: job.shareToFeed,
      });
      // Save the container before sending bytes so recovery always follows this upload.
      const uploading = await save({
        status: "processing",
        containerId,
        polls: 0,
        nextRunAt: this.now(),
      });
      if (!uploading || this.now() >= uploading.leaseUntil) return;
      if (!this.enabled()) return this.fail(save, "integration_unavailable");
      const beforeUpload = await this.destination(job);
      if (!beforeUpload || beforeUpload.token !== current.token)
        return this.fail(save, "connection_changed");
      await this.provider.upload(current, containerId, output.bytes);
      return save({ nextRunAt: this.now() });
    } catch {
      return this.fail(save, "container_failed");
    }
  }

  private async poll(job: InstagramPublishJob, save: Save, submitted: boolean) {
    if (!submitted && !this.enabled())
      return save({ nextRunAt: this.now() + publishPollInterval });
    const access = await this.destination(job, submitted);
    if (!access) {
      if (submitted)
        return save({
          status: "checking",
          failure: "connection_changed",
          nextRunAt: null,
        });
      return this.fail(save, "connection_changed");
    }
    if (!job.containerId)
      return submitted
        ? save({
            status: "checking",
            failure: "checking_needed",
            nextRunAt: null,
          })
        : this.fail(save, "container_unknown");
    let status: Awaited<ReturnType<InstagramPublishProvider["status"]>>;
    try {
      status = await this.provider.status(access, job.containerId);
    } catch (error) {
      const failure = this.failure(
        error,
        submitted ? "checking_needed" : "processing_timeout",
      );
      if (failure === "connection_changed")
        return submitted
          ? save({ status: "checking", failure, nextRunAt: null })
          : this.fail(save, failure);
      return this.schedulePoll(job, save, submitted, failure);
    }
    if (status === "PUBLISHED") return this.published(save, null);
    if (status === "ERROR") {
      // The live smoke saw a failed container later report ready with truncated media.
      // After submission an error is ambiguous. Only poll that same container.
      if (submitted)
        return this.schedulePoll(job, save, true, "checking_needed");
      return this.fail(save, "container_failed");
    }
    if (status === "EXPIRED") return this.fail(save, "container_expired");
    if (status === "FINISHED" && !submitted)
      return this.publish(job, save, access, job.containerId);
    return this.schedulePoll(
      job,
      save,
      submitted,
      submitted ? "checking_needed" : "processing_timeout",
    );
  }

  private schedulePoll(
    job: InstagramPublishJob,
    save: Save,
    submitted: boolean,
    failure: InstagramPublishFailure,
  ) {
    const polls = job.polls + 1;
    if (polls < maxPolls)
      return save({
        status: submitted ? "checking" : "processing",
        polls,
        failure: failure === "rate_limited" ? failure : null,
        nextRunAt: this.now() + publishPollInterval,
      });
    if (!submitted) return this.fail(save, failure);
    return save({
      status: "checking",
      failure,
      retryable: false,
      polls,
      nextRunAt: null,
    });
  }

  private async publish(
    job: InstagramPublishJob,
    save: Save,
    access: PublishAccess,
    containerId: string,
  ) {
    if (!(await this.hasExport(job)))
      return this.fail(save, "export_unavailable");
    const quota = await this.quota(access);
    if (quota) return this.fail(save, quota);
    if (!this.enabled())
      return save({ nextRunAt: this.now() + publishPollInterval });
    // This write is the point of no return. A recovered publishing job only checks Meta.
    const fence = await save({
      status: "publishing",
      polls: 0,
      failure: null,
      nextRunAt: this.now() + publishPollInterval,
    });
    if (!fence) return;
    const current = await this.destination(job);
    if (!current || current.token !== access.token)
      return this.fail(save, "connection_changed");
    if (!this.enabled()) return this.fail(save, "integration_unavailable");
    if (this.now() >= fence.leaseUntil) return;
    let mediaId: string;
    try {
      mediaId = await this.provider.publish(current, containerId);
    } catch (error) {
      // Even a provider error can follow a committed publish. Reconcile the same container.
      return save({
        status: "checking",
        failure: this.failure(error, "checking_needed"),
      });
    }
    return this.published(save, mediaId);
  }

  private published(save: Save, mediaId: string | null) {
    return save({
      status: "published",
      failure: null,
      retryable: false,
      receipt: {
        mediaId,
        permalink: null,
        confirmedAt: new Date(this.now()).toISOString(),
      },
      nextRunAt: mediaId ? this.now() : null,
    });
  }

  private async resolvePermalink(job: InstagramPublishJob, save: Save) {
    const receipt = job.receipt;
    const access = await this.destination(job, true);
    const permalink =
      receipt?.mediaId && access
        ? await this.provider
            .permalink(access, receipt.mediaId)
            .catch(() => null)
        : null;
    return save({
      nextRunAt: null,
      ...(receipt && permalink ? { receipt: { ...receipt, permalink } } : {}),
    });
  }
}

type Save = (
  change: Parameters<InstagramPublishStore["save"]>[3],
) => Promise<InstagramPublishJob | null>;
