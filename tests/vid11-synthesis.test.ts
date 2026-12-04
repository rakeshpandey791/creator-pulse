import { expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import {
  captionsFromCharacterAlignment,
  type NarrationProcessor,
} from "@creator-pulse/video";
import {
  ElevenLabsSynthesizer,
  synthesisConfig,
  SynthesisProviderError,
  type SynthesisConfig,
} from "../apps/api/src/video/elevenlabs.js";
import { MemorySynthesisLedger } from "../apps/api/src/video/synthesis-store.js";
import { SynthesisService } from "../apps/api/src/video/synthesis.service.js";
import { VideoService } from "../apps/api/src/video/video.service.js";
import { InMemoryVideoStore } from "../apps/api/src/video/video-store.js";
import { renderFixture } from "./fixtures/vid03.js";
import type { MediaStorage } from "../apps/api/src/video/media-storage.js";
const text =
  "नमस्ते। पहले एक काम लिखें। फिर फोन दूर रखें। इससे ध्यान बना रहेगा।";
const alignment = (s = text) => ({
  characters: Array.from(s),
  character_start_times_seconds: Array.from(s).map(
    (_, i) => (i * 30) / Array.from(s).length,
  ),
  character_end_times_seconds: Array.from(s).map(
    (_, i) => ((i + 1) * 30) / Array.from(s).length,
  ),
});
function fixture() {
  const { manifest, bytes } = renderFixture();
  const p = structuredClone(manifest.project);
  p.script.content = text;
  p.script.language = "hi";
  p.narrationMediaId = null;
  const store = new InMemoryVideoStore();
  store.projects.set(p._id, p);
  const media = new Map<string, Buffer>();
  const storage: MediaStorage = {
    put: vi.fn(async (b) => {
      const k = randomUUID() + ".bin";
      media.set(k, b);
      return k;
    }),
    read: vi.fn(async (k) => media.get(k)!),
    remove: vi.fn(async (k) => {
      media.delete(k);
    }),
  };
  const config: SynthesisConfig = {
    enabled: true,
    apiKey: "fixture-secret",
    license: "commercial",
    voices: [
      {
        id: "voice1",
        name: "Hindi test",
        languages: ["hi", "hinglish"],
        previewUrl: "https://example.com/voice.mp3",
      },
    ],
    modelId: "eleven_multilingual_v2",
    accountCap: 10000,
    creatorCap: 2500,
    testOwners: [],
  };
  const provider = {
    synthesize: vi.fn(async () => ({
      bytes: Buffer.from("ID3fixtureaudio"),
      alignment: alignment(),
    })),
  };
  const processor: NarrationProcessor = {
    process: vi.fn(async () => ({
      wav: bytes,
      sha256: manifest.narration.sha256,
      analysis: {
        durationSeconds: 30,
        sampleRate: 16000,
        channels: 1,
        rms: 0.1,
        peak: 0.5,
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
        fallbackReason: "transcriber_unavailable",
      },
      processorVersion: "narration-v1",
    })),
  };
  const ledger = new MemorySynthesisLedger();
  const service = new SynthesisService(
    new VideoService(store, {} as never, storage),
    store,
    storage,
    ledger,
    provider,
    config,
    processor,
  );
  const input = {
    schemaVersion: 1,
    expectedRevision: p.revision,
    idempotencyKey: randomUUID(),
    voiceId: "voice1",
    speed: 1,
    consent: true,
  };
  return {
    p,
    store,
    storage,
    config,
    provider,
    processor,
    ledger,
    service,
    input,
  };
}
it("offers the configured English voice for an English script to an allowed tester", async () => {
  const f = fixture();
  f.p.script.language = "en";
  f.config.license = "noncommercial_test";
  f.config.testOwners = [f.p.creatorId];
  f.config.voices.push({
    id: "english",
    name: "English test",
    languages: ["en"],
    previewUrl: "https://example.com/english.mp3",
  });
  const options = await f.service.options(f.p.creatorId, f.p._id);
  expect(options.enabled).toBe(true);
  expect(options.voices.map(({ id }) => id)).toEqual(["english"]);
  expect(f.provider.synthesize).not.toHaveBeenCalled();
});
it("validates exact Hindi character alignment, readable phrases, invalid/mismatched/overlapping timing", () => {
  const draft = captionsFromCharacterAlignment(alignment(), text, "hi", 30);
  expect(draft.mode).toBe("automatic");
  expect(draft.captions.length).toBeGreaterThan(2);
  expect(
    draft.captions
      .map((c) => c.text)
      .join("")
      .replace(/\s/g, ""),
  ).toBe(text.replace(/\s/g, ""));
  expect(() =>
    captionsFromCharacterAlignment(alignment(), "Different text", "hi", 30),
  ).toThrow();
  const a = alignment();
  a.character_start_times_seconds[2] = -1;
  expect(() => captionsFromCharacterAlignment(a, text, "hi", 30)).toThrow();
  expect(() =>
    captionsFromCharacterAlignment(alignment(), text, "hi", 10),
  ).toThrow();
});
it("requires explicit configuration, budgets, samples and license, without inventing regional support", () => {
  const f = fixture();
  expect(synthesisConfig({})).toMatchObject({ enabled: false, accountCap: 0 });
  expect(
    synthesisConfig({
      ELEVENLABS_ENABLED: "true",
      ELEVENLABS_API_KEY: "fixture",
      ELEVENLABS_LICENSE: "commercial",
      ELEVENLABS_ACCOUNT_CHARACTER_CAP: "10000",
      ELEVENLABS_CREATOR_CHARACTER_CAP: "2500",
      ELEVENLABS_VOICES_JSON: JSON.stringify(f.config.voices),
    }).enabled,
  ).toBe(true);
});
it("saves a reviewable take with provenance; identical and concurrent requests call the provider once, preserving existing projects", async () => {
  const f = fixture(),
    before = structuredClone(f.p);
  const [a, b] = await Promise.all([
    f.service.generate(f.p.creatorId, f.p._id, f.input),
    f.service.generate(f.p.creatorId, f.p._id, f.input),
  ]);
  expect(f.provider.synthesize).toHaveBeenCalledTimes(1);
  expect([a.status, b.status]).toContain("ready");
  const result = await f.service.generate(f.p.creatorId, f.p._id, {
    ...f.input,
    idempotencyKey: randomUUID(),
  });
  expect(result.status).toBe("ready");
  expect(result.media?.synthesis).toMatchObject({
    source: "elevenlabs",
    timing: "provider_characters",
    scriptRevisionId: f.p.scriptRevisionId,
  });
  expect(result.media).not.toHaveProperty("storageKey");
  expect(f.store.projects.get(f.p._id)).toEqual(before);
  expect(f.provider.synthesize).toHaveBeenCalledTimes(1);
  expect(f.ledger.state.total).toBe(Array.from(text).length);
});
it("blocks unauthorized, stale, unsupported-language and exhausted requests before spending characters", async () => {
  const f = fixture();
  await expect(
    f.service.generate(randomUUID(), f.p._id, f.input),
  ).rejects.toThrow();
  await expect(
    f.service.generate(f.p.creatorId, f.p._id, {
      ...f.input,
      expectedRevision: 99,
    }),
  ).rejects.toThrow();
  await expect(
    f.service.generate(f.p.creatorId, f.p._id, { ...f.input, consent: false }),
  ).rejects.toThrow();
  f.p.script.language = "bho";
  await expect(
    f.service.generate(f.p.creatorId, f.p._id, f.input),
  ).rejects.toThrow();
  f.p.script.language = "hi";
  f.config.accountCap = 1;
  await expect(
    f.service.generate(f.p.creatorId, f.p._id, f.input),
  ).rejects.toThrow(/allowance/);
  expect(f.provider.synthesize).not.toHaveBeenCalled();
  expect(f.ledger.state.total).toBe(0);
});
it("requires the non-commercial test owner allowlist and retains reservations after uncertain timeouts", async () => {
  const f = fixture();
  f.config.license = "noncommercial_test";
  await expect(
    f.service.generate(f.p.creatorId, f.p._id, f.input),
  ).rejects.toThrow();
  f.config.testOwners = [f.p.creatorId];
  f.provider.synthesize.mockRejectedValue(
    new SynthesisProviderError(true, "Response unconfirmed"),
  );
  const a = await f.service.generate(f.p.creatorId, f.p._id, f.input);
  expect(a.status).toBe("unknown");
  await f.service.generate(f.p.creatorId, f.p._id, f.input);
  expect(f.provider.synthesize).toHaveBeenCalledTimes(1);
  expect(f.ledger.state.total).toBe(Array.from(text).length);
});
it("releases definitive rejection reservations, and only an explicit new take resends", async () => {
  const f = fixture();
  f.provider.synthesize.mockRejectedValueOnce(
    new SynthesisProviderError(false, "Provider limit"),
  );
  expect(
    (await f.service.generate(f.p.creatorId, f.p._id, f.input)).status,
  ).toBe("failed");
  expect(f.ledger.state.total).toBe(0);
  await f.service.generate(f.p.creatorId, f.p._id, f.input);
  expect(f.provider.synthesize).toHaveBeenCalledTimes(1);
  await f.service.generate(f.p.creatorId, f.p._id, {
    ...f.input,
    idempotencyKey: randomUUID(),
    regenerate: true,
  });
  expect(f.provider.synthesize).toHaveBeenCalledTimes(2);
  expect(f.ledger.state.total).toBe(Array.from(text).length);
});
it("uses honest manual captions when provider alignment is invalid; duration failures keep existing recordings and consumed budget", async () => {
  const f = fixture();
  f.provider.synthesize.mockResolvedValue({
    bytes: Buffer.from("ID3audio"),
    alignment: {} as never,
  });
  const a = await f.service.generate(f.p.creatorId, f.p._id, f.input);
  expect(a.draft?.mode).toBe("manual");
  expect(a.media?.synthesis?.timing).toBe("manual");
  f.processor.process = vi.fn(async () => {
    throw Error("Your recording is 70 seconds; your script is 30 seconds.");
  });
  const b = await f.service.generate(f.p.creatorId, f.p._id, {
    ...f.input,
    idempotencyKey: randomUUID(),
    regenerate: true,
  });
  expect(b).toMatchObject({ status: "failed" });
  expect(b.message).toContain("70 seconds");
  expect(b.message).toContain("may already have used narration characters");
  expect(f.store.projects.get(f.p._id)?.narrationMediaId).toBeNull();
  expect(f.ledger.state.total).toBe(2 * Array.from(text).length);
});
it("enforces shared cap atomically across different creators", async () => {
  const f = fixture(),
    p = { ...f.p, _id: randomUUID(), creatorId: randomUUID() };
  f.store.projects.set(p._id, p);
  f.config.accountCap = Array.from(text).length;
  const a = await Promise.allSettled([
    f.service.generate(f.p.creatorId, f.p._id, f.input),
    f.service.generate(p.creatorId, p._id, {
      ...f.input,
      idempotencyKey: randomUUID(),
    }),
  ]);
  expect(a.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  expect(f.provider.synthesize).toHaveBeenCalledTimes(1);
});
it("ElevenLabs adapter sends approved text/settings once, handles quota/timeout without leaking provider payloads", async () => {
  const f = fixture();
  const fetcher = vi.fn(
    async () =>
      new Response(
        JSON.stringify({
          audio_base64: Buffer.from("ID3audio").toString("base64"),
          alignment: alignment(),
        }),
        { status: 200 },
      ),
  );
  const adapter = new ElevenLabsSynthesizer(f.config, fetcher as typeof fetch);
  expect((await adapter.synthesize(text, "voice1", 1)).bytes.toString()).toBe(
    "ID3audio",
  );
  expect(JSON.parse(fetcher.mock.calls[0]![1]!.body as string)).toMatchObject({
    text,
    model_id: f.config.modelId,
    voice_settings: { speed: 1 },
  });
  const quota = vi.fn(
    async () => new Response("secret-payload", { status: 429 }),
  );
  await expect(
    new ElevenLabsSynthesizer(f.config, quota).synthesize(text, "voice1", 1),
  ).rejects.toMatchObject({ uncertain: false });
  expect(quota).toHaveBeenCalledTimes(1);
  const timeout = vi.fn(async () => {
    throw Error("secret-payload");
  });
  await expect(
    new ElevenLabsSynthesizer(f.config, timeout).synthesize(text, "voice1", 1),
  ).rejects.toMatchObject({ uncertain: true });
  expect(timeout).toHaveBeenCalledTimes(1);
});
it("reads and caches the provider-managed balance without synthesizing", async () => {
  const f = fixture();
  const fetcher = vi.fn(async () =>
    Response.json({
      character_count: 9915,
      character_limit: 10000,
      next_character_count_reset_unix: 1797361109,
    }),
  );
  const adapter = new ElevenLabsSynthesizer(f.config, fetcher);
  await expect(adapter.quota()).resolves.toMatchObject({
    remainingCredits: 85,
    resetsAt: new Date(1797361109 * 1000).toISOString(),
  });
  await adapter.quota();
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher.mock.calls[0]).toEqual([
    "https://api.elevenlabs.io/v1/user/subscription",
    expect.objectContaining({ headers: { "xi-api-key": f.config.apiKey } }),
  ]);
});

it.each(["code", "status"])(
  "treats a provider quota response in %s as a definitive rejection",
  async (field) => {
    const f = fixture();
    const fetcher = vi.fn(async () =>
      Response.json(
        {
          detail: {
            [field]: "quota_exceeded",
            message: "private provider details",
          },
        },
        { status: 401 },
      ),
    );
    const adapter = new ElevenLabsSynthesizer(f.config, fetcher);
    await expect(adapter.synthesize(text, "voice1", 1)).rejects.toMatchObject({
      uncertain: false,
      message: expect.stringContaining("ElevenLabs has insufficient credits"),
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
  },
);

it("accepts measured AI duration only for the explicitly attached approved script; creator recordings retain duration checks", async () => {
  const { SvgFfmpegVideoRenderer } = await import("@creator-pulse/video");
  const f = renderFixture(30);
  f.manifest.project.script.durationSeconds = 45;
  const renderer = new SvgFfmpegVideoRenderer({
    ffmpeg: "ffmpeg",
    ffprobe: "ffprobe",
    encoder: "libopenh264",
  });
  await expect(renderer.preview(f.manifest, 1)).rejects.toThrow(/duration/);
  f.manifest.narration.synthesis = {
    source: "elevenlabs",
    voiceId: "voice1",
    modelId: "eleven_multilingual_v2",
    speed: 1,
    scriptRevisionId: f.manifest.project.scriptRevisionId,
    sourceHash: f.manifest.project.script.sourceHash,
    synthesisHash: "0".repeat(64),
    timing: "provider_characters",
    license: "noncommercial_test",
  };
  expect((await renderer.preview(f.manifest, 1)).length).toBeGreaterThan(1000);
  f.manifest.narration.synthesis.scriptRevisionId = randomUUID();
  await expect(renderer.preview(f.manifest, 1)).rejects.toThrow(/duration/);
});
it("does not reuse non-commercial audio as newly licensed commercial narration", async () => {
  const f = fixture();
  f.config.license = "noncommercial_test";
  f.config.testOwners = [f.p.creatorId];
  await f.service.generate(f.p.creatorId, f.p._id, f.input);
  f.config.license = "commercial";
  await f.service.generate(f.p.creatorId, f.p._id, {
    ...f.input,
    idempotencyKey: randomUUID(),
  });
  expect(f.provider.synthesize).toHaveBeenCalledTimes(2);
});
it("does not regenerate or spend budget for a conflicting idempotency key", async () => {
  const f = fixture();
  await f.service.generate(f.p.creatorId, f.p._id, f.input);
  await expect(
    f.service.generate(f.p.creatorId, f.p._id, { ...f.input, speed: 1.1 }),
  ).rejects.toThrow(/different settings/);
  expect(f.provider.synthesize).toHaveBeenCalledTimes(1);
});

it("allows provider-managed narration despite exhausted historical app counters without resetting usage or deduplication", async () => {
  const f = fixture();
  f.config.enforceAppCharacterCaps = false;
  f.config.accountCap = 1;
  f.config.creatorCap = 1;
  await f.ledger.atomic((s) => {
    s.total = 9787;
    s.owners[f.p.creatorId] = 9787;
  });
  expect(
    (await f.service.options(f.p.creatorId, f.p._id)).remainingCharacters,
  ).toBeNull();
  const take = await f.service.generate(f.p.creatorId, f.p._id, f.input);
  expect(take.status).toBe("ready");
  expect(f.provider.synthesize).toHaveBeenCalledTimes(1);
  await f.service.generate(f.p.creatorId, f.p._id, f.input);
  expect(f.provider.synthesize).toHaveBeenCalledTimes(1);
  expect((await f.ledger.snapshot()).total).toBe(
    9787 + Array.from(text).length,
  );
});

it("defaults configured AI voice to provider-managed quota and enables app budgets only by explicit opt-in", () => {
  const f = fixture();
  const env = {
    ELEVENLABS_ENABLED: "true",
    ELEVENLABS_API_KEY: "fixture-secret",
    ELEVENLABS_LICENSE: "commercial",
    ELEVENLABS_VOICES_JSON: JSON.stringify(f.config.voices),
  };
  expect(synthesisConfig(env)).toMatchObject({
    enabled: true,
    enforceAppCharacterCaps: false,
  });
  expect(
    synthesisConfig({ ...env, ELEVENLABS_ENFORCE_APP_CHARACTER_CAPS: "true" })
      .enabled,
  ).toBe(false);
  expect(
    synthesisConfig({
      ...env,
      ELEVENLABS_ENFORCE_APP_CHARACTER_CAPS: "true",
      ELEVENLABS_ACCOUNT_CHARACTER_CAP: "1000",
      ELEVENLABS_CREATOR_CHARACTER_CAP: "1000",
    }),
  ).toMatchObject({ enabled: true, enforceAppCharacterCaps: true });
});
