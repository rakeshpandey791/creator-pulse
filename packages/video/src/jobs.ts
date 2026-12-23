import { createHash, randomUUID } from "node:crypto";
import {
  videoId,
  type VideoAllowance,
  type VideoExport,
  type VideoJob,
  type VideoJobResponse,
  type VideoMedia,
  type NarrationMime,
} from "@creator-pulse/contracts";
import type { ProcessedNarration } from "./narration.js";
import { narrationDemuxer, NarrationInputError } from "./narration.js";
import type { RenderResult } from "./renderer.js";
import {
  terminalVideoJob,
  VideoJobError,
  videoLeaseToken,
  type VideoLedger,
  type VideoControl,
} from "./job-ledger.js";
import type { VideoJobData } from "./job-data.js";
import type { VideoJobStorage } from "./job-storage.js";
import { MetricsRegistry, StructuredLogger } from "@creator-pulse/contracts";
export interface VideoJobQueue {
  add(id: string): Promise<void>;
  close?(): Promise<void>;
}
export type VideoJobExecutor = {
  render(
    manifest: VideoExport["manifest"],
    bytes: Buffer,
    controls: {
      signal: AbortSignal;
      progress(completed: number, total: number): void;
    },
  ): Promise<RenderResult>;
  narrate(
    bytes: Buffer,
    request: VideoJob["request"],
    controls: {
      signal: AbortSignal;
      phase(phase: "normalizing" | "transcribing" | "review_required"): void;
    },
  ): Promise<ProcessedNarration>;
};
export type VideoPolicy = {
  monthlyLimit: number;
  globalMonthlyLimit: number;
  maxPending: number;
  maxHistory: number;
  maxStoredBytes: number;
  minFreeBytes: number;
  workBudgetBytes: number;
  leaseMs: number;
  maxJobMs: number;
  maxAttempts: number;
  retentionMs: number;
  orphanGraceMs: number;
  modelRevision: string;
  rendererRevision: string;
  allowedCreatorIds?: string[];
};
export const DEFAULT_VIDEO_POLICY: VideoPolicy = {
  monthlyLimit: 60,
  globalMonthlyLimit: 120,
  maxPending: 10,
  maxHistory: 100,
  maxStoredBytes: 4 * 1024 ** 3,
  minFreeBytes: 512 * 1024 ** 2,
  workBudgetBytes: 256 * 1024 ** 2,
  leaseMs: 45000,
  maxJobMs: 240000,
  maxAttempts: 2,
  retentionMs: 7 * 86400000,
  orphanGraceMs: 3600000,
  modelRevision: "whisper-v1.9.5-base-60ed5bc3-captions-v2",
  rendererRevision: "saffron-v3-source-related-noto14ec4af4",
};
const hash = (value: Buffer | string) =>
  createHash("sha256").update(value).digest("hex");
const mp4ContainerRevision = "mp4-no-edit-list-v1";
const active = (job: VideoJob) => !terminalVideoJob(job);
const counted = (state: VideoControl, period: string, owner?: string) =>
  Object.entries(state.counts)
    .filter(
      ([key]) =>
        key.startsWith(`${period}:`) &&
        (!owner || key === `${period}:${owner}`),
    )
    .reduce((total, [, count]) => total + count, 0);
export function publicVideoJob(job: VideoJob): VideoJobResponse {
  const {
    request: _request,
    exportIds: _aliases,
    leaseToken: _token,
    leaseUntil: _lease,
    output,
    ...result
  } = job;
  void _request;
  void _aliases;
  void _token;
  void _lease;
  if (!output) return result;
  const { storageKey: _key, storageLocation: _location, ...media } = output;
  void _key;
  void _location;
  return { ...result, output: media };
}

