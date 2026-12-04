import { describe, expect, it } from "vitest";
import { captionDraftFromWhisper } from "../packages/video/src/captions.js";
import {
  analyzeNormalizedWav,
  narrationDemuxer,
} from "../packages/video/src/narration.js";
import {
  narrationCapability,
  validateManualCaptions,
} from "@creator-pulse/contracts";
import { renderFixture } from "./fixtures/vid03.js";
import { wav } from "./fixtures/vid02.js";

function transcript(
  text = "आज एक छोटा काम चुनें।",
  end = 30000,
  detected = "hi",
) {
  return {
    params: { translate: false },
    result: { language: detected },
    transcription: [{ text, offsets: { from: 0, to: end } }],
  };
}
describe("VID-04 narration and phrase contracts", () => {
  it("provides reviewed Hindi/Hinglish automation and honest regional manual fallback", () => {
    expect(narrationCapability("hi").mode).toBe("automatic_review");
    expect(narrationCapability("hinglish").message).toContain(
      "transliteration is not automatic",
    );
    for (const language of ["bho", "bgc", "pa", "te", "kn"]) {
      expect(captionDraftFromWhisper(transcript(), language, 30)).toMatchObject(
        {
          mode: "manual",
          fallbackReason: "unsupported_language",
          captions: [],
        },
      );
    }
  });
  it("preserves original Hindi text and timings, with review required", () => {
    expect(captionDraftFromWhisper(transcript(), "hi", 30)).toMatchObject({
      mode: "automatic",
      reviewRequired: true,
      captions: [{ start: 0, end: 30, text: "आज एक छोटा काम चुनें।" }],
    });
    expect(
      captionDraftFromWhisper(
        transcript("Focus karo", 30000, "en"),
        "hinglish",
        30,
      ).mode,
    ).toBe("automatic");
  });
  it("discloses small rounding repairs but refuses the observed 31-second endpoint on 30-second audio", () => {
    const rounded = captionDraftFromWhisper(
      transcript("आज का काम", 30100),
      "hi",
      30,
    );
    expect(rounded.captions[0]?.end).toBe(30);
    expect(rounded.warnings.join(" ")).toContain("0.25");
    const overrun = captionDraftFromWhisper(
      transcript("आज का काम", 31000),
      "hi",
      30,
    );
    expect(overrun).toMatchObject({
      mode: "manual",
      fallbackReason: "invalid_timing",
      transcript: "आज का काम",
      captions: [],
    });
  });
  it("rejects overlapping, negative, nonfinite, malformed and excessive phrase timings", () => {
    for (const bad of [
      transcript("words", NaN),
      transcript("words", -1),
      {
        ...transcript(),
        transcription: [{ text: "words", offsets: { from: -10, to: 30000 } }],
      },
      {
        ...transcript(),
        transcription: [
          { text: "first", offsets: { from: 0, to: 20000 } },
          { text: "second", offsets: { from: 19000, to: 30000 } },
        ],
      },
      {
        ...transcript(),
        transcription: Array(121).fill(transcript().transcription[0]),
      },
      null,
    ]) {
      expect(captionDraftFromWhisper(bad, "hi", 30).mode).toBe("manual");
    }
  });
  it("falls back on language mismatch, translated output, empty transcript and overlong phrases", () => {
    expect(
      captionDraftFromWhisper(
        transcript("ایتال بی باسا", 30000, "hi"),
        "hi",
        30,
      ).fallbackReason,
    ).toBe("language_mismatch");
    expect(
      captionDraftFromWhisper(
        transcript("ایتال بی باسا", 30000, "hi"),
        "hinglish",
        30,
      ).fallbackReason,
    ).toBe("language_mismatch");
    expect(
      captionDraftFromWhisper(transcript("Tahlvi baasa", 30000, "hi"), "hi", 30)
        .fallbackReason,
    ).toBe("language_mismatch");
    expect(
      captionDraftFromWhisper(transcript("hello", 30000, "en"), "hi", 30)
        .fallbackReason,
    ).toBe("language_mismatch");
    expect(
      captionDraftFromWhisper(
        { ...transcript(), params: { translate: true } },
        "hi",
        30,
      ).mode,
    ).toBe("manual");
    expect(captionDraftFromWhisper(transcript(""), "hi", 30).mode).toBe(
      "manual",
    );
    expect(
      captionDraftFromWhisper(transcript("a".repeat(161)), "hi", 30).mode,
    ).toBe("manual");
  });
  it("accepts manual text/timing corrections and rejects empty, overlapping or out-of-bounds captions", () => {
    const captions = [
      { id: "edited", start: 1, end: 4, text: "आज focus करें" },
    ];
    expect(validateManualCaptions(captions, 30)).toEqual(captions);
    for (const invalid of [
      [],
      [{ ...captions[0], end: 31 }],
      [{ ...captions[0], start: 4 }],
      [captions[0], captions[0]],
    ])
      expect(() => validateManualCaptions(invalid, 30)).toThrow();
  });
  it("measures actual PCM samples and distinguishes silence from audible input", () => {
    const silent = analyzeNormalizedWav(wav());
    expect(silent.durationSeconds).toBe(30);
    expect(silent.rms).toBe(0);
    const tone = analyzeNormalizedWav(renderFixture().bytes);
    expect(tone.rms).toBeGreaterThan(0.003);
    expect(tone.activeWindowRatio).toBe(1);
    const broken = wav();
    broken.writeUInt32LE(44100, 24);
    expect(() => analyzeNormalizedWav(broken)).toThrow();
    expect(() => analyzeNormalizedWav(wav().subarray(0, 100))).toThrow();
  });
  it("requires matching content signatures and rejects unsupported or oversized media", () => {
    expect(narrationDemuxer(wav(), "audio/wav")).toBe("wav");
    expect(narrationDemuxer(wav(), "audio/wav; codecs=pcm")).toBe("wav");
    expect(
      narrationCapability("6f4e5c8b-3f7b-4f2a-9b31-000000000001").mode,
    ).toBe("automatic_review");
    for (const [bytes, mime] of [
      [wav(), "audio/mp4"],
      [Buffer.from("https://example.org/voice.mp3"), "audio/mpeg"],
      [Buffer.alloc(10 * 1024 * 1024 + 1), "audio/wav"],
      [Buffer.alloc(0), "audio/wav"],
    ] as const)
      expect(() => narrationDemuxer(bytes, mime)).toThrow();
  });
});
