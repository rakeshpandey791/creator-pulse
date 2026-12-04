import "reflect-metadata";
import { Module, UnauthorizedException } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { SynthesisController } from "../apps/api/src/video/synthesis.controller.js";
import { SynthesisService } from "../apps/api/src/video/synthesis.service.js";
import { MemorySynthesisLedger } from "../apps/api/src/video/synthesis-store.js";
import { IdentityService } from "../apps/api/src/identity/identity.service.js";
import { VideoService } from "../apps/api/src/video/video.service.js";
import { VideoAccessGuard } from "../apps/api/src/video/video-access.guard.js";
import { VIDEO_JOBS } from "../apps/api/src/video/video-jobs.token.js";
import { InMemoryVideoStore } from "../apps/api/src/video/video-store.js";
import { renderFixture } from "./fixtures/vid03.js";
it("authenticates AI voice routes, rejects nonowners and disabled processing, redacts media and deduplicates generation over HTTP", async () => {
  const { manifest, bytes } = renderFixture();
  const p = manifest.project;
  p.script.language = "hi";
  const store = new InMemoryVideoStore();
  store.projects.set(p._id, p);
  const storage = {
    put: async () => randomUUID() + ".bin",
    read: async () => bytes,
    remove: async () => {},
  };
  const videos = new VideoService(store, {} as never, storage);
  const provider = {
    synthesize: vi.fn(async () => ({
      bytes: Buffer.from("ID3audio"),
      alignment: null,
    })),
  };
  const service = new SynthesisService(
    videos,
    store,
    storage,
    new MemorySynthesisLedger(),
    provider,
    {
      enabled: true,
      apiKey: "fixture",
      license: "commercial",
      voices: [
        {
          id: "voice1",
          name: "Test voice",
          languages: ["hi"],
          previewUrl: "https://example.com/sample.mp3",
        },
      ],
      modelId: "eleven_multilingual_v2",
      accountCap: 5000,
      creatorCap: 2500,
      testOwners: [],
    },
    {
      process: async () => ({
        wav: bytes,
        sha256: manifest.narration.sha256,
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
          transcript: "",
          warnings: [],
        },
        processorVersion: "narration-v1",
      }),
    },
  );
  let enabled = true;
  class TestModule {}
  Module({
    controllers: [SynthesisController],
    providers: [
      VideoAccessGuard,
      { provide: VideoService, useValue: videos },
      { provide: SynthesisService, useValue: service },
      { provide: VIDEO_JOBS, useValue: { canCreate: () => enabled } },
      {
        provide: IdentityService,
        useValue: {
          authenticate: async (token: string) => {
            if (token === "owner") return { id: p.creatorId };
            if (token === "other") return { id: randomUUID() };
            throw new UnauthorizedException();
          },
        },
      },
    ],
  })(TestModule);
  const app = await NestFactory.create(TestModule, { logger: false });
  app.setGlobalPrefix("v1");
  try {
    await app.listen(0, "127.0.0.1");
    const url = `${await app.getUrl()}/v1/video/projects/${p._id}/ai-voice`;
    const call = (token = "owner", body?: unknown) =>
      fetch(url, {
        method: body ? "POST" : "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    expect((await call("invalid")).status).toBe(401);
    expect((await call("other")).status).toBe(404);
    expect(await (await call()).json()).toMatchObject({ enabled: true });
    const body = {
      schemaVersion: 1,
      expectedRevision: 1,
      idempotencyKey: randomUUID(),
      voiceId: "voice1",
      speed: 1,
      consent: true,
    };
    const first = await call("owner", body);
    expect(first.status).toBe(201);
    const result = await first.json();
    expect(result).toMatchObject({ status: "ready" });
    expect(result.media.storageKey).toBeUndefined();
    expect(JSON.stringify(result)).not.toContain('"apiKey"');
    expect((await (await call("owner", body)).json()).id).toBe(result.id);
    expect(provider.synthesize).toHaveBeenCalledTimes(1);
    enabled = false;
    expect(
      (await call("owner", { ...body, idempotencyKey: randomUUID() })).status,
    ).toBe(503);
    expect(provider.synthesize).toHaveBeenCalledTimes(1);
  } finally {
    await app.close();
  }
});
