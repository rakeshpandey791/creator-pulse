import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import os from "node:os";
import sharp from "sharp";
import { SvgFfmpegVideoRenderer } from "@creator-pulse/video";
import { mediaProcess } from "../packages/video/src/process.js";
import { renderFixture } from "../tests/fixtures/vid03.js";

async function main() {
  const output = resolve(process.env.VID03_OUTPUT ?? ".ci-artifacts/vid03");
  await mkdir(output, { recursive: true });
  const ffmpeg = resolve(
    process.env.VIDEO_FFMPEG_PATH ?? join(output, "ffmpeg-8.0.1/ffmpeg"),
  );
  const ffprobe = resolve(
    process.env.VIDEO_FFPROBE_PATH ?? join(output, "ffmpeg-8.0.1/ffprobe"),
  );
  const encoder = process.env.VIDEO_H264_ENCODER ?? "h264_videotoolbox";
  if (encoder !== "h264_videotoolbox" && encoder !== "libopenh264")
    throw new Error("Unsupported encoder");
  const report = {
    recordedAt: new Date().toISOString(),
    templateVersion: "saffron-v1",
    machine: {
      platform: os.platform(),
      architecture: os.arch(),
      cpu: os.cpus()[0]?.model,
      memoryBytes: os.totalmem(),
    },
    ffmpeg: await mediaProcess(ffmpeg, ["-version"]),
    encoder,
    limitations: [
      "Synthetic audible tone, not creator speech or transcription-quality evidence",
      "Latin/Devanagari font profile only",
      "No browser or UI testing",
      "Single sequential run, not a latency SLA",
    ],
    outputs: [] as unknown[],
  };
  const requested = process.argv[2];
  const durations = requested ? [Number(requested)] : [30, 60];
  if (durations.some((seconds) => ![30, 45, 60].includes(seconds)))
    throw new Error("Fixture duration must be 30, 45 or 60");
  for (const seconds of durations) {
    const { manifest, bytes } = renderFixture(seconds);
    const renderer = new SvgFfmpegVideoRenderer({
      ffmpeg,
      ffprobe,
      encoder,
      workRoot: output,
    });
    await writeFile(
      join(output, `manifest-${seconds}.json`),
      JSON.stringify(manifest, null, 2),
    );
    const started = performance.now();
    for (let i = 0; i < 5; i++)
      await writeFile(
        join(output, `preview-${seconds}-${i}.png`),
        await renderer.preview(manifest, ((i + 0.5) * seconds) / 5),
      );
    const result = await renderer.render(manifest, bytes);
    const file = join(output, `video-${seconds}.mp4`);
    await writeFile(file, result.bytes);
    const frames = [];
    for (let i = 0; i < 5; i++) {
      const time = ((i + 0.5) * seconds) / 5;
      const path = join(output, `frame-${seconds}-${i}.png`);
      await mediaProcess(ffmpeg, [
        "-y",
        "-v",
        "error",
        "-ss",
        String(time),
        "-i",
        file,
        "-frames:v",
        "1",
        path,
      ]);
      const actual = await sharp(await readFile(path))
        .removeAlpha()
        .raw()
        .toBuffer();
      const preview = await sharp(await renderer.preview(manifest, time))
        .removeAlpha()
        .raw()
        .toBuffer();
      let difference = 0;
      for (let pixel = 0; pixel < actual.length; pixel++)
        difference += Math.abs(actual[pixel]! - preview[pixel]!);
      const meanAbsoluteError = difference / actual.length;
      if (meanAbsoluteError > 8)
        throw new Error(
          `Preview/export diverged at ${time}s: ${meanAbsoluteError}`,
        );
      frames.push({
        time,
        file: `frame-${seconds}-${i}.png`,
        meanAbsoluteError,
      });
    }
    const inspection = JSON.parse(
      await mediaProcess(ffprobe, [
        "-v",
        "error",
        "-show_streams",
        "-show_format",
        "-of",
        "json",
        file,
      ]),
    );
    // Independently decode the entire audio track, including its final frames.
    const pcm = join(output, `decoded-${seconds}.wav`);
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
      pcm,
    ]);
    const decoded = JSON.parse(
      await mediaProcess(ffprobe, [
        "-v",
        "error",
        "-show_format",
        "-of",
        "json",
        pcm,
      ]),
    );
    if (Number(decoded.format.duration) + 0.001 < seconds)
      throw new Error("Decoded audio was truncated");
    const entry = {
      seconds,
      wallSeconds: (performance.now() - started) / 1000,
      bytes: result.bytes.length,
      sha256: result.sha256,
      frameCount: result.frameCount,
      decodedAudioSeconds: Number(decoded.format.duration),
      video: inspection.streams.find(
        (stream: { codec_type: string }) => stream.codec_type === "video",
      ),
      audio: inspection.streams.find(
        (stream: { codec_type: string }) => stream.codec_type === "audio",
      ),
      frames,
      file: `video-${seconds}.mp4`,
    };
    report.outputs.push(entry);
    await writeFile(
      join(output, "evidence.json"),
      JSON.stringify(report, null, 2),
    );
    console.log(
      JSON.stringify({
        seconds,
        bytes: entry.bytes,
        wallSeconds: entry.wallSeconds,
        frameCount: entry.frameCount,
        decodedAudioSeconds: entry.decodedAudioSeconds,
      }),
    );
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
