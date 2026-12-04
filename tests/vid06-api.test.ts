import "reflect-metadata";
import { randomUUID, createHash } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Module, UnauthorizedException } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { expect, it } from "vitest";
import {
  VideoJobs,
  MemoryVideoLedger,
  MemoryVideoJobData,
  LocalVideoStorage,
} from "@creator-pulse/video";
import { IdentityService } from "../apps/api/src/identity/identity.service.js";
import { VideoController } from "../apps/api/src/video/video.controller.js";
import {
  VideoJobsController,
  VIDEO_JOBS,
} from "../apps/api/src/video/video-jobs.controller.js";
import { VideoAccessGuard } from "../apps/api/src/video/video-access.guard.js";
import { VideoJobsEnabledGuard } from "../apps/api/src/video/video-jobs-enabled.guard.js";
import { VideoService } from "../apps/api/src/video/video.service.js";
import { InMemoryVideoStore } from "../apps/api/src/video/video-store.js";
import { LocalMediaStorage } from "../apps/api/src/video/media-storage.js";
import { sourceFixture, timeline, wav } from "./fixtures/vid02.js";

it("VID-06 actual HTTP list/resume/preview/export/download remains owner-scoped and redacted", async () => {
  const source = sourceFixture(),
    folder = await mkdtemp(join(tmpdir(), "vid06-api-")),
    other = randomUUID();
  const store = new InMemoryVideoStore(),
    videos = new VideoService(
      store,
      source.generations,
      new LocalMediaStorage(folder),
    );
  const jobs = new VideoJobs(
    new MemoryVideoLedger(),
    new MemoryVideoJobData(
      store.projects,
      store.exports,
      store.mediaItems,
      store.scripts,
    ),
    new LocalVideoStorage(folder),
    { add: async () => undefined },
  );
  class TestModule {}
  Module({
    controllers: [VideoController, VideoJobsController],
    providers: [
      VideoAccessGuard,
      VideoJobsEnabledGuard,
      { provide: VideoService, useValue: videos },
      { provide: VIDEO_JOBS, useValue: jobs },
      {
        provide: IdentityService,
        useValue: {
          authenticate: async (token: string) => {
            if (!["owner", "other"].includes(token))
              throw new UnauthorizedException();
            return { id: token === "owner" ? source.owner : other };
          },
        },
      },
    ],
  })(TestModule);
  const app = await NestFactory.create(TestModule, { logger: false });
  app.setGlobalPrefix("v1");
  try {
    await app.listen(0, "127.0.0.1");
    const base = `${await app.getUrl()}/v1/video`;
    const call = (
      path: string,
      method = "GET",
      body?: unknown,
      token = "owner",
    ) =>
      fetch(`${base}${path}`, {
        method,
        headers: {
          connection: "close",
          Authorization: `Bearer ${token}`,
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    expect((await call("/projects", "GET", undefined, "invalid")).status).toBe(
      401,
    );
    const script = await (
      await call("/script-revisions", "POST", source.approval)
    ).json();
    const key = randomUUID(),
      input = {
        schemaVersion: 1,
        scriptRevisionId: script._id,
        idempotencyKey: key,
      };
    const project = await (await call("/projects", "POST", input)).json();
    expect(project.scenes.length).toBeGreaterThan(0);
    expect((await (await call("/projects", "POST", input)).json())._id).toBe(
      project._id,
    );
    const prefix = `/projects/${project._id}`;
    expect(
      (await call(`${prefix}/workspace`, "GET", undefined, "other")).status,
    ).toBe(404);
    expect(
      (await (await call("/projects", "GET", undefined, "other")).json()).items,
    ).toHaveLength(0);
    expect((await call("/projects?cursor=invalid")).status).toBe(400);
    const form = new FormData();
    form.append(
      "file",
      new Blob([new Uint8Array(wav())], { type: "audio/wav" }),
      "voice.wav",
    );
    const upload = await fetch(`${base}${prefix}/narration`, {
      method: "POST",
      headers: { Authorization: "Bearer owner", connection: "close" },
      body: form,
    });
    expect(upload.status).toBe(201);
    const media = await upload.json();
    expect(
      (
        await call(prefix, "PATCH", {
          schemaVersion: 1,
          expectedRevision: 1,
          ...timeline,
          narrationMediaId: media._id,
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await call(
          `${prefix}/preview?revision=2&time=0`,
          "GET",
          undefined,
          "other",
        )
      ).status,
    ).toBe(404);
    expect((await call(`${prefix}/preview?revision=1&time=0`)).status).toBe(
      409,
    );
    expect((await call(`${prefix}/preview?revision=2&time=999`)).status).toBe(
      400,
    );
    const preview = await call(`${prefix}/preview?revision=2&time=1`);
    expect(preview.status).toBe(200);
    expect(preview.headers.get("content-type")).toContain("image/png");
    expect(
      Buffer.from(await preview.arrayBuffer())
        .subarray(1, 4)
        .toString(),
    ).toBe("PNG");
    const prepared = await (
      await call(`${prefix}/exports`, "POST", {
        schemaVersion: 1,
        expectedRevision: 2,
        idempotencyKey: "vid06-export-01",
      })
    ).json();
    const started = await (
      await call(`${prefix}/exports/${prepared._id}/start`, "POST")
    ).json();
    expect(started.status).toBe("queued");
    const result = Buffer.from("http-export-fixture");
    await jobs.process(started._id, {
      render: async () => ({
        bytes: result,
        sha256: createHash("sha256").update(result).digest("hex"),
        durationSeconds: 30,
        width: 720,
        height: 1280,
        fps: 30,
        frameCount: 900,
        templateVersion: "saffron-v1",
      }),
      narrate: async () => {
        throw new Error("Not used");
      },
    });
    const workspace = await (await call(`${prefix}/workspace`)).json();
    expect(workspace.exports[0].status).toBe("succeeded");
    expect(workspace.exportMedia[0].storageKey).toBeUndefined();
    expect(workspace.jobs[0].request).toBeUndefined();
    expect(workspace.jobs[0].leaseToken).toBeUndefined();
    expect(workspace.jobs[0].output.storageKey).toBeUndefined();
    const list = await (await call("/projects")).json();
    expect(list.items[0].project._id).toBe(project._id);
    expect(list.items[0].exportMedia[0].mimeType).toBe("video/mp4");
    for (let read = 0; read < 2; read++) {
      const downloaded = await call(
        `${prefix}/exports/${prepared._id}/download`,
      );
      expect(downloaded.status).toBe(200);
      expect(downloaded.headers.get("cache-control")).toBe("private, no-store");
      expect(Buffer.from(await downloaded.arrayBuffer())).toEqual(result);
    }
    expect((await jobs.allowance(source.owner)).used).toBe(1);
    // Listing is bounded and cursor-based, and pagination never crosses owners.
    for (let index = 0; index < 22; index++) {
      const id = randomUUID();
      store.projects.set(id, { ...project, _id: id });
    }
    const page = await videos.list(source.owner);
    expect(page.items).toHaveLength(20);
    expect(page.nextCursor).toBeTruthy();
    const next = await videos.list(source.owner, page.nextCursor!);
    expect(next.items.length).toBeGreaterThan(0);
    expect(
      next.items.every(
        (item) =>
          !page.items.some((first) => first.project._id === item.project._id),
      ),
    ).toBe(true);
  } finally {
    await app.close();
    await rm(folder, { recursive: true, force: true });
  }
}, 20000);
