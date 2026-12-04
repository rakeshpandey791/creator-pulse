import "reflect-metadata";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Module, UnauthorizedException } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { expect, it } from "vitest";
import { IdentityService } from "../apps/api/src/identity/identity.service.js";
import { VideoService } from "../apps/api/src/video/video.service.js";
import { VideoAccessGuard } from "../apps/api/src/video/video-access.guard.js";
import { VideoJobsEnabledGuard } from "../apps/api/src/video/video-jobs-enabled.guard.js";
import {
  VideoJobsController,
  VIDEO_JOBS,
} from "../apps/api/src/video/video-jobs.controller.js";
import {
  VideoJobs,
  MemoryVideoLedger,
  MemoryVideoJobData,
  LocalVideoStorage,
} from "@creator-pulse/video";
import { renderFixture } from "./fixtures/vid03.js";

it.each([true, false, "restricted"] as const)(
  "VID-05 authenticated HTTP routes, enabled=%s",
  async (enabled) => {
    const fixture = renderFixture();
    const project = fixture.manifest.project;
    const data = new MemoryVideoJobData();
    data.projects.set(project._id, project);
    const folder = await mkdtemp(join(tmpdir(), "vid05-api-"));
    const jobs = new VideoJobs(
      new MemoryVideoLedger(),
      data,
      new LocalVideoStorage(folder),
      { add: async () => undefined },
      enabled === "restricted" ? { allowedCreatorIds: [randomUUID()] } : {},
    );
    const identity = {
      authenticate: async (token: string) => {
        if (!["owner", "other"].includes(token))
          throw new UnauthorizedException();
        return { id: token === "owner" ? project.creatorId : randomUUID() };
      },
    };
    const videos = {
      project: async (owner: string, id: string) => {
        const value = await data.project(owner, id);
        if (!value) {
          const { NotFoundException } = await import("@nestjs/common");
          throw new NotFoundException();
        }
        return value;
      },
    };
    class TestModule {}
    Module({
      controllers: [VideoJobsController],
      providers: [
        VideoAccessGuard,
        VideoJobsEnabledGuard,
        { provide: IdentityService, useValue: identity },
        { provide: VideoService, useValue: videos },
        { provide: VIDEO_JOBS, useValue: enabled ? jobs : null },
      ],
    })(TestModule);
    const app = await NestFactory.create(TestModule, { logger: false });
    try {
      await app.listen(0, "127.0.0.1");
      const base = `${await app.getUrl()}/video`;
      const call = (
        path: string,
        method = "GET",
        token = "owner",
        body?: FormData,
      ) =>
        fetch(`${base}${path}`, {
          method,
          headers: {
            authorization: `Bearer ${token}`,
            connection: "close",
            "idempotency-key": "narration-http-01",
          },
          ...(body ? { body } : {}),
        });
      expect((await call("/allowance", "GET", "invalid")).status).toBe(401);
      expect((await call("/allowance")).status).toBe(
        enabled === "restricted" ? 403 : enabled ? 200 : 503,
      );
      const prefix = `/projects/${project._id}`;
      if (enabled === "restricted") {
        expect(
          (await call(`${prefix}/narration-jobs?revision=1`, "POST")).status,
        ).toBe(403);
        expect(
          (await call(`${prefix}/narration-jobs?revision=1`, "POST", "invalid"))
            .status,
        ).toBe(401);
        expect(
          (await call(`${prefix}/narration-jobs?revision=1`, "POST", "other"))
            .status,
        ).toBe(404);
        return;
      }
      expect(
        (await call(`${prefix}/narration-jobs`, "POST", "other")).status,
      ).toBe(404);
      expect(
        (await call(`${prefix}/narration-jobs`, "POST", "invalid")).status,
      ).toBe(401);
      expect(
        (await call(`${prefix}/narration-jobs?revision=1`, "POST")).status,
      ).toBe(enabled ? 400 : 503);
      if (!enabled) return;
      expect(
        (await call(`${prefix}/exports/invalid/start`, "POST")).status,
      ).toBe(400);
      const oversized = new FormData();
      oversized.append(
        "file",
        new Blob([new Uint8Array(10 * 1024 * 1024 + 1)], { type: "audio/wav" }),
        "large.wav",
      );
      expect(
        (
          await call(
            `${prefix}/narration-jobs?revision=1`,
            "POST",
            "owner",
            oversized,
          )
        ).status,
      ).toBe(413);
      const form = new FormData();
      form.append(
        "file",
        new Blob([new Uint8Array(fixture.bytes)], { type: "audio/wav" }),
        "voice.wav",
      );
      const response = await call(
        `${prefix}/narration-jobs?revision=1`,
        "POST",
        "owner",
        form,
      );
      expect(response.status).toBe(201);
      const job = await response.json();
      expect(job.status).toBe("queued");
      expect(job.request).toBeUndefined();
      expect(job.leaseToken).toBeUndefined();
      const path = `${prefix}/jobs/${job._id}`;
      expect((await call(path, "GET", "other")).status).toBe(404);
      expect((await call(`${path}/cancel`, "POST", "other")).status).toBe(404);
      expect((await (await call(path)).json())._id).toBe(job._id);
      expect((await (await call(`${path}/cancel`, "POST")).json()).status).toBe(
        "cancelled",
      );
      expect((await (await call("/allowance")).json()).reserved).toBe(0);
    } finally {
      await app.close();
      await rm(folder, { recursive: true, force: true });
    }
  },
  20000,
);
