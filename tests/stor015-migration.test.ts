import { afterEach, expect, it } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID, createHash } from "node:crypto";
import { Readable } from "node:stream";
import type { Db, MongoClient } from "mongodb";
import type { VideoMedia, VideoJob } from "@creator-pulse/contracts";
import {
  DeleteObjectCommand,
  type GetObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { LocalVideoStorage } from "../packages/video/src/job-storage.js";
import {
  RoutedVideoStorage,
  r2Config,
} from "../packages/video/src/r2-storage.js";
import {
  emptyStorageState,
  type StorageRegistry,
  type StorageState,
} from "../packages/video/src/storage-registry.js";
import {
  emptyVideoControl,
  type VideoControl,
} from "../packages/video/src/job-ledger.js";
import { VideoStorageMigration } from "../packages/video/src/storage-migration.js";

const dirs: string[] = [];
afterEach(async () => {
  for (const dir of dirs.splice(0))
    await rm(dir, { recursive: true, force: true });
});

async function fixture() {
  const dir = await mkdtemp(join(tmpdir(), "storage-migrate-"));
  dirs.push(dir);
  const local = new LocalVideoStorage(dir);
  const bytes = Buffer.from("original-video");
  const key = await local.put(bytes);
  const owner = randomUUID(),
    project = randomUUID();
  let now = Date.parse("2026-11-01T00:00:00Z");
  const media: VideoMedia = {
    _id: randomUUID(),
    schemaVersion: 1,
    creatorId: owner,
    projectId: project,
    kind: "export",
    storageKey: key,
    mimeType: "video/mp4",
    bytes: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    durationSeconds: 30,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + 30 * 86400000).toISOString(),
  };
  const state: {
    media: VideoMedia | null;
    control: VideoControl;
    registry: StorageState;
    active: boolean;
    manifest: string;
  } = {
    media,
    control: emptyVideoControl(),
    registry: emptyStorageState(),
    active: true,
    manifest: "unchanged-frozen-manifest",
  };
  state.control.jobs = [
    {
      _id: randomUUID(),
      creatorId: owner,
      projectId: project,
      status: "succeeded",
      output: structuredClone(media),
    } as VideoJob,
  ];
  let failLedger = false;
  const db = {
    collection(name: string) {
      if (name === "video_media")
        return {
          findOne: async (q: { _id: string; creatorId: string }) =>
            state.media?._id === q._id && state.media.creatorId === q.creatorId
              ? structuredClone(state.media)
              : null,
          find: (q: { creatorId: string; _id?: string }) => ({
            limit: () => ({
              toArray: async () =>
                state.media &&
                state.media.creatorId === q.creatorId &&
                (!q._id || q._id === state.media._id)
                  ? [structuredClone(state.media)]
                  : [],
            }),
          }),
          updateOne: async (
            _q: unknown,
            update: {
              $set: { storageLocation: VideoMedia["storageLocation"] };
            },
          ) => {
            state.media!.storageLocation = update.$set.storageLocation;
            return { modifiedCount: 1 };
          },
        };
      if (name === "users")
        return { findOne: async () => (state.active ? { _id: owner } : null) };
      if (name === "video_job_control")
        return {
          findOne: async () => structuredClone(state.control),
          replaceOne: async (q: { version: number }, value: VideoControl) => {
            if (failLedger) {
              failLedger = false;
              return { modifiedCount: 0 };
            }
            if (q.version !== state.control.version)
              return { modifiedCount: 0 };
            state.control = structuredClone(value);
            return { modifiedCount: 1 };
          },
        };
      if (name === "video_storage_control")
        return {
          findOne: async () => structuredClone(state.registry),
          replaceOne: async (q: { version: number }, value: StorageState) => {
            if (q.version !== state.registry.version)
              return { modifiedCount: 0 };
            state.registry = structuredClone(value);
            return { modifiedCount: 1 };
          },
        };
      throw Error("Unexpected collection");
    },
  };
  const client = {
    startSession: () => ({
      withTransaction: async (fn: () => Promise<void>) => {
        const before = structuredClone(state);
        try {
          await fn();
        } catch (error) {
          Object.assign(state, before);
          throw error;
        }
      },
      endSession: async () => {},
    }),
  };
  const registry: StorageRegistry = {
    snapshot: async () => structuredClone(state.registry),
    atomic: async (fn) => {
      const next = structuredClone(state.registry);
      const result = fn(next);
      next.version++;
      state.registry = next;
      return result;
    },
  };
  const config = r2Config({
    VIDEO_STORAGE_PROVIDER: "r2",
    R2_ACCOUNT_ID: "a".repeat(32),
    R2_BUCKET: "private-test",
    R2_ACCESS_KEY_ID: "key",
    R2_SECRET_ACCESS_KEY: "secret",
  })!;
  const objects = new Map<string, Buffer>();
  const objectClient = {
    send: async (
      command: PutObjectCommand | GetObjectCommand | DeleteObjectCommand,
    ) => {
      const objectKey = command.input.Key!;
      if (command instanceof PutObjectCommand) {
        if (objects.has(objectKey)) throw Error("exists");
        objects.set(objectKey, Buffer.from(command.input.Body as Uint8Array));
        return {};
      }
      if (command instanceof DeleteObjectCommand) {
        objects.delete(objectKey);
        return {};
      }
      const body = objects.get(objectKey);
      if (!body) throw Error("missing");
      return { ContentLength: body.length, Body: Readable.from([body]) };
    },
  };
  const cloud = new RoutedVideoStorage(
    local,
    registry,
    config,
    "r2",
    objectClient,
    () => now,
  );
  const migration = new VideoStorageMigration(
    client as unknown as MongoClient,
    db as unknown as Db,
    local,
    cloud,
    () => now,
  );
  return {
    state,
    media,
    owner,
    bytes,
    local,
    cloud,
    migration,
    objects,
    advance: (ms: number) => {
      now += ms;
    },
    failNextLedger: () => {
      failLedger = true;
    },
  };
}

