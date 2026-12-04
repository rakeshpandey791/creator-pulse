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
import { VideoController } from "../apps/api/src/video/video.controller.js";
import { VideoAccessGuard } from "../apps/api/src/video/video-access.guard.js";
import { LocalMediaStorage } from "../apps/api/src/video/media-storage.js";
import { InMemoryVideoStore } from "../apps/api/src/video/video-store.js";
import { sourceFixture, timeline, wav } from "./fixtures/vid02.js";

it("VID-02 authenticates actual HTTP project/upload/export/download routes and bounds multipart requests", async () => {
  const source = sourceFixture();
  const other = randomUUID();
  const directory = await mkdtemp(join(tmpdir(), "vid02-api-"));
  const videos = new VideoService(
    new InMemoryVideoStore(),
    source.generations,
    new LocalMediaStorage(directory),
  );
  const identity = {
    authenticate: async (token: string) => {
      if (!["owner", "other"].includes(token))
        throw new UnauthorizedException();
      return { id: token === "owner" ? source.owner : other };
    },
  };
  class TestModule {}
  Module({
    controllers: [VideoController],
    providers: [
      VideoAccessGuard,
      { provide: VideoService, useValue: videos },
      { provide: IdentityService, useValue: identity },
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
          // Isolate route assertions from Undici's reuse of sockets closed after rejected uploads.
          connection: "close",
          authorization: `Bearer ${token}`,
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    expect((await call("/projects", "POST", {}, "invalid")).status).toBe(401);
    const approved = await call("/script-revisions", "POST", source.approval);
    expect(approved.status).toBe(201);
    const script = await approved.json();
    const created = await call("/projects", "POST", {
      schemaVersion: 1,
      scriptRevisionId: script._id,
    });
    expect(created.status).toBe(201);
    const project = await created.json();
    const prefix = `/projects/${project._id}`;
    expect((await call(prefix, "GET", undefined, "other")).status).toBe(404);
    expect(
      (
        await call(prefix, "PATCH", {
          schemaVersion: 1,
          expectedRevision: 1,
          ...timeline,
          narrationMediaId: null,
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await call(prefix, "PATCH", {
          schemaVersion: 1,
          expectedRevision: 1,
          ...timeline,
          narrationMediaId: null,
        })
      ).status,
    ).toBe(409);
    async function upload(bytes: Buffer, type = "audio/wav", token = "owner") {
      const data = new FormData();
      data.append(
        "file",
        new Blob([new Uint8Array(bytes)], { type }),
        "../../evil.wav",
      );
      return fetch(`${base}${prefix}/narration`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, connection: "close" },
        body: data,
      });
    }
    // Guards reject before reading file bytes; small bodies avoid a client-side EPIPE
    // when the server closes an unauthenticated upload before a large body finishes.
    expect((await upload(Buffer.alloc(0), "audio/wav", "invalid")).status).toBe(
      401,
    );
    expect((await upload(Buffer.alloc(0), "audio/wav", "other")).status).toBe(
      404,
    );
    expect((await upload(Buffer.from("fake"))).status).toBe(400);
    expect((await upload(wav(), "video/mp4")).status).toBe(400);
    expect((await upload(Buffer.alloc(10 * 1024 * 1024 + 1))).status).toBe(413);
    const uploaded = await upload(wav());
    expect(uploaded.status).toBe(201);
    const media = await uploaded.json();
    expect(media.storageKey).toBeUndefined();
    const downloadPath = `${prefix}/media/${media._id}/download`;
    const accessPath = `${prefix}/media/${media._id}/access`;
    const access = await call(accessPath);
    expect(access.status).toBe(200);
    expect(access.headers.get("cache-control")).toBe("private, no-store");
    expect(await access.json()).toEqual({ kind: "local" });
    expect((await call(accessPath, "GET", undefined, "other")).status).toBe(
      404,
    );
    expect((await call(downloadPath, "GET", undefined, "other")).status).toBe(
      404,
    );
    const downloaded = await call(downloadPath);
    expect(downloaded.status).toBe(200);
    expect(downloaded.headers.get("cache-control")).toBe("private, no-store");
    expect(downloaded.headers.get("content-disposition")).not.toContain("evil");
    expect(Buffer.from(await downloaded.arrayBuffer())).toEqual(wav());
    expect(
      (
        await call(prefix, "PATCH", {
          schemaVersion: 1,
          expectedRevision: 2,
          ...timeline,
          narrationMediaId: media._id,
        })
      ).status,
    ).toBe(200);
    const prepared = await call(`${prefix}/exports`, "POST", {
      schemaVersion: 1,
      expectedRevision: 3,
      idempotencyKey: "api-export-1",
    });
    expect(prepared.status).toBe(201);
    const output = await prepared.json();
    expect(output.status).toBe("prepared");
    expect(output.manifest.narration.storageKey).toBeUndefined();
    expect((await call(`${prefix}/exports/${output._id}`)).status).toBe(200);
    expect(
      (await call(`${prefix}/exports/${output._id}`, "GET", undefined, "other"))
        .status,
    ).toBe(404);
    expect(
      (await call(`${prefix}/exports/${output._id}/download`)).status,
    ).toBe(409);
  } finally {
    await app.close();
    await rm(directory, { recursive: true, force: true });
  }
}, 20000);
