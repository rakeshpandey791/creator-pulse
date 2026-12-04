import { expect, it } from "vitest";
import { MongoClient } from "mongodb";
import { createHash, randomUUID } from "node:crypto";
import { mkdtemp, rm, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { spawn } from "node:child_process";
import type { VideoExport } from "@creator-pulse/contracts";
import { VideoJobs } from "../packages/video/src/jobs.js";
import { MongoVideoLedger } from "../packages/video/src/job-ledger.js";
import { MongoVideoJobData } from "../packages/video/src/job-data.js";
import { LocalVideoStorage } from "../packages/video/src/job-storage.js";
import {
  BullVideoQueue,
  startVideoWorker,
} from "../packages/video/src/job-queue.js";
import { createVideoRenderer } from "../apps/worker/src/video/renderer.js";
import { renderFixture } from "./fixtures/vid03.js";

it.skipIf(!process.env.VID05_MONGO_URI || !process.env.VID05_REDIS_URL)(
  "VID-05 durable Mongo/BullMQ restart, redelivery, real offline export and accounting",
  async () => {
    const client = await MongoClient.connect(process.env.VID05_MONGO_URI!);
    const db = client.db();
    const folder = await mkdtemp(join(tmpdir(), "vid05-durable-"));
    const fixture = renderFixture();
    const project = fixture.manifest.project;
    const owner = project.creatorId;
    const storage = new LocalVideoStorage(folder);
    const queue = new BullVideoQueue(process.env.VID05_REDIS_URL!);
    let runtime: Awaited<ReturnType<typeof startVideoWorker>> | undefined;
    try {
      // Only this isolated test user bypasses unrelated identity validators.
      await db
        .collection("users")
        .insertOne(
          { _id: owner as never, status: "active", deletedAt: null },
          { bypassDocumentValidation: true },
        );
      await db.collection("video_projects").insertOne(project as never);
      await db
        .collection("video_media")
        .insertOne(fixture.manifest.narration as never);
      await storage.put(fixture.bytes, fixture.manifest.narration.storageKey);
      const prepared: VideoExport = {
        _id: randomUUID(),
        schemaVersion: 1,
        creatorId: owner,
        projectId: project._id,
        projectRevision: project.revision,
        idempotencyKey: "durable-export-01",
        manifest: fixture.manifest,
        manifestHash: createHash("sha256")
          .update(JSON.stringify(fixture.manifest))
          .digest("hex"),
        status: "prepared",
        outputMediaId: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      await db.collection("video_exports").insertOne(prepared as never);
      const jobs = new VideoJobs(
        new MongoVideoLedger(db),
        new MongoVideoJobData(db),
        storage,
        {
          add: async () => {
            throw new Error("Simulated queue outage");
          },
        },
      );
      const requests = await Promise.all(
        Array.from({ length: 8 }, () =>
          jobs.startExport(owner, project._id, prepared._id),
        ),
      );
      expect(new Set(requests.map((job) => job._id)).size).toBe(1);
      const id = requests[0]!._id;
      expect((await jobs.allowance(owner)).reserved).toBe(1);
      const signal = await new Promise<NodeJS.Signals | null>(
        (resolve, reject) => {
          const child = spawn(
            process.execPath,
            ["--import", "tsx", "tests/fixtures/vid05-crash.ts"],
            {
              env: {
                ...process.env,
                VID05_CRASH_ROOT: folder,
                VID05_CRASH_JOB: id,
              },
              stdio: "inherit",
            },
          );
          child.once("error", reject);
          child.once("exit", (_code, signal) => resolve(signal));
        },
      );
      expect(signal).toBe("SIGKILL");
      await new Promise((resolve) => setTimeout(resolve, 700));
      // Recreate all durable clients, as after an API/worker restart; no in-memory ledger is reused.
      const reopened = new VideoJobs(
        new MongoVideoLedger(db),
        new MongoVideoJobData(db),
        new LocalVideoStorage(folder),
        queue,
      );
      let renders = 0;
      const started = Date.now();
      const renderer = createVideoRenderer({
        VIDEO_H264_ENCODER:
          process.env.VIDEO_H264_ENCODER ?? "h264_videotoolbox",
        VIDEO_FFMPEG_PATH: resolve(
          process.env.VIDEO_FFMPEG_PATH ??
            ".ci-artifacts/vid03/ffmpeg-8.0.1/ffmpeg",
        ),
        VIDEO_FFPROBE_PATH: resolve(
          process.env.VIDEO_FFPROBE_PATH ??
            ".ci-artifacts/vid03/ffmpeg-8.0.1/ffprobe",
        ),
        VIDEO_RENDER_WORK_ROOT: join(folder, ".work"),
      });
      runtime = await startVideoWorker(process.env.VID05_REDIS_URL!, reopened, {
        render: async (manifest, bytes) => {
          renders++;
          return renderer.render(manifest, bytes);
        },
        narrate: async () => {
          throw new Error(
            "No AI provider or transcription service used by this render",
          );
        },
      });
      let status = await reopened.get(owner, project._id, id);
      for (
        let poll = 0;
        poll < 600 && !["succeeded", "failed"].includes(status.status);
        poll++
      ) {
        await new Promise((resolve) => setTimeout(resolve, 200));
        status = await reopened.get(owner, project._id, id);
      }
      expect(status.status).toBe("succeeded");
      expect(status.output?.mimeType).toBe("video/mp4");
      const media = await db
        .collection("video_media")
        .findOne({ _id: status.output!._id as never });
      const first = await storage.read(String(media!.storageKey));
      const second = await storage.read(String(media!.storageKey));
      expect(first).toEqual(second);
      expect(first.length).toBeGreaterThan(10000);
      // BullMQ redelivery and concurrent client replays must not run another render.
      await queue.add(id);
      await reopened.process(id, {
        render: async () => {
          throw new Error("Duplicate render");
        },
        narrate: async () => {
          throw new Error("Unexpected transcription");
        },
      });
      expect(
        (await reopened.startExport(owner, project._id, prepared._id))._id,
      ).toBe(id);
      expect(renders).toBe(1);
      expect(await reopened.allowance(owner)).toMatchObject({
        used: 1,
        reserved: 0,
        available: 2,
      });
      await expect(reopened.get(randomUUID(), project._id, id)).rejects.toThrow(
        "not found",
      );
      await mkdir(".ci-artifacts/vid05", { recursive: true });
      await writeFile(".ci-artifacts/vid05/durable.mp4", first);
      await writeFile(
        ".ci-artifacts/vid05/durable.json",
        JSON.stringify(
          {
            recordedAt: new Date().toISOString(),
            backend: "MongoDB + Redis/BullMQ",
            success: true,
            concurrentReplays: 8,
            killedWorkerRecovered: true,
            renderCalls: renders,
            used: 1,
            reserved: 0,
            bytes: first.length,
            durationSeconds: media!.durationSeconds,
            elapsedMs: Date.now() - started,
            paidProviderCalls: 0,
          },
          null,
          2,
        ),
      );
    } finally {
      await runtime?.close();
      await queue.close();
      await db
        .collection("video_job_control")
        .deleteOne({ _id: "pilot" as never });
      await db.collection("users").deleteOne({ _id: owner as never });
      await new MongoVideoJobData(db).purgeOwner(owner);
      await client.close();
      await rm(folder, { recursive: true, force: true });
    }
  },
  180000,
);
