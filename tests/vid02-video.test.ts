import "reflect-metadata";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  ConflictException,
  GoneException,
  NotFoundException,
} from "@nestjs/common";
import { validateVideoTimeline } from "@creator-pulse/contracts";
import { sourceFixture, wav, timeline } from "./fixtures/vid02.js";
import {
  LocalMediaStorage,
  inspectNarration,
} from "../apps/api/src/video/media-storage.js";
import { InMemoryVideoStore } from "../apps/api/src/video/video-store.js";
import { VideoService } from "../apps/api/src/video/video.service.js";

const directories: string[] = [];
afterEach(async () => {
  await Promise.all(
    directories
      .splice(0)
      .map((path) => rm(path, { recursive: true, force: true })),
  );
});
async function setup() {
  const source = sourceFixture();
  const directory = await mkdtemp(join(tmpdir(), "vid02-"));
  directories.push(directory);
  const store = new InMemoryVideoStore();
  const storage = new LocalMediaStorage(directory);
  let now = new Date("2026-11-14T00:00:00.000Z");
  const service = new VideoService(
    store,
    source.generations,
    storage,
    () => now,
  );
  const script = await service.approveScript(source.owner, source.approval);
  const project = await service.createProject(source.owner, {
    schemaVersion: 1,
    scriptRevisionId: script._id,
  });
  return {
    ...source,
    directory,
    store,
    storage,
    service,
    script,
    project,
    advance: () => {
      now = new Date("2026-11-22T00:00:00.000Z");
    },
  };
}

