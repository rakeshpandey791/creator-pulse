import { afterEach, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import {
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import {
  RoutedVideoStorage,
  r2Config,
} from "../packages/video/src/r2-storage.js";
import { MemoryStorageRegistry } from "../packages/video/src/storage-registry.js";
import { LocalVideoStorage } from "../packages/video/src/job-storage.js";
const folders: string[] = [];
afterEach(async () => {
  for (const f of folders.splice(0))
    await rm(f, { recursive: true, force: true });
});
async function setup(clock = () => Date.now()) {
  const root = await mkdtemp(join(tmpdir(), "stor01-"));
  folders.push(root);
  const config = r2Config({
    VIDEO_STORAGE_PROVIDER: "r2",
    R2_ACCOUNT_ID: "a".repeat(32),
    R2_BUCKET: "private-test",
    R2_ACCESS_KEY_ID: "test",
    R2_SECRET_ACCESS_KEY: "fixture-secret",
  })!;
  const registry = new MemoryStorageRegistry(),
    local = new LocalVideoStorage(root),
    objects = new Map<string, Buffer>();
  let corrupt = false,
    offline = false;
  const client = {
    send: async (
      command: PutObjectCommand | GetObjectCommand | DeleteObjectCommand,
    ) => {
      if (offline) throw Error("https://secret-do-not-expose");
      const key = command.input.Key;
      if (command instanceof PutObjectCommand) {
        if (objects.has(key)) throw Error("PreconditionFailed");
        objects.set(key, Buffer.from(command.input.Body as Uint8Array));
        return {};
      }
      if (command instanceof DeleteObjectCommand) {
        objects.delete(key);
        return {};
      }
      if (command instanceof GetObjectCommand) {
        const bytes = objects.get(key);
        if (!bytes) throw Error("NoSuchKey");
        return {
          ContentLength: bytes.length,
          Body: Readable.from([corrupt ? Buffer.from("corrupt") : bytes]),
        };
      }
      throw Error("Unexpected command");
    },
  };
  const storage = new RoutedVideoStorage(
    local,
    registry,
    config,
    "r2",
    client,
    clock,
  );
  const context = {
    owner: randomUUID(),
    project: randomUUID(),
    kind: "export" as const,
    mimeType: "video/mp4",
  };
  return {
    storage,
    local,
    registry,
    config,
    objects,
    context,
    client,
    setCorrupt: (value: boolean) => (corrupt = value),
    setOffline: (value: boolean) => (offline = value),
  };
}
it("routes old local media and new owned R2 media by persistent file ID across separate adapter instances", async () => {
  const s = await setup();
  const old = await s.local.put(Buffer.from("legacy"));
  const key = await s.storage.put(Buffer.from("mp4"), undefined, s.context);
  expect(await s.storage.read(old)).toEqual(Buffer.from("legacy"));
  expect(await s.storage.read(key)).toEqual(Buffer.from("mp4"));
  const second = new RoutedVideoStorage(
    s.local,
    s.registry,
    s.config,
    "local",
    s.client,
  );
  expect(await second.read(key)).toEqual(Buffer.from("mp4"));
  expect((await s.registry.snapshot()).objects[key]).toMatchObject({
    backend: "r2",
    bucket: "private-test",
    state: "ready",
    owner: s.context.owner,
  });
  expect(s.storage.retentionDays("export")).toBe(30);
  expect(s.storage.retentionDays("narration")).toBe(7);
});
it("deduplicates confirmed writes, rejects key/owner mismatches and verifies actual bytes", async () => {
  const s = await setup();
  const key = await s.storage.put(Buffer.from("safe"), undefined, s.context);
  await s.storage.put(Buffer.from("safe"), key, s.context);
  expect(s.objects.size).toBe(1);
  await expect(
    s.storage.put(Buffer.from("different"), key, s.context),
  ).rejects.toThrow();
  await expect(
    s.storage.put(Buffer.from("safe"), key, {
      ...s.context,
      owner: randomUUID(),
    }),
  ).rejects.toThrow();
  await expect(s.storage.read("../secret")).rejects.toThrow();
  s.setCorrupt(true);
  await expect(s.storage.read(key)).rejects.toThrow(/verification|read/);
});
it("atomically reserves remote bytes across concurrent writes and releases on confirmed deletion", async () => {
  const s = await setup();
  s.config.ownerMaxBytes = 6;
  const results = await Promise.allSettled([
    s.storage.put(Buffer.from("1234"), undefined, s.context),
    s.storage.put(Buffer.from("5678"), undefined, s.context),
  ]);
  expect(results.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  const key = (
    results.find(
      (x) => x.status === "fulfilled",
    ) as PromiseFulfilledResult<string>
  ).value;
  expect(await s.storage.usage()).toMatchObject({
    readyBytes: 4,
    reservedBytes: 0,
    deletingBytes: 0,
  });
  await s.storage.remove(key);
  expect(await s.storage.usage()).toEqual({
    readyBytes: 0,
    reservedBytes: 0,
    deletingBytes: 0,
  });
  expect(Object.keys((await s.registry.snapshot()).objects)).toHaveLength(0);
  expect(s.objects.size).toBe(0);
});

it("prevents deletion and duplicate writers while an upload is in flight", async () => {
  const s = await setup();
  let begin!: () => void;
  let release!: () => void;
  const started = new Promise<void>((resolve) => {
    begin = resolve;
  });
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const client = {
    send: async (
      command: PutObjectCommand | GetObjectCommand | DeleteObjectCommand,
    ) => {
      if (command instanceof PutObjectCommand) {
        begin();
        await gate;
      }
      return s.client.send(command);
    },
  };
  const storage = new RoutedVideoStorage(
    s.local,
    s.registry,
    s.config,
    "r2",
    client,
  );
  const key = `${randomUUID()}.bin`;
  const upload = storage.put(Buffer.from("data"), key, s.context);
  await started;
  await expect(storage.remove(key)).rejects.toThrow(/still in progress/);
  await expect(
    storage.put(Buffer.from("data"), key, s.context),
  ).rejects.toThrow(/already in progress/);
  release();
  await upload;
  expect(await storage.read(key)).toEqual(Buffer.from("data"));
  await storage.remove(key);
  expect(s.objects.size).toBe(0);
});

it("signs only matching owned, ready media and bounds the link by media expiry", async () => {
  const s = await setup();
  const key = await s.storage.put(Buffer.from("video"), undefined, s.context);
  const record = (await s.registry.snapshot()).objects[key]!;
  const signer = new RoutedVideoStorage(s.local, s.registry, s.config, "r2");
  const media = {
    _id: randomUUID(),
    schemaVersion: 1 as const,
    creatorId: s.context.owner,
    projectId: s.context.project,
    kind: "export" as const,
    storageKey: key,
    storageLocation: {
      backend: "r2" as const,
      bucket: record.bucket,
      objectKey: record.objectKey,
    },
    mimeType: "video/mp4" as const,
    bytes: record.bytes,
    sha256: record.sha256,
    durationSeconds: 30,
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 45000).toISOString(),
  };
  const access = await signer.signedRead(media);
  const url = new URL(access.url);
  expect(url.hostname).toBe(`${"a".repeat(32)}.r2.cloudflarestorage.com`);
  expect(Number(url.searchParams.get("X-Amz-Expires"))).toBeLessThanOrEqual(45);
  expect(Date.parse(access.expiresAt)).toBeLessThanOrEqual(
    Date.parse(media.expiresAt),
  );
  await expect(
    signer.signedRead({ ...media, creatorId: randomUUID() }),
  ).rejects.toThrow();
  await expect(
    signer.signedRead({ ...media, sha256: "0".repeat(64) }),
  ).rejects.toThrow();
  await expect(
    signer.signedRead({ ...media, expiresAt: new Date(0).toISOString() }),
  ).rejects.toThrow();
});
it("keeps uncertain uploads reserved, redacts transport errors and never falls back to disk", async () => {
  const s = await setup();
  s.setOffline(true);
  const key = randomUUID() + ".bin";
  await expect(
    s.storage.put(Buffer.from("bytes"), key, s.context),
  ).rejects.toThrow("not confirmed");
  expect((await s.registry.snapshot()).objects[key]?.state).toBe("writing");
  expect(await s.storage.usage()).toMatchObject({ reservedBytes: 5 });
  await expect(s.local.read(key)).rejects.toThrow();
  s.setOffline(false);
  await s.storage.put(Buffer.from("bytes"), key, s.context);
  expect(await s.storage.read(key)).toEqual(Buffer.from("bytes"));
  s.setOffline(true);
  await expect(s.storage.remove(key)).rejects.toThrow("unavailable");
  expect((await s.registry.snapshot()).objects[key]?.state).toBe("deleting");
  s.setOffline(false);
  await s.storage.remove(key);
});

it("renders using R2 narration and saves a verified R2 export", async () => {
  let now = new Date("2026-11-14T00:00:00.000Z");
  const s = await setup(() => now.getTime());
  const { renderFixture } = await import("./fixtures/vid03.js");
  const { VideoJobs } = await import("../packages/video/src/jobs.js");
  const { MemoryVideoLedger } =
    await import("../packages/video/src/job-ledger.js");
  const { MemoryVideoJobData } =
    await import("../packages/video/src/job-data.js");
  const { createHash } = await import("node:crypto");
  const f = renderFixture();
  const p = f.manifest.project,
    m = f.manifest.narration;
  m.createdAt = now.toISOString();
  m.expiresAt = new Date(now.getTime() + 7 * 86400000).toISOString();
  await s.storage.put(f.bytes, m.storageKey, {
    owner: p.creatorId,
    project: p._id,
    kind: "narration",
    mimeType: "audio/wav",
  });
  m.storageLocation = await s.storage.location(m.storageKey);
  const data = new MemoryVideoJobData();
  data.projects.set(p._id, p);
  data.mediaItems.set(m._id, m);
  const manifest = f.manifest;
  const output = {
    _id: randomUUID(),
    schemaVersion: 1 as const,
    creatorId: p.creatorId,
    projectId: p._id,
    projectRevision: p.revision,
    idempotencyKey: "cloud-export-01",
    manifestHash: createHash("sha256")
      .update(JSON.stringify(manifest))
      .digest("hex"),
    manifest,
    status: "prepared" as const,
    outputMediaId: null,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
  data.exports.set(output._id, output);
  const jobs = new VideoJobs(
    new MemoryVideoLedger(),
    data,
    s.storage,
    { add: async () => {} },
    {},
    () => now,
  );
  const job = await jobs.startExport(p.creatorId, p._id, output._id);
  const bytes = Buffer.from("rendered-control");
  await jobs.process(job._id, {
    render: async () => ({
      bytes,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      durationSeconds: 30,
      width: 720,
      height: 1280,
      fps: 30,
      frameCount: 900,
      templateVersion: "saffron-v1",
    }),
    narrate: async () => {
      throw Error("not used");
    },
  });
  const done = await jobs.get(p.creatorId, p._id, job._id);
  expect(done.status).toBe("succeeded");
  expect(Date.parse(done.output!.expiresAt) - now.getTime()).toBe(
    30 * 86400000,
  );
  expect(done.output).not.toHaveProperty("storageLocation");
  const stored = data.mediaItems.get(done.output!._id)!;
  expect(stored.storageLocation?.backend).toBe("r2");
  expect(
    await s.storage.read(stored.storageKey, stored.storageLocation),
  ).toEqual(bytes);
  expect((await jobs.allowance(p.creatorId)).used).toBe(1);
  await jobs.ledger.atomic((state) => {
    state.jobs.find((item) => item._id === job._id)!.expiresAt = new Date(
      now.getTime() + 7 * 86400000,
    ).toISOString();
  });
  now = new Date(now.getTime() + 8 * 86400000);
  await jobs.cleanup();
  expect(data.mediaItems.has(m._id)).toBe(false);
  expect(data.exports.has(output._id)).toBe(true);
  expect(
    (await jobs.ledger.snapshot()).jobs.some((item) => item._id === job._id),
  ).toBe(true);
  expect(
    await s.storage.read(stored.storageKey, stored.storageLocation),
  ).toEqual(bytes);
  expect((await jobs.allowance(p.creatorId)).used).toBe(1);
  now = new Date(now.getTime() + 23 * 86400000);
  s.setOffline(true);
  await jobs.cleanup();
  expect(data.mediaItems.has(stored._id)).toBe(true);
  s.setOffline(false);
  await jobs.cleanup();
  expect(data.mediaItems.has(stored._id)).toBe(false);
  expect(data.exports.has(output._id)).toBe(true);
  expect((await jobs.ledger.snapshot()).counts[`2026-11:${p.creatorId}`]).toBe(
    1,
  );
});
