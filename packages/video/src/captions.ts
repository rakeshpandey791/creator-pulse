import {
  narrationCapability,
  narrationLanguage,
  validateManualCaptions,
  type CaptionDraft,
  type CaptionFallbackReason,
} from "@creator-pulse/contracts";

export function manualDraft(
  language: string,
  reason: CaptionFallbackReason,
  transcript = "",
  detectedLanguage?: string,
): CaptionDraft {
  return {
    schemaVersion: 1,
    mode: "manual",
    reviewRequired: true,
    requestedLanguage: language,
    ...(detectedLanguage ? { detectedLanguage } : {}),
    captions: [],
    transcript,
    fallbackReason: reason,
    warnings: [
      narrationCapability(language).message,
      "Listen to the recording, enter or correct each phrase and its start/end times. Your audio has not been shortened.",
    ],
  };
}

/** Whisper offsets are milliseconds. Never invent word-level timings from text length. */
export function captionDraftFromWhisper(
  value: unknown,
  language: string,
  duration: number,
): CaptionDraft {
  if (narrationCapability(language).mode === "manual")
    return manualDraft(language, "unsupported_language");
  if (!value || typeof value !== "object")
    return manualDraft(language, "invalid_transcript");
  const document = value as {
    result?: { language?: unknown };
    params?: { translate?: unknown };
    transcription?: unknown;
  };
  const detected =
    typeof document.result?.language === "string"
      ? document.result.language
      : undefined;
  if (
    !Array.isArray(document.transcription) ||
    document.transcription.length > 120
  )
    return manualDraft(language, "invalid_transcript", "", detected);
  const segments = document.transcription as Array<{
    text?: unknown;
    offsets?: { from?: unknown; to?: unknown };
  }>;
  const transcript = segments
    .map((item) => (typeof item?.text === "string" ? item.text.trim() : ""))
    .join(" ")
    .slice(0, 12000);
  const code = narrationLanguage(language);
  const letters = [...transcript].filter((character) =>
    /\p{L}/u.test(character),
  );
  const devanagari = letters.filter((character) =>
    /\p{Script=Devanagari}/u.test(character),
  ).length;
  const unexpectedScript = letters.some(
    (character) => !/[\p{Script=Devanagari}\p{Script=Latin}]/u.test(character),
  );
  if (
    (code === "hi" &&
      letters.length > 0 &&
      devanagari / letters.length < 0.5) ||
    (code === "hinglish" && unexpectedScript)
  )
    return manualDraft(language, "language_mismatch", transcript, detected);
  const accepted =
    code === "hi" ? ["hi"] : code === "hinglish" ? ["hi", "en"] : ["en"];
  if (
    !detected ||
    !accepted.includes(detected) ||
    document.params?.translate === true
  )
    return manualDraft(language, "language_mismatch", transcript, detected);
  let adjusted = false;
  const captions = [];
  for (let index = 0; index < segments.length; index++) {
    const segment = segments[index];
    if (
      !segment ||
      typeof segment.text !== "string" ||
      !segment.text.trim() ||
      segment.text.trim().length > 160
    )
      return manualDraft(language, "invalid_transcript", transcript, detected);
    if (
      typeof segment.offsets?.from !== "number" ||
      typeof segment.offsets.to !== "number"
    )
      return manualDraft(language, "invalid_timing", transcript, detected);
    const start = segment.offsets.from / 1000;
    let end = segment.offsets.to / 1000;
    // Small encoder/model endpoint rounding is disclosed. Larger overruns require manual review.
    if (end > duration && end - duration <= 0.25 && start < duration) {
      end = duration;
      adjusted = true;
    }
    captions.push({
      id: `phrase-${index + 1}`,
      start,
      end,
      text: segment.text.trim(),
    });
  }
  try {
    return {
      schemaVersion: 1,
      mode: "automatic",
      reviewRequired: true,
      requestedLanguage: language,
      detectedLanguage: detected,
      captions: validateManualCaptions(captions, duration),
      transcript,
      warnings: [
        narrationCapability(language).message,
        ...(adjusted
          ? [
              "A phrase endpoint was adjusted by at most 0.25 seconds to the measured recording duration. Review it before exporting.",
            ]
          : []),
      ],
    };
  } catch {
    return manualDraft(language, "invalid_timing", transcript, detected);
  }
}