describe("VID-02 video contracts and storage", () => {
  it("issues media access only for the owner and honors expiry", async () => {
    const { service, store, storage, owner, project, advance } = await setup();
    const media = await service.uploadNarration(
      owner,
      project._id,
      wav(),
      "audio/wav",
    );
    expect(await service.mediaAccess(owner, project._id, media._id)).toEqual({
      kind: "local",
    });
    await expect(
      service.mediaAccess(randomUUID(), project._id, media._id),
    ).rejects.toThrow(NotFoundException);
    store.mediaItems.get(media._id)!.storageLocation = {
      backend: "r2",
      bucket: "private",
      objectKey: "owner/object",
    };
    Object.assign(storage, {
      signedRead: async () => ({
        url: "https://example.invalid/signed",
        expiresAt: "2099-01-01T00:00:00Z",
      }),
    });
    expect(
      await service.mediaAccess(owner, project._id, media._id),
    ).toMatchObject({ kind: "r2" });
    advance();
    await expect(
      service.mediaAccess(owner, project._id, media._id),
    ).rejects.toThrow();
  });
  it("keeps private storage locations out of workspace responses and refuses cloud media as local", async () => {
    const { service, store, owner, project } = await setup();
    const media = await service.uploadNarration(
      owner,
      project._id,
      wav(),
      "audio/wav",
    );
    const stored = store.mediaItems.get(media._id)!;
    stored.storageLocation = { backend: "local" };
    store.projects.get(project._id)!.narrationMediaId = media._id;
    expect(
      (await service.workspace(owner, project._id)).narration,
    ).not.toHaveProperty("storageLocation");
    expect(
      (await service.download(owner, project._id, media._id)).bytes,
    ).toEqual(wav());
    stored.storageLocation = {
      backend: "r2",
      bucket: "private",
      objectKey: "owner/file",
    };
    await expect(
      service.download(owner, project._id, media._id),
    ).rejects.toThrow();
  });
  it("approves production script asset keys and legacy UUIDs while rejecting foreign/sibling references", async () => {
    const { service, owner, approval, generations, generationId, assetId } =
      await setup();
    expect((await service.approveScript(owner, approval)).assetId).toBe(
      `${generationId}:script`,
    );
    for (const invalid of [
      `${randomUUID()}:script`,
      `${generationId}:hook:0`,
      `${generationId}:cta`,
      "../script",
    ])
      await expect(
        service.approveScript(owner, { ...approval, assetId: invalid }),
      ).rejects.toThrow("Invalid saved script reference");
    await expect(
      service.approveScript(owner, { ...approval, generationId: assetId }),
    ).rejects.toThrow("Invalid video reference");
    const legacy = randomUUID();
    generations.assets.set(legacy, {
      ...generations.assets.get(assetId)!,
      _id: legacy,
    });
    generations.operations.get(generationId)!.resultAssetIds.push(legacy);
    const script = await service.approveScript(owner, {
      ...approval,
      assetId: legacy,
    });
    expect(script.assetId).toBe(legacy);
    await expect(
      service.createProject(owner, {
        schemaVersion: 1,
        scriptRevisionId: assetId,
      }),
    ).rejects.toThrow("Invalid video reference");
  });
  it("cleans file bytes when metadata persistence fails and refuses corrupt downloads", async () => {
    const { service, owner, project, store, storage } = await setup();
    const media = await service.uploadNarration(
      owner,
      project._id,
      wav(),
      "audio/wav",
    );
    const record = store.mediaItems.get(media._id)!;
    store.mediaItems.set(media._id, { ...record, sha256: "0".repeat(64) });
    await expect(
      service.download(owner, project._id, media._id),
    ).rejects.toThrow("verification");
    let writtenKey = "";
    const originalPut = storage.put.bind(storage);
    storage.put = async (bytes) => {
      writtenKey = await originalPut(bytes);
      return writtenKey;
    };
    store.insertMedia = async () => {
      throw new Error("metadata unavailable");
    };
    await expect(
      service.uploadNarration(owner, project._id, wav(), "audio/wav"),
    ).rejects.toThrow("metadata unavailable");
    expect(writtenKey).toBeTruthy();
    await expect(storage.read(writtenKey)).rejects.toThrow();
  });
  it("requires explicit approval and an owned completed script, rejecting orphan references", async () => {
    const {
      service,
      owner,
      approval,
      generations,
      generationId,
      assetId,
      ideaId,
    } = await setup();
    await expect(
      service.approveScript(owner, { ...approval, approved: false }),
    ).rejects.toThrow("approve");
    await expect(service.approveScript(randomUUID(), approval)).rejects.toThrow(
      NotFoundException,
    );
    generations.operations.get(generationId)!.status = "failed";
    await expect(service.approveScript(owner, approval)).rejects.toThrow(
      NotFoundException,
    );
    generations.operations.get(generationId)!.status = "succeeded";
    const originalAsset = generations.assets.get(assetId)!;
    generations.assets.delete(assetId);
    await expect(service.approveScript(owner, approval)).rejects.toThrow(
      NotFoundException,
    );
    generations.assets.set(assetId, originalAsset);
    generations.ideas.delete(ideaId);
    await expect(service.approveScript(owner, approval)).rejects.toThrow(
      NotFoundException,
    );
  });
  it("creates immutable approved revisions from edited text and isolates project ownership", async () => {
    const { service, owner, approval, project, script } = await setup();
    const edited = await service.approveScript(owner, {
      ...approval,
      content: "अब छोटा ब्रेक लें।",
    });
    expect(edited._id).not.toBe(script._id);
    expect((await service.project(owner, project._id)).script.content).toBe(
      script.content,
    );
    await expect(service.project(randomUUID(), project._id)).rejects.toThrow(
      NotFoundException,
    );
    await expect(
      service.createProject(randomUUID(), {
        schemaVersion: 1,
        scriptRevisionId: script._id,
      }),
    ).rejects.toThrow(NotFoundException);
    await expect(
      service.createProject(owner, {
        schemaVersion: 2,
        scriptRevisionId: script._id,
      }),
    ).rejects.toThrow("version");
    await expect(
      service.createProject(owner, {
        schemaVersion: 1,
        scriptRevisionId: script._id,
        url: "https://example.org/a.wav",
      }),
    ).rejects.toThrow("Unknown");
  });
  it("rejects stale concurrent edits atomically", async () => {
    const { service, owner, project } = await setup();
    const changes = {
      schemaVersion: 1,
      expectedRevision: 1,
      narrationMediaId: null,
      ...timeline,
    };
    const result = await Promise.allSettled([
      service.updateProject(owner, project._id, changes),
      service.updateProject(owner, project._id, changes),
    ]);
    expect(result.filter((item) => item.status === "fulfilled")).toHaveLength(
      1,
    );
    expect(
      (
        result.find(
          (item) => item.status === "rejected",
        ) as PromiseRejectedResult
      ).reason,
    ).toBeInstanceOf(ConflictException);
  });
  it("validates enum, lengths, counts, duplicate ids, nonfinite, overlap and caption bounds", () => {
    expect(
      validateVideoTimeline(timeline.scenes, timeline.captions, 30).scenes,
    ).toHaveLength(1);
    const scene = timeline.scenes[0]!;
    const caption = timeline.captions[0]!;
    for (const scenes of [
      [{ ...scene, template: "eval" }],
      [{ ...scene, title: "x".repeat(121) }],
      [{ ...scene, title: "<svg>" }],
      [{ ...scene, start: NaN }],
      Array(13).fill(scene),
    ])
      expect(() => validateVideoTimeline(scenes, [], 30)).toThrow();
    for (const captions of [
      [{ ...caption, end: 31 }],
      [{ ...caption, start: -1 }],
      [{ ...caption, start: 30 }],
      [caption, caption],
      Array(121).fill(caption),
    ])
      expect(() => validateVideoTimeline([], captions, 30)).toThrow();
  });
  it("measures PCM bytes and rejects spoofed MIME, corrupt headers, oversize and out-of-range audio", () => {
    expect(inspectNarration(wav(60), "audio/wav").durationSeconds).toBe(60);
    for (const [bytes, mime] of [
      [wav(), "audio/webm"],
      [Buffer.from("WAVE"), "audio/wav"],
      [wav(29), "audio/wav"],
      [wav(61), "audio/wav"],
      [Buffer.alloc(11 * 1024 * 1024), "audio/wav"],
    ] as const)
      expect(() => inspectNarration(bytes, mime)).toThrow();
    const corrupt = wav();
    corrupt.writeUInt32LE(1, 28);
    expect(() => inspectNarration(corrupt, "audio/wav")).toThrow();
    const truncated = wav().subarray(0, 500);
    expect(() => inspectNarration(truncated, "audio/wav")).toThrow();
  });
  it("scopes narration and downloads to project/owner; preserves bytes and hides storage keys", async () => {
    const { service, owner, project } = await setup();
    const media = await service.uploadNarration(
      owner,
      project._id,
      wav(),
      "audio/wav",
    );
    expect(media).not.toHaveProperty("storageKey");
    expect(
      (await service.download(owner, project._id, media._id)).bytes,
    ).toEqual(wav());
    await expect(
      service.download(randomUUID(), project._id, media._id),
    ).rejects.toThrow(NotFoundException);
    const other = await service.createProject(owner, {
      schemaVersion: 1,
      scriptRevisionId: project.scriptRevisionId,
    });
    await expect(service.download(owner, other._id, media._id)).rejects.toThrow(
      NotFoundException,
    );
    await expect(
      service.updateProject(owner, other._id, {
        schemaVersion: 1,
        expectedRevision: 1,
        ...timeline,
        narrationMediaId: media._id,
      }),
    ).rejects.toThrow(NotFoundException);
    await expect(
      service.uploadNarration(owner, project._id, wav(40), "audio/wav"),
    ).rejects.toThrow("match");
  });
  it("denies expired and missing media and rejects traversal/symlinks", async () => {
    const { service, owner, project, storage, store, directory, advance } =
      await setup();
    const media = await service.uploadNarration(
      owner,
      project._id,
      wav(),
      "audio/wav",
    );
    await expect(storage.read("../../.env")).rejects.toThrow(
      "Invalid storage key",
    );
    const link = `${randomUUID()}.bin`;
    await symlink("/etc/hosts", join(directory, link));
    await expect(storage.read(link)).rejects.toThrow();
    const key = store.mediaItems.get(media._id)!.storageKey;
    await storage.remove(key);
    await expect(
      service.download(owner, project._id, media._id),
    ).rejects.toThrow(GoneException);
    advance();
    await expect(
      service.download(owner, project._id, media._id),
    ).rejects.toThrow("expired");
  });
  it("prepares an immutable export manifest; deduplicates requests and rejects conflicting keys", async () => {
    const { service, owner, project, store } = await setup();
    const media = await service.uploadNarration(
      owner,
      project._id,
      wav(),
      "audio/wav",
    );
    await service.updateProject(owner, project._id, {
      schemaVersion: 1,
      expectedRevision: 1,
      ...timeline,
      narrationMediaId: media._id,
    });
    const request = {
      schemaVersion: 1,
      expectedRevision: 2,
      idempotencyKey: "export-request-1",
    };
    const results = await Promise.all([
      service.prepareExport(owner, project._id, request),
      service.prepareExport(owner, project._id, request),
    ]);
    expect(results[0]!._id).toBe(results[1]!._id);
    expect(results[0]!.status).toBe("prepared");
    expect(results[0]!.manifest.narration).not.toHaveProperty("storageKey");
    await expect(
      service.downloadExport(owner, project._id, results[0]!._id),
    ).rejects.toThrow("not ready");
    await expect(
      service.export(randomUUID(), project._id, results[0]!._id),
    ).rejects.toThrow(NotFoundException);
    await service.updateProject(owner, project._id, {
      schemaVersion: 1,
      expectedRevision: 2,
      ...timeline,
      narrationMediaId: media._id,
      captions: [{ ...timeline.captions[0], text: "Edited" }],
    });
    expect(
      (await service.export(owner, project._id, results[0]!._id)).manifest
        .project.revision,
    ).toBe(2);
    await expect(
      service.prepareExport(owner, project._id, {
        ...request,
        expectedRevision: 3,
      }),
    ).rejects.toThrow(ConflictException);
    expect(store.exports.size).toBe(1);
  });
});
