import { createHash } from "node:crypto";
import type { Db, MongoClient } from "mongodb";
import type {
  VideoMedia,
  VideoStorageLocation,
} from "@creator-pulse/contracts";
import type { VideoControl } from "./job-ledger.js";
import type { StorageState } from "./storage-registry.js";
import type { LocalVideoStorage } from "./job-storage.js";
import type { RoutedVideoStorage } from "./r2-storage.js";

const ROLLBACK_WINDOW = 7 * 86400000;
const MIN_REMAINING = 10 * 60000;
const sha = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
const same = (a: unknown, b: unknown) =>
  JSON.stringify(a ?? { backend: "local" }) ===
  JSON.stringify(b ?? { backend: "local" });

export type MigrationReport = {
  mediaId: string;
  kind: VideoMedia["kind"];
  bytes: number;
  backend: "local" | "r2";
  source: "verified" | "missing" | "mismatch";
  expired: boolean;
};

export class VideoStorageMigration {
  constructor(
    private client: MongoClient,
    private db: Db,
    private local: LocalVideoStorage,
    private cloud: RoutedVideoStorage,
    private now: () => number = Date.now,
  ) {}

  private async media(owner: string, mediaId: string) {
    const media = await this.db
      .collection<VideoMedia>("video_media")
      .findOne({ _id: mediaId, creatorId: owner });
    if (!media) throw Error("Owned media not found");
    return media;
  }
  private async verifyLocal(media: VideoMedia) {
    try {
      const bytes = await this.local.read(media.storageKey);
      return {
        bytes,
        source: (bytes.length === media.bytes && sha(bytes) === media.sha256
          ? "verified"
          : "mismatch") as "verified" | "mismatch",
      };
    } catch {
      return { bytes: undefined, source: "missing" as const };
    }
  }
  async inventory(owner: string, mediaId?: string): Promise<MigrationReport[]> {
    const items = await this.db
      .collection<VideoMedia>("video_media")
      .find({ creatorId: owner, ...(mediaId ? { _id: mediaId } : {}) })
      .limit(10001)
      .toArray();
    if (items.length > 10000) throw Error("Inventory exceeds pilot capacity");
    if (mediaId && !items.length) throw Error("Owned media not found");
    const results: MigrationReport[] = [];
    for (const media of items) {
      results.push({
        mediaId: media._id,
        kind: media.kind,
        bytes: media.bytes,
        backend: media.storageLocation?.backend ?? "local",
        source: (await this.verifyLocal(media)).source,
        expired: Date.parse(media.expiresAt) <= this.now(),
      });
    }
    return results;
  }
  private async checked(owner: string, mediaId: string) {
    const media = await this.media(owner, mediaId);
    if (
      !Number.isFinite(Date.parse(media.expiresAt)) ||
      Date.parse(media.expiresAt) <= this.now() + MIN_REMAINING
    )
      throw Error("Media expires too soon for a safe migration");
    const source = await this.verifyLocal(media);
    if (source.source !== "verified" || !source.bytes)
      throw Error("Local media is missing or failed checksum verification");
    return { media, bytes: source.bytes };
  }
  private async ensureIdle(owner: string) {
    const control = await this.db
      .collection<VideoControl>("video_job_control")
      .findOne({ _id: "pilot" });
    if (!control) throw Error("Video job control is unavailable");
    if (
      control.purging.includes(owner) ||
      control.jobs.some(
        (job) =>
          job.creatorId === owner &&
          !["succeeded", "review_required", "failed", "cancelled"].includes(
            job.status,
          ),
      )
    )
      throw Error("Wait until this creator's video jobs are idle");
  }

