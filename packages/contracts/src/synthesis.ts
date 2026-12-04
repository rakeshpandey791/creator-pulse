import type { CaptionDraft } from "./narration.js";
import type { VideoMediaResponse } from "./video.js";
export type NarrationVoice = {
  id: string;
  name: string;
  languages: string[];
  previewUrl: string;
};
export type SynthesisProvenance = {
  source: "elevenlabs";
  voiceId: string;
  modelId: string;
  speed: number;
  scriptRevisionId: string;
  sourceHash: string;
  synthesisHash: string;
  timing: "provider_characters" | "transcription" | "manual";
  license: "commercial" | "noncommercial_test";
};
export type SynthesisTake = {
  id: string;
  status: "pending" | "ready" | "failed" | "unknown";
  createdAt: string;
  message: string;
  media?: VideoMediaResponse;
  draft?: CaptionDraft;
};
export type NarrationProviderQuota = {
  remainingCredits: number;
  resetsAt?: string;
};
export type SynthesisOptions = {
  enabled: boolean;
  message: string;
  voices: NarrationVoice[];
  characters: number;
  /** null means provider-managed quota; it is not an unlimited allowance. */
  remainingCharacters: number | null;
  providerQuota?: NarrationProviderQuota;
  license: "commercial" | "noncommercial_test" | "unconfigured";
  takes: SynthesisTake[];
};
export type SynthesizeNarrationRequest = {
  schemaVersion: 1;
  expectedRevision: number;
  idempotencyKey: string;
  voiceId: string;
  speed: number;
  consent: true;
  regenerate?: true;
};