export class VideoJobs {
  readonly metrics = new MetricsRegistry();
  private readonly logger = new StructuredLogger("video.jobs");
  readonly policy: VideoPolicy;
  constructor(
    readonly ledger: VideoLedger,
    readonly data: VideoJobData,
    readonly storage: VideoJobStorage,
    readonly queue: VideoJobQueue,
    policy: Partial<VideoPolicy> = {},
    private readonly now = () => new Date(),
  ) {
    this.policy = { ...DEFAULT_VIDEO_POLICY, ...policy };
    for (const key of [
      "monthlyLimit",
      "globalMonthlyLimit",
      "maxPending",
      "maxHistory",
      "maxStoredBytes",
      "minFreeBytes",
      "workBudgetBytes",
      "leaseMs",
      "maxJobMs",
      "maxAttempts",
      "retentionMs",
      "orphanGraceMs",
    ] as const)
      if (!Number.isSafeInteger(this.policy[key]) || this.policy[key] < 1)
        throw new Error(`Invalid video policy: ${key}`);
    if (this.policy.maxHistory > 100 || this.policy.maxAttempts > 3)
      throw new Error("Video pilot bounds exceeded");
    if (this.policy.allowedCreatorIds) {
      if (this.policy.allowedCreatorIds.length > 10)
        throw new Error("Video pilot permits at most ten invited creators");
      this.policy.allowedCreatorIds.forEach(videoId);
    }
  }
  canCreate(owner: string) {
    return (
      !this.policy.allowedCreatorIds ||
      this.policy.allowedCreatorIds.includes(owner)
    );
  }
  private key(value: string) {
    if (!/^[a-zA-Z0-9_-]{8,100}$/u.test(value))
      throw new VideoJobError(
        "invalid",
        "Use an 8–100 character idempotency key.",
      );
  }
  private async owner(owner: string, projectId: string) {
    if (!this.canCreate(owner))
      throw new VideoJobError(
        "disabled",
        "Video creation is currently limited to invited pilot creators.",
      );
    if (!(await this.data.ownerActive(owner)))
      throw new VideoJobError("not_found", "Video account not found");
    const project = await this.data.project(owner, projectId);
    if (!project)
      throw new VideoJobError("not_found", "Video project not found");
    return project;
  }
  private async enqueue(job: VideoJob) {
    try {
      await this.data.publish(job);
      if (job.status === "queued") await this.queue.add(job._id);
    } catch {
      this.metrics.increment("video_outbox_events_total", { outcome: "retry" });
      this.logger.warn("video.outbox.pending", {
        jobId: job._id,
        errorCode: "publication_unavailable",
      });
    }
  }
  private async reserve(job: VideoJob) {
    const capacity = await this.storage.capacity();
    const now = this.now().toISOString();
    return this.ledger.atomic((state) => {
      if (state.purging.includes(job.creatorId))
        throw new VideoJobError("not_found", "Video account is being deleted");
      const sameKey = state.jobs.find(
        (item) =>
          item.creatorId === job.creatorId &&
          item.projectId === job.projectId &&
          item.kind === job.kind &&
          item.idempotencyKey === job.idempotencyKey,
      );
      if (sameKey) {
        const sameExport =
          job.kind === "export" &&
          sameKey.request.exportId === job.request.exportId &&
          sameKey.request.manifestHash === job.request.manifestHash;
        if (sameKey.inputHash !== job.inputHash && !sameExport)
          throw new VideoJobError(
            "conflict",
            "This request key belongs to different video inputs",
          );
        return sameKey;
      }
      const cached = state.jobs.find(
        (item) =>
          item.creatorId === job.creatorId &&
          item.projectId === job.projectId &&
          item.kind === job.kind &&
          item.inputHash === job.inputHash &&
          ["succeeded", "review_required"].includes(item.status) &&
          item.output &&
          item.output.expiresAt > now,
      );
      if (cached) {
        if (
          job.request.exportId &&
          !cached.exportIds.includes(job.request.exportId)
        ) {
          if (cached.exportIds.length >= 20)
            throw new VideoJobError(
              "capacity",
              "Reuse the existing export download",
            );
          cached.exportIds.push(job.request.exportId);
        }
        return cached;
      }
      if (
        state.jobs.some(
          (item) => item.creatorId === job.creatorId && active(item),
        )
      )
        throw new VideoJobError(
          "conflict",
          "Your video is still being prepared. Wait or cancel it before starting another.",
        );
      const pending = state.jobs.filter(active).length;
      if (
        state.jobs.length >= this.policy.maxHistory ||
        pending >= this.policy.maxPending ||
        capacity.stored + (pending + 1) * this.policy.workBudgetBytes >
          this.policy.maxStoredBytes ||
        capacity.available <
          this.policy.minFreeBytes + (pending + 1) * this.policy.workBudgetBytes
      )
        throw new VideoJobError(
          "capacity",
          "Video capacity is full. Your edits are safe; try again later.",
        );
      if (job.kind === "export") {
        const reservations = state.jobs.filter(
          (item) =>
            item.kind === "export" &&
            item.period === job.period &&
            active(item),
        );
        if (
          counted(state, job.period, job.creatorId) +
            reservations.filter((item) => item.creatorId === job.creatorId)
              .length >=
          this.policy.monthlyLimit
        )
          throw new VideoJobError(
            "allowance",
            "You have used this month’s free video exports. Your script credits are unchanged.",
          );
        if (
          counted(state, job.period) + reservations.length >=
          this.policy.globalMonthlyLimit
        )
          throw new VideoJobError(
            "capacity",
            "The video pilot has reached its monthly capacity. Try again after renewal.",
          );
      }
      state.jobs.push(job);
      return job;
    });
  }
  private create(
    owner: string,
    projectId: string,
    kind: VideoJob["kind"],
    key: string,
    inputHash: string,
    request: VideoJob["request"],
  ): VideoJob {
    this.key(key);
    const now = this.now();
    return {
      _id: randomUUID(),
      creatorId: owner,
      projectId,
      kind,
      idempotencyKey: key,
      inputHash,
      request,
      exportIds: request.exportId ? [request.exportId] : [],
      period: now.toISOString().slice(0, 7),
      status: kind === "narration" ? "staging" : "queued",
      attempts: 0,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      expiresAt: new Date(
        now.getTime() + this.policy.retentionMs,
      ).toISOString(),
    };
  }
  async startExport(owner: string, projectId: string, exportId: string) {
    try {
      videoId(exportId);
    } catch {
      throw new VideoJobError("invalid", "Invalid video export reference");
    }
    const project = await this.owner(owner, projectId);
    const output = await this.data.export(owner, projectId, exportId);
    if (!output) throw new VideoJobError("not_found", "Video export not found");
    if (output.projectRevision !== project.revision)
      throw new VideoJobError(
        "conflict",
        "The video changed. Review and prepare the latest revision before exporting.",
      );
    if (hash(JSON.stringify(output.manifest)) !== output.manifestHash)
      throw new VideoJobError("invalid", "Video inputs failed verification");
    const media = await this.data.media(
      owner,
      projectId,
      output.manifest.narration._id,
    );
    if (!media || media.expiresAt <= this.now().toISOString())
      throw new VideoJobError(
        "invalid",
        "The recording has expired. Upload a new recording.",
      );
    const job = await this.reserve(
      this.create(
        owner,
        projectId,
        "export",
        output.idempotencyKey,
        hash(
          `${output.manifestHash}|${this.policy.rendererRevision}|${mp4ContainerRevision}`,
        ),
        { exportId, manifestHash: output.manifestHash },
      ),
    );
    await this.enqueue(job);
    return publicVideoJob(job);
  }
  async stageNarration(
    owner: string,
    projectId: string,
    revision: number,
    key: string,
    bytes: Buffer,
    mimeType: string,
  ) {
    const project = await this.owner(owner, projectId);
    if (project.revision !== revision)
      throw new VideoJobError(
        "conflict",
        "The video changed. Reload before uploading.",
      );
    try {
      narrationDemuxer(bytes, mimeType);
    } catch (error) {
      throw new VideoJobError(
        "invalid",
        error instanceof Error ? error.message : "Invalid audio",
      );
    }
    const rawHash = hash(bytes);
    const mime = mimeType.split(";")[0]!.trim().toLowerCase() as NarrationMime;
    const request = {
      rawKey: `${randomUUID()}.bin`,
      rawHash,
      bytes: bytes.length,
      mimeType: mime,
      language: project.script.language,
      scriptRevisionId: project.scriptRevisionId,
      expectedDurationSeconds: project.script.durationSeconds,
    };
    const next = this.create(
      owner,
      projectId,
      "narration",
      key,
      hash(
        `${rawHash}|${mime}|${project.scriptRevisionId}|${project.script.language}|${project.script.durationSeconds}|${this.policy.modelRevision}`,
      ),
      request,
    );
    let job = await this.reserve(next);
    if (job._id === next._id) {
      try {
        await this.storage.put(bytes, request.rawKey, {
          owner,
          project: projectId,
          kind: "upload",
          mimeType: mime,
        });
        job = await this.ledger.atomic((state) => {
          const item = state.jobs.find((item) => item._id === job._id)!;
          if (item.status !== "staging")
            throw new VideoJobError("conflict", "Upload was cancelled");
          item.status = "queued";
          item.updatedAt = this.now().toISOString();
          return item;
        });
      } catch (error) {
        try {
          await this.storage.remove(request.rawKey);
        } catch {
          // An uncertain cloud upload remains reserved for later orphan cleanup.
        }
        await this.failStaging(job._id);
        throw error;
      }
    }
    if (job.status !== "staging") await this.enqueue(job);
    return publicVideoJob(job);
  }
  private async failStaging(id: string) {
    await this.ledger.atomic((state) => {
      const job = state.jobs.find((item) => item._id === id);
      if (job?.status === "staging") {
        job.status = "failed";
        job.error = {
          code: "upload_failed",
          message: "The recording could not be saved. Try uploading again.",
        };
      }
    });
  }
  async allowance(owner: string): Promise<VideoAllowance> {
    if (!this.canCreate(owner))
      throw new VideoJobError(
        "disabled",
        "Video creation is currently limited to invited pilot creators.",
      );
    const state = await this.ledger.snapshot();
    const period = this.now().toISOString().slice(0, 7);
    const used = counted(state, period, owner);
    const reserved = state.jobs.filter(
      (job) =>
        job.creatorId === owner &&
        job.kind === "export" &&
        job.period === period &&
        active(job),
    ).length;
    const reset = new Date(`${period}-01T00:00:00.000Z`);
    reset.setUTCMonth(reset.getUTCMonth() + 1);
    return {
      period,
      limit: this.policy.monthlyLimit,
      used,
      reserved,
      available: Math.max(0, this.policy.monthlyLimit - used - reserved),
      resetsAt: reset.toISOString(),
    };
  }
  async get(owner: string, projectId: string, id: string) {
    const job = (await this.ledger.snapshot()).jobs.find(
      (item) =>
        item._id === id &&
        item.creatorId === owner &&
        item.projectId === projectId,
    );
    if (!job) throw new VideoJobError("not_found", "Video job not found");
    // The ledger commits before its downloadable projection. Do not advertise ready
    // to the polling client until that idempotent projection is available too.
    if (
      terminalVideoJob(job) &&
      job.output &&
      job.output.expiresAt > this.now().toISOString()
    ) {
      try {
        await this.data.publish(job);
      } catch {
        throw new VideoJobError(
          "capacity",
          "Your video is finishing saving. Check progress again shortly.",
        );
      }
    }
    return publicVideoJob(job);
  }
  async cancel(owner: string, projectId: string, id: string) {
    const job = await this.ledger.atomic((state) => {
      const item = state.jobs.find(
        (item) =>
          item._id === id &&
          item.creatorId === owner &&
          item.projectId === projectId,
      );
      if (!item) throw new VideoJobError("not_found", "Video job not found");
      if (active(item)) {
        item.status = "cancelled";
        item.cancelRequested = true;
        item.updatedAt = this.now().toISOString();
      }
      return item;
    });
    await this.data.publish(job);
    return publicVideoJob(job);
  }
  private async updateLease(
    id: string,
    token: string,
    patch: Partial<Pick<VideoJob, "status" | "progress">> = {},
  ) {
    return this.ledger.atomic((state) => {
      const job = state.jobs.find((item) => item._id === id);
      if (
        !job ||
        job.leaseToken !== token ||
        !active(job) ||
        job.cancelRequested ||
        !job.leaseUntil ||
        job.leaseUntil <= this.now().toISOString()
      )
        return false;
      Object.assign(job, patch);
      job.leaseUntil = new Date(
        this.now().getTime() + this.policy.leaseMs,
      ).toISOString();
      job.updatedAt = this.now().toISOString();
      return true;
    });
  }
  async process(id: string, executor: VideoJobExecutor) {
    const token = videoLeaseToken();
    const now = this.now();
    const job = await this.ledger.atomic((state) => {
      const item = state.jobs.find((value) => value._id === id);
      if (
        !item ||
        item.status !== "queued" ||
        (item.nextAttemptAt && item.nextAttemptAt > now.toISOString()) ||
        state.jobs.some(
          (value) =>
            value.leaseToken &&
            value.leaseUntil &&
            value.leaseUntil > now.toISOString(),
        )
      )
        return null;
      item.leaseToken = token;
      item.leaseUntil = new Date(
        now.getTime() + this.policy.leaseMs,
      ).toISOString();
      item.attempts++;
      item.status = item.kind === "export" ? "rendering" : "normalizing";
      item.updatedAt = now.toISOString();
      return item;
    });
    if (!job) return;
    this.metrics.increment("video_job_attempts_total", { kind: job.kind });
    this.logger.info("video.job.started", {
      jobId: job._id,
      attempt: job.attempts,
    });
    const abort = new AbortController();
    let heartbeatBusy = false;
    let progress = Promise.resolve();
    let lastProgress = 0;
    let output: VideoMedia | undefined;
    const heartbeat = setInterval(
      () => {
        if (heartbeatBusy) return;
        heartbeatBusy = true;
        void this.updateLease(id, token)
          .then((ok) => {
            if (!ok) abort.abort();
          })
          .catch(() => abort.abort())
          .finally(() => {
            heartbeatBusy = false;
          });
      },
      Math.max(100, Math.floor(this.policy.leaseMs / 3)),
    );
    const deadline = setTimeout(
      () => abort.abort(new Error("Video job deadline exceeded")),
      this.policy.maxJobMs,
    );
    try {
      if (!(await this.data.ownerActive(job.creatorId)))
        throw new Error("Account unavailable");
      if (!this.canCreate(job.creatorId))
        throw new Error("Video pilot invitation ended");
      const capacity = await this.storage.capacity();
      if (
        capacity.available <
          this.policy.minFreeBytes + this.policy.workBudgetBytes ||
        capacity.stored > this.policy.maxStoredBytes
      )
        throw Object.assign(new Error("Disk capacity exhausted"), {
          code: "ENOSPC",
        });
      let bytes: Buffer;
      let draft: VideoJob["draft"];
      let duration: number;
      if (job.kind === "export") {
        const source = await this.data.export(
          job.creatorId,
          job.projectId,
          job.request.exportId!,
        );
        if (
          !source ||
          source.manifestHash !== job.request.manifestHash ||
          hash(JSON.stringify(source.manifest)) !== source.manifestHash ||
          ![
            hash(
              `${source.manifestHash}|${this.policy.rendererRevision}|${mp4ContainerRevision}`,
            ),
            hash(`${source.manifestHash}|${this.policy.rendererRevision}`),
          ].includes(job.inputHash)
        )
          throw new Error("Invalid immutable export inputs");
        const media = await this.data.media(
          job.creatorId,
          job.projectId,
          source.manifest.narration._id,
        );
        if (!media || media.expiresAt <= this.now().toISOString())
          throw new Error("Recording expired");
        const raw = await this.storage.read(
          media.storageKey,
          media.storageLocation ?? { backend: "local" },
        );
        if (hash(raw) !== media.sha256 || raw.length !== media.bytes)
          throw new Error("Recording verification failed");
        const result = await executor.render(source.manifest, raw, {
          signal: abort.signal,
          progress: (completed, total) => {
            if (
              !Number.isSafeInteger(completed) ||
              !Number.isSafeInteger(total) ||
              completed < 0 ||
              total < 1 ||
              completed > total ||
              total > 1800
            )
              return;
            if (Date.now() - lastProgress < 1000 && completed < total) return;
            lastProgress = Date.now();
            progress = progress
              .then(async () => {
                if (
                  !(await this.updateLease(id, token, {
                    progress: { completed, total, unit: "frames" },
                  }))
                )
                  abort.abort();
              })
              .catch(() => {
                abort.abort(new Error("Video progress persistence failed"));
              });
          },
        });
        bytes = result.bytes;
        duration = result.durationSeconds;
      } else {
        if (
          hash(
            `${job.request.rawHash}|${job.request.mimeType}|${job.request.scriptRevisionId}|${job.request.language}|${job.request.expectedDurationSeconds}|${this.policy.modelRevision}`,
          ) !== job.inputHash
        )
          throw new Error(
            "Transcription model revision changed; submit a new recording request",
          );
        const raw = await this.storage.read(job.request.rawKey!);
        if (
          hash(raw) !== job.request.rawHash ||
          raw.length !== job.request.bytes
        )
          throw new Error("Recording verification failed");
        const result = await executor.narrate(raw, job.request, {
          signal: abort.signal,
          phase: (phase) => {
            if (phase === "review_required") return;
            progress = progress
              .then(async () => {
                if (!(await this.updateLease(id, token, { status: phase })))
                  abort.abort();
              })
              .catch(() => {
                abort.abort(new Error("Video phase persistence failed"));
              });
          },
        });
        bytes = result.wav;
        duration = result.analysis.durationSeconds;
        draft = result.draft;
      }
      await progress;
      abort.signal.throwIfAborted();
      if (
        !Buffer.isBuffer(bytes) ||
        !bytes.length ||
        bytes.length > 64 * 1024 * 1024 ||
        !Number.isFinite(duration) ||
        duration < 30 ||
        duration > 60
      )
        throw new Error("Invalid processed video media");
      if (!(await this.updateLease(id, token)))
        throw new Error("Video lease lost");
      const createdAt = this.now();
      const kind = job.kind === "export" ? "export" : "narration";
      const expiresAt = new Date(
        createdAt.getTime() +
          (this.storage.retentionDays?.(kind) ??
            this.policy.retentionMs / 86400000) *
            86400000,
      ).toISOString();
      const key = await this.storage.put(bytes, undefined, {
        owner: job.creatorId,
        project: job.projectId,
        kind,
        mimeType: job.kind === "export" ? "video/mp4" : "audio/wav",
        expiresAt,
      });
      const location = await this.storage.location?.(key);
      output = {
        _id: randomUUID(),
        schemaVersion: 1,
        creatorId: job.creatorId,
        projectId: job.projectId,
        kind,
        storageKey: key,
        ...(location?.backend === "r2" ? { storageLocation: location } : {}),
        mimeType: job.kind === "export" ? "video/mp4" : "audio/wav",
        bytes: bytes.length,
        sha256: hash(bytes),
        durationSeconds: duration,
        createdAt: createdAt.toISOString(),
        expiresAt,
      };
      const settled = await this.ledger.atomic((state) => {
        const item = state.jobs.find((value) => value._id === id);
        if (
          !item ||
          item.leaseToken !== token ||
          !active(item) ||
          item.cancelRequested ||
          !item.leaseUntil ||
          item.leaseUntil <= this.now().toISOString() ||
          state.purging.includes(item.creatorId)
        )
          return null;
        item.output = output;
        item.expiresAt = output!.expiresAt;
        if (draft) item.draft = draft;
        item.status = job.kind === "export" ? "succeeded" : "review_required";
        item.updatedAt = this.now().toISOString();
        delete item.leaseToken;
        delete item.leaseUntil;
        delete item.error;
        delete item.nextAttemptAt;
        if (job.kind === "export") {
          const key = `${item.period}:${item.creatorId}`;
          state.counts[key] = (state.counts[key] ?? 0) + 1;
        }
        return item;
      });
      if (!settled) {
        await this.storage.remove(key);
        output = undefined;
        return;
      }
      output = undefined;
      this.metrics.increment("video_jobs_total", {
        kind: job.kind,
        status: settled.status,
      });
      this.logger.info("video.job.completed", {
        jobId: job._id,
        status: settled.status,
        durationMs: this.now().getTime() - now.getTime(),
      });
      await this.data.publish(settled);
    } catch (error) {
      if (output)
        await this.storage.remove(
          output.storageKey,
          output.storageLocation ?? { backend: "local" },
        );
      const code =
        error && typeof error === "object" && "code" in error
          ? String(error.code)
          : "";
      const transient =
        ["EIO", "ETIMEDOUT", "ECONNRESET"].includes(code) ||
        (error instanceof Error && error.message.includes("time limit"));
      const failed = await this.ledger.atomic((state) => {
        const item = state.jobs.find((value) => value._id === id);
        if (!item || item.leaseToken !== token || terminalVideoJob(item))
          return null;
        item.status =
          transient && item.attempts < this.policy.maxAttempts
            ? "queued"
            : "failed";
        item.nextAttemptAt = new Date(
          this.now().getTime() + 2000 * item.attempts,
        ).toISOString();
        item.error = {
          code:
            error instanceof NarrationInputError
              ? "invalid_recording"
              : code === "ENOSPC"
                ? "capacity"
                : "processing_failed",
          message:
            error instanceof NarrationInputError
              ? error.message
              : code === "ENOSPC"
                ? "Video storage is full. Try again later; no export allowance was used."
                : "This video could not finish. Your text is safe; no successful-export allowance was used.",
        };
        delete item.leaseToken;
        delete item.leaseUntil;
        item.updatedAt = this.now().toISOString();
        return item;
      });
      if (failed) {
        this.metrics.increment("video_jobs_total", {
          kind: job.kind,
          status: failed.status,
        });
        this.logger.warn("video.job.failed", {
          jobId: job._id,
          errorCode: failed.error!.code,
        });
        await this.data.publish(failed);
      }
    } finally {
      this.metrics.observe(
        "video_job_duration_ms",
        this.now().getTime() - now.getTime(),
        { kind: job.kind },
      );
      clearInterval(heartbeat);
      clearTimeout(deadline);
      await this.ledger.atomic((state) => {
        const item = state.jobs.find((value) => value._id === id);
        if (item?.leaseToken === token) {
          delete item.leaseToken;
          delete item.leaseUntil;
        }
      });
    }
  }
  async reconcile() {
    const now = this.now();
    const snapshot = await this.ledger.snapshot();
    for (const job of snapshot.jobs.filter(
      (item) => item.status === "staging",
    )) {
      try {
        const bytes = await this.storage.read(job.request.rawKey!);
        if (
          bytes.length !== job.request.bytes ||
          hash(bytes) !== job.request.rawHash
        )
          throw new Error("Incomplete upload");
        await this.ledger.atomic((state) => {
          const item = state.jobs.find((value) => value._id === job._id);
          if (item?.status === "staging") item.status = "queued";
        });
      } catch {
        if (now.getTime() - Date.parse(job.createdAt) > 60000)
          await this.failStaging(job._id);
      }
    }
    await this.ledger.atomic((state) => {
      for (const job of state.jobs)
        if (
          active(job) &&
          job.leaseToken &&
          job.leaseUntil &&
          job.leaseUntil <= now.toISOString()
        ) {
          job.status =
            job.attempts < this.policy.maxAttempts ? "queued" : "failed";
          delete job.leaseToken;
          delete job.leaseUntil;
          job.updatedAt = now.toISOString();
        }
    });
    for (const job of (await this.ledger.snapshot()).jobs) {
      if (!(await this.data.ownerActive(job.creatorId))) {
        await this.purgeOwner(job.creatorId);
        continue;
      }
      await this.data.publish(job);
      if (
        job.status === "queued" &&
        (!job.nextAttemptAt || job.nextAttemptAt <= now.toISOString())
      )
        await this.queue.add(job._id);
    }
  }
  async reportHealth() {
    const state = await this.ledger.snapshot();
    const now = this.now().toISOString();
    const disk = await this.storage.capacity();
    const cloudUsage = await this.storage.usage?.();
    this.logger.info("video.health", {
      queued: state.jobs.filter((job) => job.status === "queued").length,
      active: state.jobs.filter(active).length,
      staleLeases: state.jobs.filter(
        (job) => job.leaseUntil && job.leaseUntil <= now,
      ).length,
      storedBytes: disk.stored,
      availableBytes: disk.available,
      ...(cloudUsage ? { cloudUsage } : {}),
      metrics: this.metrics.snapshot(),
    });
  }
  async purgeOwner(owner: string) {
    if (await this.data.ownerActive(owner))
      throw new VideoJobError(
        "conflict",
        "Delete or deactivate the account before purging its video data",
      );
    const jobs = await this.ledger.atomic((state) => {
      if (!state.purging.includes(owner)) state.purging.push(owner);
      for (const job of state.jobs)
        if (job.creatorId === owner) {
          job.status = "cancelled";
          job.cancelRequested = true;
        }
      return state.jobs.filter((job) => job.creatorId === owner);
    });
    const keys = new Map<string, VideoMedia["storageLocation"]>();
    for (const item of await this.data.allMedia())
      if (item.creatorId === owner)
        keys.set(item.storageKey, item.storageLocation ?? { backend: "local" });
    jobs.forEach((job) => {
      if (job.output)
        keys.set(
          job.output.storageKey,
          job.output.storageLocation ?? { backend: "local" },
        );
      if (job.request.rawKey) keys.set(job.request.rawKey, undefined);
    });
    for (const [key, location] of keys)
      await this.storage.remove(key, location);
    await this.data.purgeOwner(owner);
    await this.ledger.atomic((state) => {
      state.jobs = state.jobs.filter((job) => job.creatorId !== owner);
      for (const key of Object.keys(state.counts))
        if (key.endsWith(`:${owner}`)) delete state.counts[key];
      state.purging = state.purging.filter((value) => value !== owner);
    });
  }
  async cleanup() {
    const now = this.now();
    // Old killed-process workspaces are private children of the shared volume.
    // Never sweep while a current worker owns a live lease.
    if (
      !(await this.ledger.snapshot()).jobs.some(
        (job) => job.leaseUntil && job.leaseUntil > now.toISOString(),
      )
    )
      await this.storage.cleanupWork?.(
        now.getTime() -
          Math.max(this.policy.orphanGraceMs, this.policy.maxJobMs * 2),
      );
    for (const owner of await this.data.owners())
      if (!(await this.data.ownerActive(owner))) await this.purgeOwner(owner);
    const state = await this.ledger.snapshot();
    const retryJobs = new Set<string>();
    let cleanupFailures = 0;
    for (const job of state.jobs.filter(
      (item) => item.expiresAt <= now.toISOString(),
    )) {
      try {
        if (active(job))
          await this.cancel(job.creatorId, job.projectId, job._id);
        if (job.request.rawKey) await this.storage.remove(job.request.rawKey);
        if (job.output && job.output.expiresAt <= now.toISOString()) {
          await this.storage.remove(
            job.output.storageKey,
            job.output.storageLocation ?? { backend: "local" },
          );
          await this.data.deleteMedia(job.output);
        }
      } catch {
        retryJobs.add(job._id);
        cleanupFailures++;
      }
    }
    for (const media of await this.data.allMedia())
      if (media.expiresAt <= now.toISOString()) {
        try {
          await this.storage.remove(
            media.storageKey,
            media.storageLocation ?? { backend: "local" },
          );
          await this.data.deleteMedia(media);
        } catch {
          cleanupFailures++;
        }
      }
    await this.ledger.atomic((state) => {
      state.jobs = state.jobs.filter(
        (item) =>
          item.expiresAt > now.toISOString() ||
          retryJobs.has(item._id) ||
          Boolean(item.output && item.output.expiresAt > now.toISOString()),
      );
      const cutoff = new Date(now);
      cutoff.setUTCMonth(cutoff.getUTCMonth() - 1);
      const minimum = cutoff.toISOString().slice(0, 7);
      for (const key of Object.keys(state.counts))
        if (key.slice(0, 7) < minimum) delete state.counts[key];
    });
    const referenced = new Set(
      (await this.data.allMedia()).map((item) => item.storageKey),
    );
    for (const job of (await this.ledger.snapshot()).jobs) {
      if (job.request.rawKey) referenced.add(job.request.rawKey);
      if (job.output) referenced.add(job.output.storageKey);
    }
    for (const file of await this.storage.files())
      if (
        !referenced.has(file.key) &&
        file.modifiedAt <
          now.getTime() -
            Math.max(this.policy.orphanGraceMs, this.policy.maxJobMs * 2)
      )
        try {
          await this.storage.remove(file.key);
        } catch {
          cleanupFailures++;
        }
    if (cleanupFailures)
      this.logger.warn("video.cleanup.retry", { failures: cleanupFailures });
  }
  async onModuleDestroy() {
    await this.queue.close?.();
  }
}
