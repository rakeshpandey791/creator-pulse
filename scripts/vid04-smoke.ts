import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import os from "node:os";
import {
  OfflineNarrationProcessor,
  type ProcessedNarration,
} from "@creator-pulse/video";
import { wav } from "../tests/fixtures/vid02.js";
import { renderFixture } from "../tests/fixtures/vid03.js";

async function main() {
  const output = resolve(process.env.VID04_OUTPUT ?? ".ci-artifacts/vid04");
  await mkdir(output, { recursive: true });
  const options = {
    ffmpeg: resolve(
      process.env.VIDEO_FFMPEG_PATH ??
        ".ci-artifacts/vid03/ffmpeg-8.0.1/ffmpeg",
    ),
    ffprobe: resolve(
      process.env.VIDEO_FFPROBE_PATH ??
        ".ci-artifacts/vid03/ffmpeg-8.0.1/ffprobe",
    ),
    whisper: resolve(
      process.env.VIDEO_WHISPER_PATH ??
        ".ci-artifacts/vid01/whisper-build/bin/whisper-cli",
    ),
    modelPath: resolve(
      process.env.VIDEO_WHISPER_MODEL ?? ".ci-artifacts/vid04/ggml-base.bin",
    ),
    workRoot: output,
  };
  let calls = 0;
  const fake = {
    transcribe: async () => {
      calls++;
      return {
        result: { language: "hi" },
        params: { translate: false },
        transcription: [
          { offsets: { from: 0, to: 30000 }, text: "आज एक छोटा काम चुनें।" },
        ],
      };
    },
  };
  const report: {
    recordedAt: string;
    hardware: unknown;
    cases: unknown[];
    humanQualityStatus: string;
  } = {
    recordedAt: new Date().toISOString(),
    hardware: {
      cpu: os.cpus()[0]?.model,
      platform: os.platform(),
      architecture: os.arch(),
      memoryBytes: os.totalmem(),
    },
    cases: [],
    humanQualityStatus:
      "Native-speaker sign-off and genuine Hinglish recordings remain pending. Optional public Hindi reference evaluation is a benchmark only. Synthetic fixtures validate control flow only.",
  };
  async function run(
    name: string,
    bytes: Buffer,
    language: string,
    processor: OfflineNarrationProcessor,
    expectedDurationSeconds = 30,
  ) {
    const start = performance.now();
    const result: ProcessedNarration = await processor.process({
      bytes,
      mimeType: "audio/wav",
      language,
      expectedDurationSeconds,
    });
    await writeFile(join(output, `${name}.wav`), result.wav);
    report.cases.push({
      name,
      wallSeconds: (performance.now() - start) / 1000,
      sha256: result.sha256,
      analysis: result.analysis,
      draft: result.draft,
    });
    return result;
  }
  const deterministic = new OfflineNarrationProcessor(options, fake);
  const silent = await run("silence", wav(), "hi", deterministic);
  if (silent.draft.fallbackReason !== "silence" || calls)
    throw new Error("Silence must not invoke transcription");
  const noise = wav();
  let seed = 1234;
  for (let index = 44; index < noise.length; index += 2) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    noise.writeInt16LE((seed % 60000) - 30000, index);
  }
  const noisy = await run("noise", noise, "hi", deterministic);
  if (noisy.draft.fallbackReason !== "noisy_audio" || calls)
    throw new Error("Severe noise must offer manual recovery");
  const supported = await run(
    "synthetic-control",
    renderFixture().bytes,
    "hi",
    deterministic,
  );
  if (supported.draft.mode !== "automatic" || calls !== 1)
    throw new Error("Expected bounded deterministic transcription");
  const failed = await run(
    "transcriber-failure",
    renderFixture().bytes,
    "hi",
    new OfflineNarrationProcessor(options, {
      transcribe: async () => {
        throw new Error("fixture outage");
      },
    }),
  );
  if (failed.draft.fallbackReason !== "transcriber_unavailable")
    throw new Error("Transcriber failure lost manual recovery");
  for (const seconds of [30, 60]) {
    const bytes = await readFile(`.ci-artifacts/vid01/audio-${seconds}.wav`);
    await run(
      `english-reference-${seconds}`,
      bytes,
      "en",
      new OfflineNarrationProcessor(options),
      seconds,
    );
  }
  for (const [language, env] of [
    ["hi", "VID04_HINDI_FILE"],
    ["hinglish", "VID04_HINGLISH_FILE"],
  ] as const) {
    if (process.env[env])
      await run(
        `recorded-${language}`,
        await readFile(process.env[env]!),
        language,
        new OfflineNarrationProcessor(options),
        Number(process.env.VID04_REFERENCE_DURATION ?? 30),
      );
  }
  await writeFile(
    join(output, "evidence.json"),
    JSON.stringify(report, null, 2),
  );
  console.log(JSON.stringify(report, null, 2));
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
