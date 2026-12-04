import type {
  NarrationProviderQuota,
  NarrationVoice,
} from "@creator-pulse/contracts";
export type SynthesisConfig = {
  enabled: boolean;
  enforceAppCharacterCaps?: boolean;
  apiKey: string;
  license: "commercial" | "noncommercial_test" | "unconfigured";
  voices: NarrationVoice[];
  modelId: string;
  accountCap: number;
  creatorCap: number;
  testOwners: string[];
};
export function synthesisConfig(
  env: NodeJS.ProcessEnv = process.env,
): SynthesisConfig {
  let voices: NarrationVoice[] = [];
  try {
    const raw = JSON.parse(env.ELEVENLABS_VOICES_JSON ?? "[]");
    if (!Array.isArray(raw) || raw.length > 4) throw Error();
    voices = raw.map((v) => {
      if (
        !v ||
        !/^[a-zA-Z0-9_-]{1,80}$/.test(v.id) ||
        typeof v.name !== "string" ||
        !v.name.trim() ||
        v.name.length > 60 ||
        !Array.isArray(v.languages) ||
        !v.languages.length ||
        v.languages.some(
          (l: unknown) => !["hi", "hinglish", "en"].includes(String(l)),
        ) ||
        typeof v.previewUrl !== "string" ||
        new URL(v.previewUrl).protocol !== "https:"
      )
        throw Error();
      return {
        id: v.id,
        name: v.name,
        languages: v.languages,
        previewUrl: v.previewUrl,
      };
    });
    if (new Set(voices.map((v) => v.id)).size !== voices.length) voices = [];
  } catch {
    voices = [];
  }
  const cap = (s: string | undefined) =>
    /^\d+$/.test(s ?? "") && Number(s) > 0 && Number(s) <= 10000000
      ? Number(s)
      : 0;
  const license =
    env.ELEVENLABS_LICENSE === "commercial"
      ? "commercial"
      : env.ELEVENLABS_LICENSE === "noncommercial_test"
        ? "noncommercial_test"
        : "unconfigured";
  const modelId = env.ELEVENLABS_MODEL_ID ?? "eleven_multilingual_v2";
  const accountCap = cap(env.ELEVENLABS_ACCOUNT_CHARACTER_CAP),
    creatorCap = cap(env.ELEVENLABS_CREATOR_CHARACTER_CAP);
  const enforceAppCharacterCaps =
    env.ELEVENLABS_ENFORCE_APP_CHARACTER_CAPS === "true";
  return {
    enforceAppCharacterCaps,
    enabled:
      env.ELEVENLABS_ENABLED === "true" &&
      !!env.ELEVENLABS_API_KEY &&
      license !== "unconfigured" &&
      voices.length > 0 &&
      (!enforceAppCharacterCaps || (accountCap > 0 && creatorCap > 0)) &&
      /^[a-z0-9_]{1,80}$/.test(modelId),
    apiKey: env.ELEVENLABS_API_KEY ?? "",
    license,
    voices,
    modelId,
    accountCap,
    creatorCap,
    testOwners: (env.ELEVENLABS_TEST_CREATOR_IDS ?? "")
      .split(",")
      .filter(Boolean),
  };
}
export class SynthesisProviderError extends Error {
  constructor(
    readonly uncertain: boolean,
    message: string,
  ) {
    super(message);
  }
}
export interface NarrationSynthesizer {
  quota?(): Promise<NarrationProviderQuota | undefined>;
  synthesize(
    text: string,
    voiceId: string,
    speed: number,
  ): Promise<{ bytes: Buffer; alignment: unknown }>;
}
/** One request, no automatic retries: a lost response may already consume provider credits. */
export class ElevenLabsSynthesizer implements NarrationSynthesizer {
  private quotaCache?: {
    expiresAt: number;
    result: Promise<NarrationProviderQuota | undefined>;
  };

  constructor(
    private readonly config: SynthesisConfig,
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  quota(): Promise<NarrationProviderQuota | undefined> {
    if (this.config.modelId !== "eleven_multilingual_v2")
      return Promise.resolve(undefined);
    const now = Date.now();
    if (!this.quotaCache || this.quotaCache.expiresAt <= now)
      this.quotaCache = {
        expiresAt: now + 30_000,
        result: this.fetchQuota(),
      };
    return this.quotaCache.result;
  }

  private async fetchQuota(): Promise<NarrationProviderQuota | undefined> {
    try {
      const response = await this.fetcher(
        "https://api.elevenlabs.io/v1/user/subscription",
        {
          headers: { "xi-api-key": this.config.apiKey },
          signal: AbortSignal.timeout(2_000),
        },
      );
      if (!response.ok) return;
      const {
        character_count: used,
        character_limit: limit,
        next_character_count_reset_unix: reset,
      } = await response.json();
      if (
        !Number.isSafeInteger(used) ||
        used < 0 ||
        !Number.isSafeInteger(limit) ||
        limit < 0
      )
        return;
      return {
        remainingCredits: Math.max(0, limit - used),
        ...(Number.isSafeInteger(reset) && reset > 0 && reset < 253402300800
          ? { resetsAt: new Date(reset * 1000).toISOString() }
          : {}),
      };
    } catch {
      // Some provider credentials allow synthesis without subscription access.
      return undefined;
    }
  }

  async synthesize(text: string, voiceId: string, speed: number) {
    try {
      const response = await this.fetcher(
        `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}/with-timestamps?output_format=mp3_44100_128`,
        {
          method: "POST",
          headers: {
            "xi-api-key": this.config.apiKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            text,
            model_id: this.config.modelId,
            voice_settings: { stability: 0.5, similarity_boost: 0.75, speed },
          }),
          signal: AbortSignal.timeout(35000),
        },
      );
      if (!response.ok) {
        const problem = await response.json().catch(() => null);
        const code = problem?.detail?.code ?? problem?.detail?.status;
        if (
          response.status === 402 ||
          code === "quota_exceeded" ||
          code === "insufficient_credits"
        )
          throw new SynthesisProviderError(
            false,
            "ElevenLabs has insufficient credits for this script. Use My voice or try again when your provider credits reset.",
          );
        throw new SynthesisProviderError(
          ![400, 401, 403, 404, 422, 429].includes(response.status),
          response.status === 429
            ? "AI voice is at its provider limit. Use My voice or try a new request later."
            : "AI voice could not accept this request. Use My voice or contact support.",
        );
      }
      if (Number(response.headers.get("content-length")) > 16000000)
        throw new SynthesisProviderError(
          true,
          "The voice response was too large. Do not retry automatically.",
        );
      const reader = response.body?.getReader();
      if (!reader) throw Error();
      const chunks: Uint8Array[] = [];
      let length = 0;
      for (;;) {
        const part = await reader.read();
        if (part.done) break;
        length += part.value.length;
        if (length > 16000000) {
          await reader.cancel();
          throw Error();
        }
        chunks.push(part.value);
      }
      const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      if (
        typeof data.audio_base64 !== "string" ||
        !data.audio_base64.length ||
        !/^[A-Za-z0-9+/]*={0,2}$/.test(data.audio_base64)
      )
        throw Error();
      const bytes = Buffer.from(data.audio_base64, "base64");
      if (!bytes.length || bytes.length > 10 * 1024 * 1024) throw Error();
      return { bytes, alignment: data.alignment };
    } catch (error) {
      if (error instanceof SynthesisProviderError) throw error;
      throw new SynthesisProviderError(
        true,
        "We could not confirm the voice response. It may have used narration characters. Check saved takes; a new generation uses more characters.",
      );
    } finally {
      this.quotaCache = undefined;
    }
  }
}
