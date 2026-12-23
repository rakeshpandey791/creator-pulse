import { createHash, randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import {
  hasInstagramTestNarrationCredit,
  videoId,
  type ConfirmInstagramPublish,
  type InstagramPublishHistory,
  type InstagramPublishResponse,
} from "@creator-pulse/contracts";
import type { VideoService } from "../video/video.service.js";
import type {
  InstagramPublishJob,
  InstagramPublishStore,
} from "./publish-store.js";
import type { PublishAccess } from "./publish-provider.js";

export const publishPollInterval = 60_000;
export function publishId(value: unknown) {
  try {
    return videoId(value);
  } catch {
    throw new BadRequestException("Invalid Instagram publishing reference.");
  }
}

function confirmation(input: unknown): ConfirmInstagramPublish {
  if (
    !input ||
    typeof input !== "object" ||
    Array.isArray(input) ||
    Object.keys(input).some(
      (key) =>
        ![
          "confirmed",
          "connectionId",
          "sourceSha256",
          "caption",
          "shareToFeed",
          "nonCommercialTestConfirmed",
        ].includes(key),
    )
  )
    throw new BadRequestException(
      "Review and confirm the Reel before publishing.",
    );
  const data = input as Record<string, unknown>;
  if (
    data.confirmed !== true ||
    typeof data.caption !== "string" ||
    data.caption.length > 4400 ||
    [...data.caption].length > 2200 ||
    data.caption.includes("\0") ||
    (data.nonCommercialTestConfirmed !== undefined &&
      data.nonCommercialTestConfirmed !== true) ||
    /[\uD800-\uDFFF]/u.test(data.caption) ||
    typeof data.sourceSha256 !== "string" ||
    !/^[a-f0-9]{64}$/.test(data.sourceSha256) ||
    typeof data.shareToFeed !== "boolean"
  )
    throw new BadRequestException(
      "Confirm the video, account, caption and feed placement.",
    );
  return {
    confirmed: true,
    connectionId: publishId(data.connectionId),
    sourceSha256: data.sourceSha256,
    caption: data.caption,
    shareToFeed: data.shareToFeed,
    ...(data.nonCommercialTestConfirmed === true && {
      nonCommercialTestConfirmed: true as const,
    }),
  };
}

function canCheck(job: InstagramPublishJob) {
  return (
    job.status === "checking" ||
    (job.status === "published" &&
      !!job.receipt?.mediaId &&
      !job.receipt.permalink)
  );
}

function publicJob(job: InstagramPublishJob): InstagramPublishResponse {
  return {
    id: job._id,
    projectId: job.projectId,
    exportId: job.exportId,
    connectionId: job.connectionId,
    sourceSha256: job.sourceSha256,
    caption: job.caption,
    shareToFeed: job.shareToFeed,
    username: job.username,
    status: job.status,
    failure: job.failure,
    retryable: job.retryable,
    canCheck: canCheck(job) && job.nextRunAt === null,
    receipt: job.receipt,
    createdAt: new Date(job.createdAt).toISOString(),
    updatedAt: new Date(job.updatedAt).toISOString(),
  };
}

export class InstagramPublishing {
  constructor(
    private readonly store: Pick<
      InstagramPublishStore,
      "byKey" | "byTarget" | "get" | "list" | "insert" | "edit"
    >,
    private readonly videos: Pick<VideoService, "exportOutput">,
    private readonly access: (owner: string) => Promise<PublishAccess | null>,
    private readonly enabled: () => boolean,
    private readonly now = Date.now,
    private readonly allowsNonCommercialTest = () =>
      process.env.INSTAGRAM_NONCOMMERCIAL_TEST_ENABLED === "true" &&
      process.env.INSTAGRAM_UPLOAD_MODE === "resumable",
  ) {}

  async submit(
    owner: string,
    projectId: string,
    exportId: string,
    rawKey: string | undefined,
    body: unknown,
  ) {
    publishId(projectId);
    publishId(exportId);
    const input = confirmation(body);
    if (!rawKey || !/^[A-Za-z0-9_-]{8,100}$/.test(rawKey))
      throw new BadRequestException("Provide a valid Idempotency-Key.");
    const fingerprint = createHash("sha256")
      .update(JSON.stringify({ projectId, exportId, ...input }))
      .digest("hex");
    const request = { key: rawKey, fingerprint };
    // Check an exact replay first. It remains recoverable after expiry or disconnect.
    const existing = await this.store.byKey(owner, rawKey);
    if (existing) return this.replay(existing, request);
    if (!this.enabled())
      throw new ServiceUnavailableException(
        "Instagram publishing is not available here.",
      );
    const { media, export: saved } = await this.videos.exportOutput(
      owner,
      projectId,
      exportId,
    );
    if (media.sha256 !== input.sourceSha256)
      throw new ConflictException(
        "Review and confirm the current video export.",
      );
    if (
      saved.manifest.narration.synthesis?.license === "noncommercial_test" &&
      (!this.allowsNonCommercialTest() ||
        input.nonCommercialTestConfirmed !== true ||
        !hasInstagramTestNarrationCredit(input.caption))
    )
      throw new ConflictException(
        "Confirm non-commercial testing and credit ElevenLabs in the first line of the caption.",
      );
    const destination = await this.access(owner);
    if (!destination || destination.connectionId !== input.connectionId)
      throw new ConflictException(
        "Reconnect and confirm the Instagram account again.",
      );
    const target = { owner, exportId, accountId: destination.accountId };
    const now = this.now();
    const fresh = {
      attemptId: randomUUID(),
      mediaId: media._id,
      connectionId: input.connectionId,
      sourceSha256: input.sourceSha256,
      businessId: destination.businessId,
      username: destination.username,
      caption: input.caption,
      shareToFeed: input.shareToFeed,
      fingerprint,
      status: "queued" as const,
      failure: null,
      retryable: false,
      containerId: null,
      receipt: null,
      polls: 0,
      nextRunAt: now,
      updatedAt: now,
      leaseId: null,
      leaseUntil: 0,
    };
    for (let attempt = 0; attempt < 8; attempt++) {
      const replay = await this.store.byKey(owner, rawKey);
      if (replay) return this.replay(replay, request);
      const job = await this.store.byTarget(target);
      if (!job) {
        const inserted = {
          ...target,
          ...fresh,
          _id: randomUUID(),
          projectId,
          requests: [request],
          version: 0,
          createdAt: now,
        };
        if (await this.store.insert(inserted)) return publicJob(inserted);
        continue;
      }
      const retry =
        job.retryable && job.nextRunAt === null && job.leaseUntil <= now;
      if (!retry && job.fingerprint !== fingerprint)
        throw new ConflictException(
          "This export already has a different confirmed publish request for that Instagram account.",
        );
      if (job.requests.length >= 64)
        throw new ConflictException(
          "Use the existing Instagram publish request.",
        );
      const updated = await this.store.edit(job, {
        ...(retry ? fresh : {}),
        requests: [...job.requests, request],
      });
      if (updated) return publicJob(updated);
    }
    throw new ConflictException(
      "Publishing status changed. Try again using the same request key.",
    );
  }

  private replay(
    job: InstagramPublishJob,
    request: { key: string; fingerprint: string },
  ) {
    if (
      job.requests.find((value) => value.key === request.key)?.fingerprint !==
      request.fingerprint
    )
      throw new ConflictException(
        "This request key already belongs to a different Instagram confirmation.",
      );
    return publicJob(job);
  }
  async get(owner: string, id: string) {
    return publicJob(await this.owned(owner, id));
  }
  async list(
    owner: string,
    projectId: string,
    exportId: string,
  ): Promise<InstagramPublishHistory> {
    const jobs = await this.store.list(
      owner,
      publishId(projectId),
      publishId(exportId),
    );
    return {
      enabled: this.enabled(),
      ...(this.allowsNonCommercialTest() && { allowsNonCommercialTest: true }),
      items: jobs.map(publicJob),
    };
  }
  async check(owner: string, id: string) {
    const job = await this.owned(owner, id);
    if (!canCheck(job) || job.nextRunAt !== null) return publicJob(job);
    const next = await this.store.edit(job, {
      polls: 0,
      nextRunAt: Math.max(this.now(), job.updatedAt + publishPollInterval),
    });
    return publicJob(next ?? (await this.owned(owner, id)));
  }
  private async owned(owner: string, id: string) {
    const job = await this.store.get(owner, publishId(id));
    if (!job)
      throw new NotFoundException("Instagram publish request not found.");
    return job;
  }
}