it("copies and switches media and saved jobs together, preserving local bytes and manifests, then rolls back", async () => {
  const f = await fixture();
  expect((await f.migration.inventory(f.owner))[0]).toMatchObject({
    backend: "local",
    source: "verified",
  });
  expect(await f.migration.copy(f.owner, f.media._id)).toMatchObject({
    status: "migrated",
  });
  expect(f.state.media!.storageLocation?.backend).toBe("r2");
  expect(f.state.control.jobs[0].output?.storageLocation).toEqual(
    f.state.media!.storageLocation,
  );
  expect(
    await f.cloud.read(f.media.storageKey, f.state.media!.storageLocation),
  ).toEqual(f.bytes);
  expect(await f.local.read(f.media.storageKey)).toEqual(f.bytes);
  expect(f.state.manifest).toBe("unchanged-frozen-manifest");
  expect((await f.migration.copy(f.owner, f.media._id)).status).toBe(
    "already-migrated",
  );
  await f.migration.rollback(f.owner, f.media._id);
  expect(f.state.media!.storageLocation).toEqual({ backend: "local" });
  expect(f.state.control.jobs[0].output?.storageLocation).toEqual({
    backend: "local",
  });
  await f.migration.cleanupCopy(f.owner, f.media._id, "r2");
  expect(
    (await f.migration.cleanupCopy(f.owner, f.media._id, "r2")).status,
  ).toBe("copy-already-removed");
  expect(f.objects.size).toBe(0);
  expect(await f.local.read(f.media.storageKey)).toEqual(f.bytes);
});

it("resumes after a transactional conflict without switching references or duplicating the cloud object", async () => {
  const f = await fixture();
  f.failNextLedger();
  await expect(f.migration.copy(f.owner, f.media._id)).rejects.toThrow(
    "Video jobs changed",
  );
  expect(f.state.media!.storageLocation).toBeUndefined();
  expect(f.objects.size).toBe(1);
  await f.migration.copy(f.owner, f.media._id);
  expect(f.objects.size).toBe(1);
  expect(f.state.media!.storageLocation?.backend).toBe("r2");
});

it("rejects foreign, corrupt, expired and active-job sources", async () => {
  const f = await fixture();
  await expect(f.migration.copy(randomUUID(), f.media._id)).rejects.toThrow(
    "Owned media not found",
  );
  f.state.control.jobs[0].status = "rendering";
  await expect(f.migration.copy(f.owner, f.media._id)).rejects.toThrow("idle");
  expect(f.objects.size).toBe(0);
  f.state.control.jobs[0].status = "succeeded";
  const originalHash = f.state.media!.sha256;
  f.state.media!.sha256 = "0".repeat(64);
  await expect(f.migration.copy(f.owner, f.media._id)).rejects.toThrow(
    "checksum",
  );
  f.state.media!.sha256 = originalHash;
  f.advance(30 * 86400000);
  await expect(f.migration.copy(f.owner, f.media._id)).rejects.toThrow(
    "expires too soon",
  );
});

it("keeps the local rollback copy for at least seven days and disables rollback before explicit removal", async () => {
  const f = await fixture();
  await f.migration.copy(f.owner, f.media._id);
  await expect(
    f.migration.cleanupCopy(f.owner, f.media._id, "local"),
  ).rejects.toThrow("seven-day");
  f.advance(8 * 86400000);
  await f.migration.cleanupCopy(f.owner, f.media._id, "local");
  await expect(f.local.read(f.media.storageKey)).rejects.toThrow();
  await expect(f.migration.rollback(f.owner, f.media._id)).rejects.toThrow(
    "Local media is missing",
  );
  expect((await f.migration.copy(f.owner, f.media._id)).status).toBe(
    "already-migrated",
  );
  expect(f.objects.size).toBe(1);
});

it("removes a local rollback copy immediately only on explicit request after checking R2", async () => {
  const f = await fixture();
  await f.migration.copy(f.owner, f.media._id);
  await f.migration.cleanupCopy(f.owner, f.media._id, "local", {
    discardRollback: true,
  });
  await expect(f.local.read(f.media.storageKey)).rejects.toThrow();
  expect((await f.migration.copy(f.owner, f.media._id)).status).toBe(
    "already-migrated",
  );
});
