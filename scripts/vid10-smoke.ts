import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve, join } from "node:path";
import sharp from "sharp";
import { SvgFfmpegVideoRenderer } from "@creator-pulse/video";
import { mediaProcess } from "../packages/video/src/process.js";
import { motionFixture } from "../tests/fixtures/vid10.js";
async function main() {
  const output = resolve(".ci-artifacts/vid10");
  await mkdir(output, { recursive: true });
  const ffmpeg =
      process.env.VIDEO_FFMPEG_PATH ??
      resolve(".ci-artifacts/vid03/ffmpeg-8.0.1/ffmpeg"),
    ffprobe =
      process.env.VIDEO_FFPROBE_PATH ??
      resolve(".ci-artifacts/vid03/ffmpeg-8.0.1/ffprobe");
  const encoder = process.env.VIDEO_H264_ENCODER ?? "h264_videotoolbox";
  if (encoder !== "h264_videotoolbox" && encoder !== "libopenh264")
    throw Error("Unsupported encoder");
  const video = new SvgFfmpegVideoRenderer({
    ffmpeg,
    ffprobe,
    encoder,
    workRoot: output,
  });
  const reports = [];
  for (const seconds of [30, 45, 60]) {
    const { manifest, bytes } = motionFixture(seconds),
      start = performance.now();
    const result = await video.render(manifest, bytes),
      file = join(output, `motion-${seconds}.mp4`);
    await writeFile(file, result.bytes);
    const probe = JSON.parse(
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
    const v = probe.streams.find(
        (s: { codec_type: string }) => s.codec_type === "video",
      ),
      a = probe.streams.find(
        (s: { codec_type: string }) => s.codec_type === "audio",
      );
    if (
      v.width !== 720 ||
      v.height !== 1280 ||
      v.r_frame_rate !== "30/1" ||
      a?.codec_name !== "aac" ||
      Math.abs(Number(probe.format.duration) - seconds) > 0.15
    )
      throw Error("Invalid output format/audio");
    const diffs = [];
    for (const time of [0.2, seconds / 6 + 0.4, (seconds * 3) / 6 + 2]) {
      const png = join(output, `decoded-${seconds}-${time.toFixed(1)}.png`);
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
        png,
      ]);
      const raw = await sharp(await readFile(png))
          .removeAlpha()
          .raw()
          .toBuffer(),
        expected = await sharp(await video.preview(manifest, time))
          .removeAlpha()
          .raw()
          .toBuffer();
      let diff = 0;
      for (let i = 0; i < raw.length; i++)
        diff += Math.abs(raw[i]! - expected[i]!);
      const mean = diff / raw.length;
      if (mean > 5) throw Error("Preview/export pixel mismatch");
      diffs.push(mean);
    }
    if (seconds === 30) {
      const contact = [];
      for (const scene of manifest.project.scenes)
        contact.push(
          await sharp(await video.preview(manifest, scene.start + 2))
            .resize(240, 427)
            .png()
            .toBuffer(),
        );
      await sharp({
        create: {
          width: 1440,
          height: 427,
          channels: 3,
          background: "#F7F5F0",
        },
      })
        .composite(
          contact.map((input, i) => ({ input, left: i * 240, top: 0 })),
        )
        .png()
        .toFile(join(output, "contact-sheet.png"));
      await mediaProcess(ffmpeg, [
        "-y",
        "-v",
        "error",
        "-i",
        file,
        "-an",
        "-c:v",
        "copy",
        join(output, "motion-review.mp4"),
      ]);
    }
    reports.push({
      seconds,
      templateVersion: result.templateVersion,
      frameCount: result.frameCount,
      bytes: result.bytes.length,
      sha256: result.sha256,
      wallSeconds: (performance.now() - start) / 1000,
      codec: v.codec_name,
      audio: a.codec_name,
      meanPixelDifferences: diffs,
    });
    console.log(JSON.stringify(reports.at(-1)));
  }
  await writeFile(
    join(output, "evidence.json"),
    JSON.stringify(
      {
        testedAt: new Date().toISOString(),
        reports,
        limitations: [
          "Synthetic tone and authored storyboard fixtures, not pronunciation or real speech synchronization approval",
          "No browser execution",
          "Silent review derivative omits the synthetic audio",
        ],
      },
      null,
      2,
    ) + "\n",
  );
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
