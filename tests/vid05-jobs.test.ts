import { afterEach, describe, expect, it } from "vitest";
import { mkdtemp, rm, utimes, mkdir, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash, randomUUID } from "node:crypto";
import type { VideoExport } from "@creator-pulse/contracts";
import {
  VideoJobs,
  type VideoJobExecutor,
} from "../packages/video/src/jobs.js";
import {
  MemoryVideoLedger,
  VideoJobError,
} from "../packages/video/src/job-ledger.js";
import { MemoryVideoJobData } from "../packages/video/src/job-data.js";
import { LocalVideoStorage } from "../packages/video/src/job-storage.js";
import { renderFixture } from "./fixtures/vid03.js";
import { NarrationInputError } from "../packages/video/src/narration.js";

const folders: string[] = [];
afterEach(async () => {
  for (const path of folders.splice(0))
    await rm(path, { recursive: true, force: true });
});
export function fakeVideoResult() {
  const bytes = Buffer.from("deterministic-mp4-fixture");
  return {
    bytes,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    durationSeconds: 30,
    width: 720 as const,
    height: 1280 as const,
    fps: 30 as const,
    frameCount: 900,
    templateVersion: "saffron-v1" as const,
  };
}
async function setup() {
  const folder = await mkdtemp(join(tmpdir(), "vid05-"));
  folders.push(folder);
  const fixture = renderFixture();
  const { manifest, bytes } = fixture;
  let now = new Date("2026-11-14T00:00:00.000Z");
  manifest.narration.createdAt = now.toISOString();
  manifest.narration.expiresAt = new Date(
    now.getTime() + 7 * 86400000,
  ).toISOString();
  const storage = new LocalVideoStorage(folder);
  await storage.put(bytes, manifest.narration.storageKey);
  const data = new MemoryVideoJobData();
  data.projects.set(manifest.project._id, manifest.project);
  data.mediaItems.set(manifest.narration._id, manifest.narration);
  const ledger = new MemoryVideoLedger();
  const queued: string[] = [];
  let online = true;
  const queue = {
    add: async (id: string) => {
      if (!online) throw new Error("Redis down");
      queued.push(id);
    },
  };
  const jobs = new VideoJobs(
    ledger,
    data,
    storage,
    queue,
    { monthlyLimit: 3 },
    () => now,
  );
  const owner = manifest.project.creatorId;
  const projectId = manifest.project._id;
  function prepare(key = randomUUID(), change = false) {
    if (change) {
      const project = data.projects.get(projectId)!;
      project.revision++;
      project.captions[0]!.text += " edit";
    }
    const project = structuredClone(data.projects.get(projectId)!);
    const nextManifest = { ...structuredClone(manifest), project };
    const output: VideoExport = {
      _id: randomUUID(),
      schemaVersion: 1,
      creatorId: owner,
      projectId,
      projectRevision: project.revision,
      idempotencyKey: key,
      manifestHash: createHash("sha256")
        .update(JSON.stringify(nextManifest))
        .digest("hex"),
      manifest: nextManifest,
      status: "prepared",
      outputMediaId: null,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };
    data.exports.set(output._id, output);
    return output;
  }
  let renders = 0;
  let transcriptions = 0;
  const executor: VideoJobExecutor = {
    render: async (_manifest, _bytes, controls) => {
      renders++;
      controls.progress(900, 900);
      return fakeVideoResult();
    },
    narrate: async (raw, _request, controls) => {
      transcriptions++;
      controls.phase("transcribing");
      return {
        wav: raw,
        sha256: createHash("sha256").update(raw).digest("hex"),
        processorVersion: "narration-v1",
        analysis: {
          durationSeconds: 30,
          sampleRate: 16000,
          channels: 1,
          rms: 0.1,
          peak: 0.2,
          activeWindowRatio: 1,
          zeroCrossingRate: 0.1,
        },
        draft: {
          schemaVersion: 1,
          mode: "manual",
          reviewRequired: true,
          requestedLanguage: "hi",
          captions: [],
          transcript: "Review these words",
          warnings: ["Native review required"],
          fallbackReason: "language_mismatch",
        },
      };
    },
  };
  return {
    jobs,
    data,
    ledger,
    storage,
    queue,
    queued,
    owner,
    projectId,
    bytes,
    executor,
    prepare,
    folder,
    advance: (ms: number) => {
      now = new Date(now.getTime() + ms);
    },
    online: (value: boolean) => {
      online = value;
    },
    counts: () => ({ renders, transcriptions }),
    clock: () => now,
  };
}
describe("VID-05 export lifecycle", () => {
  it("allows further exports after three successes under the new 60-slot default", async () => {
    const s = await setup();
    const jobs = new VideoJobs(
      s.ledger,
      s.data,
      s.storage,
      s.queue,
      {},
      s.clock,
    );
    await s.ledger.atomic((state) => {
      state.counts[`2026-11:${s.owner}`] = 3;
    });
    expect(await jobs.allowance(s.owner)).toMatchObject({
      limit: 60,
      used: 3,
      available: 57,
    });
    await jobs.startExport(s.owner, s.projectId, s.prepare()._id);
    expect(await jobs.allowance(s.owner)).toMatchObject({
      used: 3,
      reserved: 1,
      available: 56,
    });
  });
  it("enforces a global reservation cap across creators", async () => {
    const s = await setup();
    const manager = new VideoJobs(
      s.ledger,
      s.data,
      s.storage,
      s.queue,
      {
        globalMonthlyLimit: 1,
      },
      s.clock,
    );
    const first = await manager.startExport(
      s.owner,
      s.projectId,
      s.prepare()._id,
    );
    const project = structuredClone(s.data.projects.get(s.projectId)!);
    project.creatorId = randomUUID();
    project._id = randomUUID();
    const output = structuredClone(s.prepare());
    output._id = randomUUID();
    output.creatorId = project.creatorId;
    output.projectId = project._id;
    output.manifest.project = project;
    output.manifest.narration = {
      ...output.manifest.narration,
      _id: randomUUID(),
      creatorId: project.creatorId,
      projectId: project._id,
    };
    output.manifestHash = createHash("sha256")
      .update(JSON.stringify(output.manifest))
      .digest("hex");
    s.data.projects.set(project._id, project);
    s.data.mediaItems.set(
      output.manifest.narration._id,
      output.manifest.narration,
    );
    s.data.exports.set(output._id, output);
    await expect(
      manager.startExport(project.creatorId, project._id, output._id),
    ).rejects.toMatchObject({ code: "capacity" });
    await manager.cancel(s.owner, s.projectId, first._id);
    expect(
      (await manager.startExport(project.creatorId, project._id, output._id))
        .status,
    ).toBe("queued");
  });
  it("cleans abandoned render workspaces but preserves recent work and unrelated directories", async () => {
    const s = await setup();
    const old = join(s.folder, ".work", "creatorpulse-render-dead123");
    const recent = join(s.folder, ".work", "creatorpulse-render-live123");
    const unrelated = join(s.folder, ".work", "operator-files");
    for (const path of [old, recent, unrelated])
      await mkdir(path, { recursive: true });
    await utimes(old, new Date("2026-11-13"), new Date("2026-11-13"));
    await utimes(recent, new Date("2026-11-14"), new Date("2026-11-14"));
    await s.jobs.cleanup();
    await expect(stat(old)).rejects.toThrow();
    expect((await stat(recent)).isDirectory()).toBe(true);
    expect((await stat(unrelated)).isDirectory()).toBe(true);
  });
  it("deduplicates concurrent clicks/redelivery and settles once, caching unchanged exports", async () => {
    const s = await setup();
    const output = s.prepare();
    const attempts = await Promise.all(
      Array.from({ length: 10 }, () =>
        s.jobs.startExport(s.owner, s.projectId, output._id),
      ),
    );
    expect(new Set(attempts.map((job) => job._id)).size).toBe(1);
    expect(await s.jobs.allowance(s.owner)).toMatchObject({
      used: 0,
      reserved: 1,
    });
    await Promise.all(
      attempts.map((job) => s.jobs.process(job._id, s.executor)),
    );
    expect(s.counts().renders).toBe(1);
    expect(await s.jobs.allowance(s.owner)).toMatchObject({
      used: 1,
      reserved: 0,
    });
    const alias = s.prepare();
    const cached = await s.jobs.startExport(s.owner, s.projectId, alias._id);
    expect(cached._id).toBe(attempts[0]!._id);
    expect(s.data.exports.get(alias._id)?.status).toBe("succeeded");
    await s.jobs.process(cached._id, s.executor);
    expect(s.counts().renders).toBe(1);
    expect(cached).not.toHaveProperty("request");
    expect(cached).not.toHaveProperty("leaseToken");
    expect(cached.output).not.toHaveProperty("storageKey");
  });
  it("preserves replays of older exports while fresh requests use the new MP4 packaging", async () => {
    const s = await setup();
    const old = s.prepare();
    const job = await s.jobs.startExport(s.owner, s.projectId, old._id);
    await s.jobs.process(job._id, s.executor);
    await s.ledger.atomic((state) => {
      const record = state.jobs.find((value) => value._id === job._id)!;
      record.inputHash = createHash("sha256")
        .update(`${old.manifestHash}|saffron-v3-source-related-noto14ec4af4`)
        .digest("hex");
    });
    expect((await s.jobs.startExport(s.owner, s.projectId, old._id))._id).toBe(
      job._id,
    );
    const next = s.prepare();
    const fresh = await s.jobs.startExport(s.owner, s.projectId, next._id);
    expect(fresh._id).not.toBe(job._id);
    expect(fresh.status).toBe("queued");
  });
  it("enforces three successful UTC-month exports and leaves script credits out of video accounting", async () => {
    const s = await setup();
    for (let index = 0; index < 3; index++) {
      const output = s.prepare(undefined, true);
      const job = await s.jobs.startExport(s.owner, s.projectId, output._id);
      await s.jobs.process(job._id, s.executor);
    }
    await expect(
      s.jobs.startExport(s.owner, s.projectId, s.prepare(undefined, true)._id),
    ).rejects.toMatchObject({ code: "allowance" });
    expect(await s.jobs.allowance(s.owner)).toMatchObject({
      used: 3,
      available: 0,
      resetsAt: "2026-12-01T00:00:00.000Z",
    });
    s.advance(30 * 86400000);
    expect(await s.jobs.allowance(s.owner)).toMatchObject({
      used: 0,
      available: 3,
    });
  });
  it("allows one pending job per creator and fences other owners/projects", async () => {
    const s = await setup();
    const job = await s.jobs.startExport(s.owner, s.projectId, s.prepare()._id);
    await expect(
      s.jobs.startExport(s.owner, s.projectId, s.prepare(undefined, true)._id),
    ).rejects.toMatchObject({ code: "conflict" });
    await expect(
      s.jobs.get(randomUUID(), s.projectId, job._id),
    ).rejects.toMatchObject({ code: "not_found" });
    await expect(
      s.jobs.cancel(s.owner, randomUUID(), job._id),
    ).rejects.toMatchObject({ code: "not_found" });
    await expect(
      s.jobs.startExport(randomUUID(), s.projectId, s.prepare()._id),
    ).rejects.toMatchObject({ code: "not_found" });
    await s.jobs.cancel(s.owner, s.projectId, job._id);
    expect(await s.jobs.allowance(s.owner)).toMatchObject({
      used: 0,
      reserved: 0,
    });
  });
  it("recovers queue outages from the durable outbox without a second reservation", async () => {
    const s = await setup();
    s.online(false);
    const output = s.prepare();
    const job = await s.jobs.startExport(s.owner, s.projectId, output._id);
    expect(job.status).toBe("queued");
    expect(s.queued).toHaveLength(0);
    s.online(true);
    const restarted = new VideoJobs(
      s.ledger,
      s.data,
      s.storage,
      s.queue,
      {},
      s.clock,
    );
    await restarted.reconcile();
    expect(s.queued).toContain(job._id);
    await restarted.process(job._id, s.executor);
    expect((await restarted.allowance(s.owner)).used).toBe(1);
    expect(s.counts().renders).toBe(1);
  });
  it("fences a stale worker after lease recovery and never double-settles", async () => {
    const s = await setup();
    const job = await s.jobs.startExport(s.owner, s.projectId, s.prepare()._id);
    let release!: () => void;
    let entered!: () => void;
    const ready = new Promise<void>((resolve) => {
      entered = resolve;
    });
    const blocked = new Promise<void>((resolve) => {
      release = resolve;
    });
    const first = s.jobs.process(job._id, {
      ...s.executor,
      render: async () => {
        entered();
        await blocked;
        return fakeVideoResult();
      },
    });
    await ready;
    s.advance(60000);
    await s.jobs.reconcile();
    await s.jobs.process(job._id, s.executor);
    release();
    await first;
    expect(await s.jobs.allowance(s.owner)).toMatchObject({
      used: 1,
      reserved: 0,
    });
    expect((await s.jobs.get(s.owner, s.projectId, job._id)).attempts).toBe(2);
  });
  it("cancellation wins a completion race and removes output without consuming allowance", async () => {
    const s = await setup();
    const job = await s.jobs.startExport(s.owner, s.projectId, s.prepare()._id);
    let release!: () => void;
    let entered!: () => void;
    const ready = new Promise<void>((resolve) => {
      entered = resolve;
    });
    const blocked = new Promise<void>((resolve) => {
      release = resolve;
    });
    const running = s.jobs.process(job._id, {
      ...s.executor,
      render: async () => {
        entered();
        await blocked;
        return fakeVideoResult();
      },
    });
    await ready;
    await s.jobs.cancel(s.owner, s.projectId, job._id);
    release();
    await running;
    expect((await s.jobs.get(s.owner, s.projectId, job._id)).status).toBe(
      "cancelled",
    );
    expect(await s.jobs.allowance(s.owner)).toMatchObject({
      used: 0,
      reserved: 0,
    });
    expect(s.data.mediaItems.size).toBe(1);
  });
  it("preserves safe recording validation feedback while keeping internal tool errors private", async () => {
    const s = await setup();
    for (const error of [
      new NarrationInputError(
        "Your recording is 50 seconds; your script is 30 seconds.",
      ),
      new Error("private tool path or stderr"),
    ]) {
      const job = await s.jobs.stageNarration(
        s.owner,
        s.projectId,
        1,
        randomUUID(),
        renderFixture().bytes,
        "audio/wav",
      );
      await s.jobs.process(job._id, {
        ...s.executor,
        narrate: async () => {
          throw error;
        },
      });
      const failed = await s.jobs.get(s.owner, s.projectId, job._id);
      expect(failed.status).toBe("failed");
      expect(failed.error?.code).toBe(
        error instanceof NarrationInputError
          ? "invalid_recording"
          : "processing_failed",
      );
      expect(failed.error?.message).not.toContain("private tool");
      if (error instanceof NarrationInputError)
        expect(failed.error?.message).toBe(error.message);
    }
    expect((await s.jobs.allowance(s.owner)).used).toBe(0);
  });
  it("repairs the downloadable projection before reporting a completed job ready", async () => {
    const s = await setup(),
      prepared = s.prepare();
    const original = s.data.publish.bind(s.data);
    let interrupt = true;
    s.data.publish = async (job) => {
      if (job.status === "succeeded" && interrupt) {
        interrupt = false;
        throw Error("Projection temporarily unavailable");
      }
      await original(job);
    };
    const job = await s.jobs.startExport(s.owner, s.projectId, prepared._id);
    await s.jobs.process(job._id, s.executor);
    expect(s.data.exports.get(prepared._id)?.status).not.toBe("succeeded");
    expect((await s.jobs.get(s.owner, s.projectId, job._id)).status).toBe(
      "succeeded",
    );
    expect(s.data.exports.get(prepared._id)?.status).toBe("succeeded");
    // A reconciler may still hold a pre-completion snapshot; it must not undo ready.
    const terminal = (await s.ledger.snapshot()).jobs.find(
      (j) => j._id === job._id,
    )!;
    await s.data.publish({ ...terminal, status: "queued", output: undefined });
    expect(s.data.exports.get(prepared._id)?.status).toBe("succeeded");
    expect(s.data.exports.get(prepared._id)?.outputMediaId).toBe(
      terminal.output!._id,
    );
    await s.jobs.get(s.owner, s.projectId, job._id);
    expect((await s.jobs.allowance(s.owner)).used).toBe(1);
  });
  it("bounds transient retries and releases failed reservations", async () => {
    const s = await setup();
    const job = await s.jobs.startExport(s.owner, s.projectId, s.prepare()._id);
    const failing = {
      ...s.executor,
      render: async () => {
        throw Object.assign(new Error("temporary I/O"), { code: "EIO" });
      },
    };
    await s.jobs.process(job._id, failing);
    expect((await s.jobs.get(s.owner, s.projectId, job._id)).status).toBe(
      "queued",
    );
    s.advance(3000);
    await s.jobs.process(job._id, failing);
    expect((await s.jobs.get(s.owner, s.projectId, job._id)).status).toBe(
      "failed",
    );
    expect(await s.jobs.allowance(s.owner)).toMatchObject({
      used: 0,
      reserved: 0,
      available: 3,
    });
  });
  it("refuses low disk and releases a reservation on ENOSPC without retry loops", async () => {
    const s = await setup();
    const output = s.prepare();
    const capacity = s.storage.capacity.bind(s.storage);
    s.storage.capacity = async () => ({ available: 1, stored: 0 });
    await expect(
      s.jobs.startExport(s.owner, s.projectId, output._id),
    ).rejects.toBeInstanceOf(VideoJobError);
    expect((await s.ledger.snapshot()).jobs).toHaveLength(0);
    s.storage.capacity = capacity;
    const job = await s.jobs.startExport(s.owner, s.projectId, output._id);
    s.storage.put = async () => {
      throw Object.assign(new Error("disk full"), { code: "ENOSPC" });
    };
    await s.jobs.process(job._id, s.executor);
    expect((await s.jobs.get(s.owner, s.projectId, job._id)).error?.code).toBe(
      "capacity",
    );
    expect((await s.jobs.allowance(s.owner)).available).toBe(3);
  });
  it("reuses narration/transcription after caption-only edits and never attaches unreviewed words", async () => {
    const s = await setup();
    const original = structuredClone(s.data.projects.get(s.projectId)!);
    const job = await s.jobs.stageNarration(
      s.owner,
      s.projectId,
      1,
      "voice-request-1",
      s.bytes,
      "audio/wav",
    );
    await s.jobs.process(job._id, s.executor);
    const complete = await s.jobs.get(s.owner, s.projectId, job._id);
    expect(complete.status).toBe("review_required");
    expect(complete.draft?.reviewRequired).toBe(true);
    expect(s.data.projects.get(s.projectId)).toEqual(original);
    s.data.projects.get(s.projectId)!.revision++;
    const repeated = await s.jobs.stageNarration(
      s.owner,
      s.projectId,
      2,
      "voice-request-2",
      s.bytes,
      "audio/wav",
    );
    expect(repeated._id).toBe(job._id);
    expect(s.counts().transcriptions).toBe(1);
    expect((await s.jobs.allowance(s.owner)).used).toBe(0);
  });
  it("expires files/references, cleans crash-orphans, and retains successful usage counts", async () => {
    const s = await setup();
    const job = await s.jobs.startExport(s.owner, s.projectId, s.prepare()._id);
    await s.jobs.process(job._id, s.executor);
    const orphan = await s.storage.put(Buffer.from("abandoned"));
    await utimes(
      join(s.folder, orphan),
      new Date("2026-11-13"),
      new Date("2026-11-13"),
    );
    await s.jobs.cleanup();
    await expect(s.storage.read(orphan)).rejects.toThrow();
    s.advance(8 * 86400000);
    await s.jobs.cleanup();
    expect(s.data.mediaItems.size).toBe(0);
    expect(s.data.exports.size).toBe(1);
    expect(s.data.projects.get(s.projectId)?.narrationMediaId).toBeNull();
    expect((await s.jobs.allowance(s.owner)).used).toBe(1);
    expect(await s.storage.files()).toHaveLength(0);
  });
  it("purges deleted-account video data including quota/job references", async () => {
    const s = await setup();
    const job = await s.jobs.startExport(s.owner, s.projectId, s.prepare()._id);
    await s.jobs.process(job._id, s.executor);
    await expect(s.jobs.purgeOwner(s.owner)).rejects.toMatchObject({
      code: "conflict",
    });
    s.data.inactive.add(s.owner);
    await s.jobs.cleanup();
    expect(s.data.projects.size).toBe(0);
    expect(s.data.mediaItems.size).toBe(0);
    expect(s.data.exports.size).toBe(0);
    expect((await s.ledger.snapshot()).jobs).toHaveLength(0);
    expect(await s.storage.files()).toHaveLength(0);
  });
});
