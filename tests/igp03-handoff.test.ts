import "reflect-metadata";
import { createHash, randomUUID } from "node:crypto";
import { Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { VideoExport, VideoMedia } from "@creator-pulse/contracts";
import { expect, it, vi } from "vitest";
import { InstagramMediaController } from "../apps/api/src/instagram/media-handoff.controller.js";
import {
  InstagramMediaHandoff,
  instagramMediaOrigin,
  type InstagramMediaGrant,
} from "../apps/api/src/instagram/media-handoff.js";
import { VideoService } from "../apps/api/src/video/video.service.js";
import { InMemoryVideoStore } from "../apps/api/src/video/video-store.js";
import { renderFixture } from "./fixtures/vid03.js";

function fixture() {
  const { manifest } = renderFixture();
  const owner = manifest.project.creatorId;
  const projectId = manifest.project._id;
  const connectionId = randomUUID();
  let destination: string | null = connectionId;
  let active = true;
  let now = Date.now();
  const bytes = Buffer.from("fixture: verified MP4 bytes");
  const sha = createHash("sha256").update(bytes).digest("hex");
  const media: VideoMedia = {
    ...manifest.narration,
    _id: randomUUID(),
    storageKey: `${randomUUID()}.bin`,
    kind: "export",
    mimeType: "video/mp4",
    bytes: bytes.length,
    sha256: sha,
  };
  const output: VideoExport = {
    _id: randomUUID(),
    schemaVersion: 1,
    creatorId: owner,
    projectId,
    projectRevision: 1,
    idempotencyKey: randomUUID(),
    manifestHash: sha,
    manifest,
    status: "succeeded",
    outputMediaId: media._id,
    createdAt: media.createdAt,
    updatedAt: media.createdAt,
  };
  const store = new InMemoryVideoStore();
  store.projects.set(projectId, manifest.project);
  store.mediaItems.set(media._id, media);
  store.exports.set(output._id, output);
  const read = vi.fn(async () => bytes);
  const videos = new VideoService(
    store,
    {} as never,
    { read, put: vi.fn(), remove: vi.fn() },
    () => new Date(now),
  );
  const grants = new Map<string, InstagramMediaGrant>();
  const collection = {
    insertOne: async (row: InstagramMediaGrant) => {
      grants.set(row._id, row);
    },
    findOne: async (filter: { _id: string; expiresAt: { $gt: Date } }) => {
      const row = grants.get(filter._id);
      return row && row.expiresAt > filter.expiresAt.$gt ? row : null;
    },
    deleteMany: async (filter: { owner: string; jobId: string }) => {
      for (const row of grants.values())
        if (row.owner === filter.owner && row.jobId === filter.jobId)
          grants.delete(row._id);
    },
  };
  const inspect = vi.fn(async () => ({ passes: true }));
  const handoff = new InstagramMediaHandoff(
    collection as never,
    videos,
    async (id) => active && id === owner,
    async () => destination,
    "https://delivery.example",
    inspect,
    () => now,
  );
  const binding = {
    owner,
    jobId: randomUUID(),
    projectId,
    exportId: output._id,
    connectionId,
    sourceSha256: sha,
  };
  return {
    handoff,
    binding,
    grants,
    media,
    output,
    bytes,
    read,
    inspect,
    store,
    videos,
    time: () => now,
    advance: (ms: number) => {
      now += ms;
    },
    disconnect: () => {
      destination = null;
    },
    reconnect: () => {
      destination = randomUUID();
    },
    deleteOwner: () => {
      active = false;
    },
  };
}

it("issues a digest-only grant for the confirmed owner, export bytes, and connection", async () => {
  const f = fixture();
  await expect(
    f.handoff.issue({ ...f.binding, owner: randomUUID() }),
  ).rejects.toThrow("confirmed Instagram account");
  await expect(
    f.handoff.issue({ ...f.binding, exportId: randomUUID() }),
  ).rejects.toThrow("Video export not found");
  await expect(
    f.handoff.issue({ ...f.binding, connectionId: randomUUID() }),
  ).rejects.toThrow("confirmed Instagram account");
  await expect(
    f.handoff.issue({ ...f.binding, sourceSha256: "0".repeat(64) }),
  ).rejects.toThrow("current video export");
  f.inspect.mockResolvedValueOnce({ passes: false });
  await expect(f.handoff.issue(f.binding)).rejects.toThrow("incompatible");
  expect(f.grants.size).toBe(0);
  const grant = await f.handoff.issue(f.binding);
  const token = grant.url.split("/").at(-1)!;
  const stored = [...f.grants.values()][0];
  expect(stored).toMatchObject(f.binding);
  expect(JSON.stringify(stored)).not.toContain(token.slice(0, -4));
  expect(Date.parse(grant.expiresAt)).toBe(f.time() + 480_000);
  expect(await f.handoff.fetch(token)).toEqual(f.bytes);
  expect(await f.handoff.fetch(token)).toEqual(f.bytes);
  await expect(
    f.handoff.fetch((token.startsWith("z") ? "a" : "z") + token.slice(1)),
  ).rejects.toMatchObject({ status: 404 });
  await expect(
    f.videos.downloadExport(
      randomUUID(),
      f.binding.projectId,
      f.binding.exportId,
    ),
  ).rejects.toMatchObject({ status: 404 });
});

it("fails closed for expired, missing, modified and revoked exports while preserving private download", async () => {
  const f = fixture();
  f.media.expiresAt = new Date(f.time() + 1300).toISOString();
  const short = await f.handoff.issue(f.binding);
  const token = short.url.split("/").at(-1)!;
  expect(short.expiresAt).toBe(f.media.expiresAt);
  f.read.mockRejectedValueOnce(Error("missing"));
  await expect(f.handoff.fetch(token)).rejects.toMatchObject({ status: 404 });
  f.read.mockResolvedValueOnce(Buffer.from("modified bytes"));
  await expect(f.handoff.fetch(token)).rejects.toMatchObject({ status: 404 });
  const different = { ...f.media, _id: randomUUID() };
  f.store.mediaItems.set(different._id, different);
  f.output.outputMediaId = different._id;
  await expect(f.handoff.fetch(token)).rejects.toMatchObject({ status: 404 });
  f.output.outputMediaId = f.media._id;
  f.advance(1300);
  await expect(f.handoff.fetch(token)).rejects.toMatchObject({ status: 404 });
  f.media.expiresAt = new Date(f.time() + 600_000).toISOString();
  const full = (await f.handoff.issue(f.binding)).url.split("/").at(-1)!;
  await f.handoff.revokeJob(randomUUID(), f.binding.jobId);
  expect(await f.handoff.fetch(full)).toEqual(f.bytes);
  await f.handoff.revokeJob(f.binding.owner, f.binding.jobId);
  await expect(f.handoff.fetch(full)).rejects.toMatchObject({ status: 404 });
  expect(
    (
      await f.videos.downloadExport(
        f.binding.owner,
        f.binding.projectId,
        f.binding.exportId,
      )
    ).bytes,
  ).toEqual(f.bytes);
});

it("invalidates existing grants on disconnect, reconnect or owner deletion", async () => {
  const f = fixture();
  const token = (await f.handoff.issue(f.binding)).url.split("/").at(-1)!;
  const anotherOwner = fixture();
  const another = (await anotherOwner.handoff.issue(anotherOwner.binding)).url
    .split("/")
    .at(-1)!;
  f.read.mockImplementationOnce(async () => {
    f.disconnect();
    return f.bytes;
  });
  await expect(f.handoff.fetch(token)).rejects.toMatchObject({ status: 404 });
  f.reconnect();
  await expect(f.handoff.fetch(token)).rejects.toMatchObject({ status: 404 });
  expect(await anotherOwner.handoff.fetch(another)).toEqual(anotherOwner.bytes);
  anotherOwner.deleteOwner();
  await expect(anotherOwner.handoff.fetch(another)).rejects.toMatchObject({
    status: 404,
  });
});

it("serves full and repeated byte-range reads over HTTP with no caching or grant issuance route", async () => {
  const f = fixture();
  const grant = await f.handoff.issue(f.binding);
  class TestModule {}
  Module({
    controllers: [InstagramMediaController],
    providers: [{ provide: InstagramMediaHandoff, useValue: f.handoff }],
  })(TestModule);
  const app = await NestFactory.create(TestModule, { logger: false });
  app.setGlobalPrefix("v1");
  await app.listen(0, "127.0.0.1");
  try {
    const url = `${await app.getUrl()}${new URL(grant.url).pathname}`;
    const head = await fetch(url, { method: "HEAD" });
    expect(head.status).toBe(200);
    expect(head.headers.get("content-length")).toBe(String(f.bytes.length));
    expect(head.headers.get("content-type")).toBe("video/mp4");
    expect(head.headers.get("cache-control")).toBe("private, no-store");
    expect(await head.text()).toBe("");
    for (const [range, start, end] of [
      ["bytes=0-4", 0, 4],
      ["bytes=0-4", 0, 4],
      ["bytes=-3", f.bytes.length - 3, f.bytes.length - 1],
      ["bytes=5-", 5, f.bytes.length - 1],
    ] as const) {
      const response = await fetch(url, { headers: { Range: range } });
      expect(response.status).toBe(206);
      expect(response.headers.get("content-range")).toBe(
        `bytes ${start}-${end}/${f.bytes.length}`,
      );
      expect(Buffer.from(await response.arrayBuffer())).toEqual(
        f.bytes.subarray(start, end + 1),
      );
    }
    const full = await fetch(url);
    expect(Buffer.from(await full.arrayBuffer())).toEqual(f.bytes);
    const failed = await fetch(url, { headers: { Range: "bytes=5000-" } });
    expect(failed.status).toBe(416);
    expect(failed.headers.get("content-range")).toBe(
      `bytes */${f.bytes.length}`,
    );
    expect((await fetch(url, { method: "POST" })).status).toBe(404);
    await f.handoff.revokeJob(f.binding.owner, f.binding.jobId);
    expect((await fetch(url)).status).toBe(404);
  } finally {
    await app.close();
  }
});

it("requires an explicitly configured HTTPS origin", () => {
  expect(instagramMediaOrigin(undefined)).toBeNull();
  expect(instagramMediaOrigin("https://delivery.example/")).toBe(
    "https://delivery.example",
  );
  for (const invalid of [
    "http://delivery.example",
    "https://delivery.example/api",
    "https://admin:secret@delivery.example",
    "https://delivery.example/?query=1",
  ])
    expect(() => instagramMediaOrigin(invalid)).toThrow("HTTPS origin");
});
