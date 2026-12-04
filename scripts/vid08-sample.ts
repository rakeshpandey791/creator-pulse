import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { SvgFfmpegVideoRenderer } from "@creator-pulse/video";
import { mediaProcess } from "../packages/video/src/process.js";
import { renderFixture } from "../tests/fixtures/vid03.js";

// Review-only composition. No production templates, project records or provider calls change.
async function main() {
  const output = resolve(".ci-artifacts/vid08");
  await mkdir(output, { recursive: true });
  const ffmpeg =
    process.env.VIDEO_FFMPEG_PATH ??
    resolve(".ci-artifacts/vid03/ffmpeg-8.0.1/ffmpeg");
  const ffprobe =
    process.env.VIDEO_FFPROBE_PATH ??
    resolve(".ci-artifacts/vid03/ffmpeg-8.0.1/ffprobe");
  const encoder = process.env.VIDEO_H264_ENCODER ?? "h264_videotoolbox";
  if (encoder !== "h264_videotoolbox" && encoder !== "libopenh264")
    throw Error("Unsupported sample encoder");
  const { manifest } = renderFixture(30);
  const beats = [
    { title: "फोन दूर रखें", text: "पढ़ाई से पहले फोन को थोड़ा दूर रख दें।" },
    { title: "एक काम लिखें", text: "आज का एक छोटा काम कॉपी में लिख लें।" },
    {
      title: "अपना क्रम बनाएँ",
      text: "पहले तैयारी, फिर एक काम, फिर छोटा ब्रेक।",
    },
  ];
  manifest.project.script.content = beats.map((b) => b.text).join("\n");
  manifest.project.scenes = beats.map((b, i) => ({
    id: `beat-${i}`,
    template: "opening",
    title: b.title,
    labels: [],
    start: i * 10,
    end: (i + 1) * 10,
  }));
  manifest.project.captions = beats.map((b, i) => ({
    id: `phrase-${i}`,
    text: b.text,
    start: i * 10,
    end: (i + 1) * 10,
  }));
  const renderer = new SvgFfmpegVideoRenderer({ ffmpeg, ffprobe, encoder });
  const clamp = (n: number) => Math.max(0, Math.min(1, n));
  const ease = (n: number) => 1 - (1 - clamp(n)) ** 3;
  const ink = "#20201E",
    accent = "#C97822",
    border = "#E5E1D8";
  function notebook(x: number, y: number, scale = 1, mark = 0) {
    return `<g transform="translate(${x} ${y}) scale(${scale})"><rect width="220" height="285" rx="18" fill="white" stroke="${border}" stroke-width="3"/><path d="M35 0v285" stroke="${border}" stroke-width="2"/>${[58, 105, 152, 199, 246].map((v) => `<path d="M58 ${v}h128" stroke="${border}" stroke-width="4" stroke-linecap="round"/>`).join("")}<g opacity="${mark}"><rect x="49" y="79" width="145" height="48" rx="10" fill="#FCEDDC"/><path d="m63 102 10 10 18-23M108 102h65" fill="none" stroke="${accent}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></g><path d="M-8 35h25M-8 80h25M-8 125h25M-8 170h25M-8 215h25" stroke="${ink}" stroke-width="5" stroke-linecap="round"/></g>`;
  }
  function art(index: number, t: number) {
    const enter = ease(t / 0.65),
      shift = (1 - enter) * 24;
    let inside = "";
    if (index === 0) {
      const move = ease((t - 1) / 2);
      inside = `<ellipse cx="360" cy="743" rx="265" ry="12" fill="${border}"/>${notebook(390, 410, 1, ease((t - 4) / 0.7))}<g transform="translate(${180 - 65 * move} ${430 + shift}) rotate(${-7 * move} 65 110)"><rect width="130" height="225" rx="23" fill="white" stroke="${ink}" stroke-width="5"/><rect x="12" y="20" width="106" height="178" rx="10" fill="#F0ECE4"/><path d="M48 10h34" stroke="${ink}" stroke-width="4" stroke-linecap="round"/><circle cx="65" cy="212" r="4" fill="${ink}"/><path d="m42 104 46 46m0-46-46 46" stroke="${accent}" stroke-width="7" stroke-linecap="round"/></g><path d="M290 540h65m-15-14 15 14-15 14" fill="none" stroke="${accent}" stroke-width="4" opacity="${ease((t - 3) / 0.5)}"/>`;
    } else if (index === 1) {
      inside =
        notebook(220, 365 + shift, 1.3, ease((t - 1.2) / 0.7)) +
        `<g opacity="${ease((t - 2.4) / 0.6)}"><circle cx="540" cy="680" r="45" fill="#FCEDDC"/><path d="m520 679 15 16 27-32" fill="none" stroke="${accent}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></g>`;
    } else {
      inside =
        `<path d="M160 530h400" stroke="${border}" stroke-width="5"/>` +
        [0, 1, 2]
          .map((i) => {
            const p = ease((t - i * 1.8) / 0.65),
              x = 84 + i * 206;
            const icon =
              i === 0
                ? `<path d="M25 38h55M25 60h55M25 82h32" stroke="${accent}" stroke-width="5" stroke-linecap="round"/>`
                : i === 1
                  ? `<path d="m25 64 18 18 38-44" fill="none" stroke="${accent}" stroke-width="7" stroke-linecap="round"/>`
                  : `<path d="M30 40v44m20-44v44M18 84h57M75 49h9a13 13 0 0 1 0 26h-9" fill="none" stroke="${accent}" stroke-width="5" stroke-linecap="round"/>`;
            return `<g opacity="${p}" transform="translate(${x} ${470 + (1 - p) * 22})"><rect width="140" height="140" rx="22" fill="white" stroke="${i === 1 ? accent : border}" stroke-width="3"/><g transform="translate(15 9)">${icon}</g><circle cx="70" cy="166" r="7" fill="${accent}"/></g>`;
          })
          .join("");
    }
    return Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280"><rect x="0" y="282" width="720" height="635" fill="#F7F5F0"/><g opacity="${enter}">${inside}</g></svg>`,
    );
  }
  const started = performance.now();
  const contact: Buffer[] = [];
  for (let frame = 0; frame < 900; frame++) {
    const time = frame / 30,
      index = Math.min(2, Math.floor(time / 10));
    const base = await renderer.preview(manifest, time);
    const png = await sharp(base)
      .composite([{ input: art(index, time - index * 10) }])
      .png()
      .toBuffer();
    await writeFile(join(output, `${String(frame).padStart(6, "0")}.png`), png);
    if ([90, 240, 390, 540, 690, 840].includes(frame))
      contact.push(await sharp(png).resize(240, 427).png().toBuffer());
  }
  const video = join(output, "vid08-motion-review.mp4");
  await mediaProcess(
    ffmpeg,
    [
      "-y",
      "-v",
      "error",
      "-framerate",
      "30",
      "-i",
      join(output, "%06d.png"),
      "-c:v",
      encoder,
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      video,
    ],
    undefined,
    120000,
  );
  await sharp({
    create: { width: 1440, height: 427, channels: 3, background: "#F7F5F0" },
  })
    .composite(contact.map((input, i) => ({ input, left: i * 240, top: 0 })))
    .png()
    .toFile(join(output, "contact-sheet.png"));
  const probe = JSON.parse(
    await mediaProcess(ffprobe, [
      "-v",
      "error",
      "-show_streams",
      "-show_format",
      "-of",
      "json",
      video,
    ]),
  );
  const stream = probe.streams.find(
    (s: { codec_type: string }) => s.codec_type === "video",
  );
  if (
    stream?.width !== 720 ||
    stream?.height !== 1280 ||
    stream?.r_frame_rate !== "30/1" ||
    Math.abs(Number(probe.format.duration) - 30) > 0.1
  )
    throw Error("Motion sample format check failed");
  const bytes = await readFile(video);
  const report = {
    recordedAt: new Date().toISOString(),
    status: "review_required",
    durationSeconds: Number(probe.format.duration),
    width: 720,
    height: 1280,
    fps: 30,
    frameCount: 900,
    bytes: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    wallSeconds: (performance.now() - started) / 1000,
    audio: "silent design specimen; no synthesized or creator narration",
    pipeline:
      "Existing SvgFfmpegVideoRenderer preview/text plus isolated review-only SVG motion composition and FFmpeg encode",
    limitations: [
      "Hand-authored storyboard and fixture timings; not VID-09 semantic planning",
      "Not a production template upgrade or actual speech sync test",
      "No browser, provider calls or customer data",
    ],
    scenes: beats,
  };
  await writeFile(
    join(output, "evidence.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log(JSON.stringify(report));
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
