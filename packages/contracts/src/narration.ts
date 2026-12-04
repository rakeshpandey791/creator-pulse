import { validateVideoTimeline, type VideoCaption } from "./video.js";
import { LANGUAGE_CATALOG } from "./language.js";
export function narrationLanguage(value: string): string {
  const lower = value.toLowerCase();
  return (
    LANGUAGE_CATALOG.find(
      (item) =>
        item.id === value ||
        item.code === lower ||
        item.name.toLowerCase() === lower ||
        item.aliases.includes(lower),
    )?.code ?? lower
  );
}
export type NarrationMime =
  "audio/wav" | "audio/webm" | "audio/mp4" | "audio/mpeg";
export type CaptionFallbackReason =
  | "unsupported_language"
  | "silence"
  | "noisy_audio"
  | "language_mismatch"
  | "invalid_timing"
  | "invalid_transcript"
  | "transcriber_unavailable";
export type CaptionDraft = {
  schemaVersion: 1;
  mode: "automatic" | "manual";
  reviewRequired: true;
  requestedLanguage: string;
  detectedLanguage?: string;
  captions: VideoCaption[];
  transcript: string;
  warnings: string[];
  fallbackReason?: CaptionFallbackReason;
};
export type NarrationAnalysis = {
  durationSeconds: number;
  sampleRate: 16000;
  channels: 1;
  rms: number;
  peak: number;
  activeWindowRatio: number;
  zeroCrossingRate: number;
};
export function validateManualCaptions(
  captions: unknown,
  durationSeconds: number,
): VideoCaption[] {
  if (
    !Number.isFinite(durationSeconds) ||
    durationSeconds < 30 ||
    durationSeconds > 60
  )
    throw new Error("Use the measured 30–60-second recording duration");
  const result = validateVideoTimeline([], captions, durationSeconds).captions;
  if (!result.length)
    throw new Error(
      "Add the spoken words and phrase timings before continuing",
    );
  return result;
}
export function narrationCapability(language: string): {
  mode: "automatic_review" | "manual";
  message: string;
} {
  const code = narrationLanguage(language);
  return ["hi", "hinglish", "en"].includes(code)
    ? {
        mode: "automatic_review",
        message:
          code === "hinglish"
            ? "Hindi-English speech may use mixed scripts. Review the words and timings; Roman-script transliteration is not automatic."
            : "Review the transcript against your recording before exporting.",
      }
    : {
        mode: "manual",
        message:
          "Automatic caption quality is not validated for this language. Add or correct the spoken words and phrase timings manually.",
      };
}
