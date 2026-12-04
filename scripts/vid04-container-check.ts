import { mkdtemp, writeFile, readFile, rm, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { OfflineNarrationProcessor } from "@creator-pulse/video";
import { createNarrationProcessor } from "../apps/worker/src/video/narration.js";
import { mediaProcess } from "../packages/video/src/process.js";
import { renderFixture } from "../tests/fixtures/vid03.js";
import { wav } from "../tests/fixtures/vid02.js";

async function main() {
  const directory = await mkdtemp(join(tmpdir(), "vid04-container-check-"));
  const options = {
    ffmpeg: "ffmpeg",
    ffprobe: "ffprobe",
    whisper: "whisper-cli",
    modelPath: "/opt/video/models/ggml-base.bin",
    workRoot: join(directory, "jobs"),
  };
  const { bytes } = renderFixture();
  const expected = {
    result: { language: "hi" },
    transcription: [
      { text: "आज का काम चुनें।", offsets: { from: 0, to: 30000 } },
    ],
  };
  const processor = new OfflineNarrationProcessor(options, {
    transcribe: async () => expected,
  });
  try {
    const input = join(directory, "input.wav");
    await writeFile(input, bytes);
    const m4a = join(directory, "recording.m4a");
    await mediaProcess("ffmpeg", [
      "-y",
      "-v",
      "error",
      "-i",
      input,
      "-c:a",
      "aac",
      "-f",
      "mp4",
      m4a,
    ]);
    const converted = await processor.process({
      bytes: await readFile(m4a),
      mimeType: "audio/mp4",
      language: "hi",
      expectedDurationSeconds: 30,
    });
    if (
      converted.draft.mode !== "automatic" ||
      converted.analysis.channels !== 1 ||
      converted.analysis.sampleRate !== 16000
    )
      throw new Error("M4A normalization failed");
    let rejects = 0;
    for (const bad of [wav(29), wav(61), Buffer.from("RIFF0000WAVEcorrupt")]) {
      try {
        await processor.process({
          bytes: bad,
          mimeType: "audio/wav",
          language: "hi",
          expectedDurationSeconds: 30,
        });
      } catch {
        rejects++;
      }
    }
    if (rejects !== 3) throw new Error("Invalid recordings were accepted");
    const reference = await readFile("/evidence/english-reference-30.wav");
    const result = await createNarrationProcessor().process({
      bytes: reference,
      mimeType: "audio/wav",
      language: "en",
      expectedDurationSeconds: 30,
    });
    if (!result.draft.transcript || result.draft.reviewRequired !== true)
      throw new Error("Actual local transcription failed");
    const hindi = await createNarrationProcessor().process({
      bytes: await readFile("/evidence/hindi-reference.wav"),
      mimeType: "audio/wav",
      language: "hi",
      expectedDurationSeconds: 30,
    });
    if (
      !hindi.draft.transcript ||
      (hindi.draft.mode === "automatic" &&
        !/\p{Script=Devanagari}/u.test(hindi.draft.transcript))
    )
      throw new Error("Observed Hindi quality defect was not gated");
    if ((await readdir(options.workRoot)).length)
      throw new Error("Temporary audio was retained");
    console.log(
      JSON.stringify({
        platform: process.platform,
        uid: process.getuid?.(),
        m4aDurationSeconds: converted.analysis.durationSeconds,
        rejectedCases: rejects,
        englishMode: result.draft.mode,
        hindiMode: hindi.draft.mode,
        hindiFallbackReason: hindi.draft.fallbackReason,
        temporaryJobsRemoved: true,
      }),
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
