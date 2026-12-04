import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { createHash } from "node:crypto";
import {
  OfflineNarrationProcessor,
  SvgFfmpegVideoRenderer,
  planScenes,
} from "@creator-pulse/video";
import { mediaProcess } from "../packages/video/src/process.js";
import { renderFixture } from "../tests/fixtures/vid03.js";

function pcm(bytes: Buffer) {
  for (let offset = 12; offset + 8 <= bytes.length;) {
    const length = bytes.readUInt32LE(offset + 4);
    if (bytes.toString("ascii", offset, offset + 4) === "data")
      return bytes.subarray(offset + 8, offset + 8 + length);
    offset += 8 + length + (length % 2);
  }
  throw new Error("Missing PCM samples");
}
function envelope(bytes: Buffer) {
  const bins = [];
  for (let offset = 0; offset + 3200 <= bytes.length; offset += 3200) {
    let sum = 0;
    for (let i = 0; i < 3200; i += 2)
      sum += (bytes.readInt16LE(offset + i) / 32768) ** 2;
    bins.push(Math.sqrt(sum / 1600));
  }
  return bins;
}
function correlation(a: number[], b: number[]) {
  const n = Math.min(a.length, b.length);
  let x = 0,
    y = 0,
    xx = 0,
    yy = 0,
    xy = 0;
  for (let i = 0; i < n; i++) {
    x += a[i]!;
    y += b[i]!;
    xx += a[i]! ** 2;
    yy += b[i]! ** 2;
    xy += a[i]! * b[i]!;
  }
  return (n * xy - x * y) / Math.sqrt((n * xx - x * x) * (n * yy - y * y));
}
async function main() {
  if (
    process.env.GEMINI_ENABLED !== "false" ||
    process.env.GROQ_API_KEY ||
    process.env.GEMINI_API_KEY
  )
    throw new Error("Run with Gemini disabled and provider keys absent");
  const output = resolve(".ci-artifacts/vid07/speech");
  await mkdir(output, { recursive: true });
  const ffmpeg = resolve(".ci-artifacts/vid03/ffmpeg-8.0.1/ffmpeg"),
    ffprobe = resolve(".ci-artifacts/vid03/ffmpeg-8.0.1/ffprobe");
  const modelPath = resolve(".ci-artifacts/vid04/ggml-base.bin");
  if (
    createHash("sha256")
      .update(await readFile(modelPath))
      .digest("hex") !==
    "60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe"
  )
    throw new Error("Whisper model checksum mismatch");
  const started = performance.now();
  const result = await new OfflineNarrationProcessor({
    ffmpeg,
    ffprobe,
    whisper: resolve(".ci-artifacts/vid01/whisper-build/bin/whisper-cli"),
    modelPath,
    workRoot: output,
  }).process({
    bytes: await readFile(".ci-artifacts/vid04/english-reference-30.wav"),
    mimeType: "audio/wav",
    language: "en",
    expectedDurationSeconds: 30,
  });
  if (
    result.draft.mode !== "automatic" ||
    !result.draft.captions.length ||
    !result.draft.reviewRequired
  )
    throw new Error(
      "English technical reference did not produce reviewable timed captions",
    );
  const { manifest } = renderFixture();
  manifest.project.script.language = "en";
  manifest.project.script.content = result.draft.transcript;
  manifest.project.scenes = planScenes(
    manifest.project.script,
    result.analysis.durationSeconds,
  );
  manifest.project.captions = result.draft.captions;
  manifest.narration = {
    ...manifest.narration,
    bytes: result.wav.length,
    sha256: result.sha256,
    durationSeconds: result.analysis.durationSeconds,
  };
  const encoded = await new SvgFfmpegVideoRenderer({
    ffmpeg,
    ffprobe,
    encoder: "h264_videotoolbox",
    workRoot: output,
  }).render(manifest, result.wav);
  const file = join(output, "english-30.mp4");
  await writeFile(file, encoded.bytes);
  await writeFile(join(output, "normalized.wav"), result.wav);
  const decoded = join(output, "decoded.wav");
  await mediaProcess(ffmpeg, [
    "-y",
    "-v",
    "error",
    "-i",
    file,
    "-vn",
    "-ar",
    "16000",
    "-ac",
    "1",
    "-c:a",
    "pcm_s16le",
    decoded,
  ]);
  const decodedBytes = pcm(await readFile(decoded)),
    audioEnvelopeCorrelation = correlation(
      envelope(pcm(result.wav)),
      envelope(decodedBytes),
    );
  if (audioEnvelopeCorrelation < 0.95 || decodedBytes.length < 30 * 32000)
    throw new Error("Exported speech was altered or truncated");
  await writeFile(
    join(output, "evidence.json"),
    JSON.stringify(
      {
        success: true,
        recordedAt: new Date().toISOString(),
        actualLocalWhisper: true,
        paidProvidersDisabled: true,
        reviewRequired: result.draft.reviewRequired,
        language: "en",
        durationSeconds: result.analysis.durationSeconds,
        captionCount: result.draft.captions.length,
        audioEnvelopeCorrelation,
        decodedAudioSeconds: decodedBytes.length / 32000,
        bytes: encoded.bytes.length,
        sha256: encoded.sha256,
        wallSeconds: (performance.now() - started) / 1000,
        limitations: [
          "Internal upstream Whisper JFK English reference, not representative Hindi/Hinglish creator speech",
          "Direct processing ports with fixture approval; not browser capture, durable HTTP upload or native-speaker sign-off",
          "Audio-envelope correlation checks technical audio preservation, not linguistic caption synchronization",
        ],
      },
      null,
      2,
    ) + "\n",
  );
  console.log(
    "Actual local English speech → Whisper captions → MP4 passed; human regional review remains pending.",
  );
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
