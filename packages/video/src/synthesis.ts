import { randomUUID } from "node:crypto";
import type { CaptionDraft, VideoCaption } from "@creator-pulse/contracts";
/** Exact source characters only. Never treat normalized/rewritten provider text as approved speech. */
export function captionsFromCharacterAlignment(
  alignment: unknown,
  text: string,
  language: string,
  duration: number,
): CaptionDraft {
  if (!alignment || typeof alignment !== "object")
    throw Error("Missing character timing");
  const a = alignment as Record<string, unknown>;
  const chars = a.characters,
    starts = a.character_start_times_seconds,
    ends = a.character_end_times_seconds;
  if (
    !Array.isArray(chars) ||
    !Array.isArray(starts) ||
    !Array.isArray(ends) ||
    !chars.length ||
    chars.length > 12000 ||
    chars.length !== starts.length ||
    chars.length !== ends.length ||
    chars.some((c) => typeof c !== "string" || !c.length || c.length > 4) ||
    chars.join("") !== text
  )
    throw Error("Character timing does not match approved text");
  let previous = 0;
  for (let i = 0; i < chars.length; i++) {
    if (
      typeof starts[i] !== "number" ||
      typeof ends[i] !== "number" ||
      !Number.isFinite(starts[i]) ||
      !Number.isFinite(ends[i]) ||
      starts[i] < previous ||
      ends[i] < starts[i] ||
      ends[i] > duration + 0.05
    )
      throw Error("Invalid character timing");
    previous = ends[i];
  }
  const offsets: number[] = [];
  let offset = 0;
  for (const c of chars) {
    offsets.push(offset);
    offset += c.length;
  }
  const captions: VideoCaption[] = [];
  let first = 0,
    last = 0;
  const flush = () => {
    const words = text
      .slice(offsets[first], offsets[last]! + chars[last]!.length)
      .trim();
    if (words)
      captions.push({
        id: randomUUID(),
        start: starts[first],
        end: Math.min(duration, ends[last]),
        text: words,
      });
  };
  for (let i = 0; i < chars.length; i++) {
    last = i;
    const boundary = /\s|[.!?।]/u.test(chars[i]);
    if (
      boundary &&
      (offsets[i]! - offsets[first]! >= 55 ||
        ends[i] - starts[first] >= 3.5 ||
        /[.!?।]/u.test(chars[i]))
    ) {
      flush();
      first = i + 1;
    }
  }
  if (first < chars.length) {
    last = chars.length - 1;
    flush();
  }
  if (
    !captions.length ||
    captions.length > 120 ||
    captions.some((c) => c.end <= c.start || c.text.length > 160)
  )
    throw Error("Unusable character timing");
  return {
    schemaVersion: 1,
    mode: "automatic",
    reviewRequired: true,
    requestedLanguage: language,
    detectedLanguage: language,
    captions,
    transcript: text,
    warnings: [
      "AI-generated voice. Listen and check pronunciation, words and timings before exporting.",
    ],
  };
}
