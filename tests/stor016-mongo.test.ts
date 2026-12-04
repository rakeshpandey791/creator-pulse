import { it, expect } from "vitest";
import { randomUUID, createHash } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { MongoClient } from "mongodb";
import {
  DeleteObjectCommand,
  type GetObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import type { VideoMedia } from "@creator-pulse/contracts";
import { LocalVideoStorage } from "../packages/video/src/job-storage.js";
import {
  RoutedVideoStorage,
  r2Config,
  verifyVideoStorageSchema,
} from "../packages/video/src/r2-storage.js";
import { MongoStorageRegistry } from "../packages/video/src/storage-registry.js";
import { VideoStorageMigration } from "../packages/video/src/storage-migration.js";

it.skipIf(!process.env.STOR016_TEST_MONGO_URI)(
  "migrates and rolls back against an isolated real MongoDB replica set with strict schemas",
  async () => {
    const uri = process.env.STOR016_TEST_MONGO_URI!;
    const liveR2 = process.env.STOR016_LIVE_R2 === "true";
    if (
      liveR2 &&
      (process.env.STOR016_ALLOW_LIVE !== "true" ||
        !process.env.R2_BUCKET ||
        process.env.STOR016_R2_TEST_BUCKET !== process.env.R2_BUCKET)
    )
      throw Error(
        "Live R2 migration test requires explicit matching test-bucket opt-in",
      );
    if (
      !/^mongodb:\/\/127\.0\.0\.1:\d+\/stor016\?directConnection=true$/u.test(
        uri,
      )
    )
      throw Error("Only the disposable loopback stor016 database is allowed");
    const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
    const dir = await mkdtemp(join(tmpdir(), "stor016-real-mongo-"));
    await client.connect();
    const db = client.db("stor016");
    const owner = randomUUID(),
      projectId = randomUUID(),
      mediaId = randomUUID();
    const local = new LocalVideoStorage(dir);
    const bytes = Buffer.from("isolated-real-mongo-fixture");
    const key = await local.put(bytes);
    const now = Date.now();
    const media: VideoMedia = {
      _id: mediaId,
      schemaVersion: 1,
      creatorId: owner,
      projectId,
      kind: "export",
      storageKey: key,
      mimeType: "video/mp4",
      bytes: bytes.length,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      durationSeconds: 30,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + 29 * 86400000).toISOString(),
    };
    const jobId = randomUUID();
    const job = {
      _id: jobId,
      creatorId: owner,
      projectId,
      kind: "export",
      idempotencyKey: "stor016-fixture",
      inputHash: "0".repeat(64),
      period: new Date(now).toISOString().slice(0, 7),
      status: "succeeded",
      attempts: 1,
      createdAt: media.createdAt,
      updatedAt: media.createdAt,
      expiresAt: media.expiresAt,
      request: {},
      exportIds: [],
      output: media,
    };
    const objects = new Map<string, Buffer>();
    const clientFake = {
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
    const config = r2Config(
      liveR2
        ? {
            ...process.env,
            VIDEO_STORAGE_PROVIDER: "r2",
            R2_NAMESPACE: `stor016-migration-${randomUUID().replaceAll("-", "").slice(0, 16)}`,
          }
        : {
            VIDEO_STORAGE_PROVIDER: "r2",
            R2_ACCOUNT_ID: "a".repeat(32),
            R2_BUCKET: "isolated-test",
            R2_ACCESS_KEY_ID: "fixture",
            R2_SECRET_ACCESS_KEY: "fixture",
          },
    )!;
    const cloud = new RoutedVideoStorage(
      local,
      new MongoStorageRegistry(db),
      config,
      "r2",
      liveR2 ? undefined : clientFake,
    );
    const migration = new VideoStorageMigration(client, db, local, cloud);
    try {
      await verifyVideoStorageSchema(db);
      await db
        .collection("users")
        .insertOne({ _id: owner as never, status: "active", deletedAt: null });
      await db.collection<VideoMedia>("video_media").insertOne(media);
      await db.collection("video_job_control").insertOne({
        _id: "pilot" as never,
        version: 0,
        jobs: [job],
        counts: { [`${job.period}:${owner}`]: 1 },
        purging: [],
      });
      expect((await migration.inventory(owner, mediaId))[0]).toMatchObject({
        source: "verified",
        backend: "local",
      });
      await migration.copy(owner, mediaId);
      const saved = await db
        .collection<VideoMedia>("video_media")
        .findOne({ _id: mediaId });
      expect(saved?.storageLocation?.backend).toBe("r2");
      const control = await db
        .collection("video_job_control")
        .findOne({ _id: "pilot" as never });
      expect(control!.jobs[0].output.storageLocation).toEqual(
        saved!.storageLocation,
      );
      expect(await cloud.read(key, saved!.storageLocation)).toEqual(bytes);
      expect(await local.read(key)).toEqual(bytes);
      expect(control!.counts[`${job.period}:${owner}`]).toBe(1);
      await migration.rollback(owner, mediaId);
      expect(
        (
          await db
            .collection<VideoMedia>("video_media")
            .findOne({ _id: mediaId })
        )?.storageLocation,
      ).toEqual({ backend: "local" });
      await migration.cleanupCopy(owner, mediaId, "r2");
      expect(objects.size).toBe(0);
      expect(await local.read(key)).toEqual(bytes);
    } finally {
      if (liveR2) await cloud.remove(key);
      await client.close();
      await rm(dir, { recursive: true, force: true });
    }
  },
  30000,
);