  /** Switches media and any retained job outputs under a MongoDB transaction. */
  private async switchLocation(
    media: VideoMedia,
    destination: VideoStorageLocation,
    rollback: boolean,
  ) {
    const session = this.client.startSession();
    try {
      await session.withTransaction(async () => {
        const options = { session };
        const current = await this.db
          .collection<VideoMedia>("video_media")
          .findOne({ _id: media._id, creatorId: media.creatorId }, options);
        if (
          !current ||
          current.projectId !== media.projectId ||
          current.storageKey !== media.storageKey ||
          current.sha256 !== media.sha256 ||
          current.bytes !== media.bytes ||
          current.kind !== media.kind ||
          current.mimeType !== media.mimeType ||
          current.expiresAt !== media.expiresAt ||
          !same(current.storageLocation, media.storageLocation) ||
          Date.parse(current.expiresAt) <= this.now() + MIN_REMAINING
        )
          throw Error("Media changed or expired; inventory again");
        if (
          !(await this.db.collection("users").findOne(
            {
              _id: media.creatorId as never,
              status: "active",
              deletedAt: null,
            },
            options,
          ))
        )
          throw Error("Creator account is unavailable");
        const ledger = this.db.collection<VideoControl>("video_job_control");
        const control = await ledger.findOne({ _id: "pilot" }, options);
        if (!control) throw Error("Video job control is unavailable");
        if (
          control.purging.includes(media.creatorId) ||
          control.jobs.some(
            (job) =>
              job.creatorId === media.creatorId &&
              !["succeeded", "review_required", "failed", "cancelled"].includes(
                job.status,
              ),
          )
        )
          throw Error("Wait until this creator's video jobs are idle");
        const registry = this.db.collection<StorageState>(
          "video_storage_control",
        );
        const state = await registry.findOne({ _id: "storage" }, options);
        const object = state?.objects[media.storageKey];
        if (
          !state ||
          !object ||
          object.state !== "ready" ||
          object.owner !== media.creatorId ||
          object.project !== media.projectId ||
          object.sha256 !== media.sha256 ||
          object.bytes !== media.bytes ||
          object.kind !== media.kind ||
          object.expiresAt !== media.expiresAt
        )
          throw Error("Cloud copy is not verified for this media");
        const cloud = {
          backend: "r2" as const,
          bucket: object.bucket,
          objectKey: object.objectKey,
        };
        if (
          rollback
            ? !object.migrated || !same(current.storageLocation, cloud)
            : !same(destination, cloud) ||
              current.storageLocation?.backend === "r2"
        )
          throw Error("Storage location changed; inventory again");
        for (const job of control.jobs) {
          if (
            job.output?._id === media._id &&
            job.creatorId === media.creatorId &&
            job.projectId === media.projectId
          ) {
            if (
              job.output.storageKey !== media.storageKey ||
              job.output.sha256 !== media.sha256 ||
              !same(job.output.storageLocation, current.storageLocation)
            )
              throw Error("Saved job location changed; inventory again");
            job.output.storageLocation = destination;
          }
        }
        object.migrated = !rollback;
        if (!rollback) object.createdAt = this.now();
        const version = state.version;
        state.version++;
        if (
          !(
            await registry.replaceOne(
              { _id: "storage", version },
              state,
              options,
            )
          ).modifiedCount
        )
          throw Error("Storage registry changed; retry");
        const controlVersion = control.version;
        control.version++;
        if (
          !(
            await ledger.replaceOne(
              { _id: "pilot", version: controlVersion },
              control,
              options,
            )
          ).modifiedCount
        )
          throw Error("Video jobs changed; retry");
        const result = await this.db
          .collection<VideoMedia>("video_media")
          .updateOne(
            {
              _id: media._id,
              creatorId: media.creatorId,
              storageKey: media.storageKey,
              sha256: media.sha256,
              expiresAt: media.expiresAt,
            },
            { $set: { storageLocation: destination } },
            options,
          );
        if (!result.modifiedCount) throw Error("Media changed; retry");
      });
    } finally {
      await session.endSession();
    }
  }
  async copy(owner: string, mediaId: string) {
    const existing = await this.media(owner, mediaId);
    if (existing.storageLocation?.backend === "r2") {
      if (
        !Number.isFinite(Date.parse(existing.expiresAt)) ||
        Date.parse(existing.expiresAt) <= this.now()
      )
        throw Error("Media has expired");
      await this.cloud.read(existing.storageKey, existing.storageLocation);
      return { status: "already-migrated" as const };
    }
    const { media, bytes } = await this.checked(owner, mediaId);
    await this.ensureIdle(owner);
    await this.cloud.put(bytes, media.storageKey, {
      owner,
      project: media.projectId,
      kind: media.kind,
      mimeType: media.mimeType,
      expiresAt: media.expiresAt,
      migrating: true,
    });
    const location = await this.cloud.location(media.storageKey);
    if (location.backend !== "r2") throw Error("Cloud copy was not created");
    await this.cloud.read(media.storageKey, location);
    await this.switchLocation(media, location, false);
    return { status: "migrated" as const, localCopyPreserved: true };
  }
  async rollback(owner: string, mediaId: string) {
    const { media } = await this.checked(owner, mediaId);
    await this.ensureIdle(owner);
    if (media.storageLocation?.backend !== "r2")
      throw Error("Media is not stored in R2");
    await this.switchLocation(media, { backend: "local" }, true);
    return { status: "rolled-back" as const, cloudCopyPreserved: true };
  }

  /** Explicitly releases the rollback copy after seven days, or the cloud copy after rollback. */
  async cleanupCopy(
    owner: string,
    mediaId: string,
    target: "local" | "r2",
    cleanupOptions: { discardRollback?: boolean } = {},
  ) {
    const media = await this.media(owner, mediaId);
    if (target === "local") {
      if (media.storageLocation?.backend !== "r2")
        throw Error("Media must use R2 before removing its local copy");
      await this.cloud.read(media.storageKey, media.storageLocation);
    } else {
      if (media.storageLocation?.backend === "r2")
        throw Error("Roll back the media before removing its cloud copy");
      const source = await this.verifyLocal(media);
      if (source.source !== "verified")
        throw Error("Verified local media is required");
      if ((await this.cloud.location(media.storageKey)).backend === "local")
        return { status: "copy-already-removed" as const, target };
    }
    const session = this.client.startSession();
    let location: VideoStorageLocation | undefined;
    try {
      await session.withTransaction(async () => {
        const options = { session };
        const current = await this.db
          .collection<VideoMedia>("video_media")
          .findOne({ _id: media._id, creatorId: owner }, options);
        if (
          !current ||
          current.storageKey !== media.storageKey ||
          current.sha256 !== media.sha256 ||
          !same(current.storageLocation, media.storageLocation)
        )
          throw Error("Media changed; inventory again");
        const registry = this.db.collection<StorageState>(
          "video_storage_control",
        );
        const state = await registry.findOne({ _id: "storage" }, options);
        const object = state?.objects[media.storageKey];
        if (
          !state ||
          !object ||
          (object.state !== "ready" &&
            !(target === "r2" && object.state === "deleting")) ||
          object.owner !== owner ||
          object.sha256 !== media.sha256 ||
          object.project !== media.projectId
        )
          throw Error("Cloud copy is unavailable");
        location = {
          backend: "r2",
          bucket: object.bucket,
          objectKey: object.objectKey,
        };
        if (target === "local") {
          if (
            !same(current.storageLocation, location) ||
            object.migrated === undefined ||
            (!cleanupOptions.discardRollback &&
              this.now() - object.createdAt < ROLLBACK_WINDOW)
          )
            throw Error("The seven-day rollback window has not elapsed");
          object.migrated = false;
        } else {
          if (
            object.migrated !== false ||
            current.storageLocation?.backend === "r2"
          )
            throw Error("Media must be rolled back first");
          object.state = "deleting";
        }
        const version = state.version;
        state.version++;
        if (
          !(
            await registry.replaceOne(
              { _id: "storage", version },
              state,
              options,
            )
          ).modifiedCount
        )
          throw Error("Storage registry changed; retry");
      });
    } finally {
      await session.endSession();
    }
    if (target === "local") await this.local.remove(media.storageKey);
    else await this.cloud.remove(media.storageKey, location);
    return { status: "copy-removed" as const, target };
  }
}
