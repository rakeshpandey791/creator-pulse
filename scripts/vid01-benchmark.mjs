import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  statSync,
  copyFileSync,
} from "node:fs";
import { resolve, join } from "node:path";
import os from "node:os";
import { performance } from "node:perf_hooks";

// Isolated capability experiment, not the VID-03 production renderer. No API
// calls, browser, customer data or credentials. Tools are installed separately.
const root = resolve(process.env.VID01_OUTPUT ?? ".ci-artifacts/vid01");
if (os.platform() !== "darwin")
  throw new Error(
    "This measured profile uses macOS /usr/bin/time -l; add a platform-specific resource adapter before comparing another OS.",
  );
mkdirSync(root, { recursive: true });
mkdirSync(join(root, "fonts"), { recursive: true });
mkdirSync(join(root, "font-cache"), { recursive: true });
copyFileSync(
  resolve(process.env.VID01_FONT ?? join(root, "NotoSansDevanagari.ttf")),
  join(root, "fonts/NotoSansDevanagari.ttf"),
);
const fontConfig = join(root, "fonts.conf");
writeFileSync(
  fontConfig,
  `<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd"><fontconfig><dir>${join(root, "fonts")}</dir><cachedir>${join(root, "font-cache")}</cachedir></fontconfig>`,
);
process.env.FONTCONFIG_FILE = fontConfig;
const require = createRequire(join(root, "tools/package.json"));
const sharp = require("sharp");
const ffmpeg = resolve(
  process.env.VID01_FFMPEG ?? join(root, "ffmpeg-8.0.1/ffmpeg"),
);
const ffprobe = resolve(
  process.env.VID01_FFPROBE ?? join(root, "ffmpeg-8.0.1/ffprobe"),
);
const whisper = resolve(
  process.env.VID01_WHISPER ?? join(root, "whisper-build/bin/whisper-cli"),
);
const model = resolve(process.env.VID01_MODEL ?? join(root, "ggml-tiny.bin"));
const font = resolve(
  process.env.VID01_FONT ?? join(root, "NotoSansDevanagari.ttf"),
);
const narration = resolve(
  process.env.VID01_AUDIO ?? join(root, "whisper.cpp-1.9.5/samples/jfk.wav"),
);
const sampleLanguage = process.env.VID01_LANGUAGE ?? "en";
const report = {
  experiment: "VID-01 local capability only",
  recordedAt: new Date().toISOString(),
  hardware: {
    platform: os.platform(),
    architecture: os.arch(),
    cpu: os.cpus()[0]?.model,
    logicalCpus: os.cpus().length,
    memoryBytes: os.totalmem(),
  },
  limitations: [
    "Not a Remotion or browser benchmark",
    "Upstream whisper.cpp samples/jfk.wav repeated/truncated for an English technical reference, not regional-language accuracy or production asset clearance",
    "Hindi captions test glyph layout only, not alignment with English speech",
    "MPEG-4 Part 2/AAC capability output; H.264 production export requires a separately validated encoder build",
    "Single run per duration, one process at a time, four threads; not a throughput guarantee",
  ],
  tools: {},
  results: [],
};

function run(binary, args, measured = false) {
  const started = performance.now();
  const child = spawnSync(
    measured ? "/usr/bin/time" : binary,
    measured ? ["-l", binary, ...args] : args,
    { encoding: "utf8", timeout: 240000, maxBuffer: 8 * 1024 * 1024 },
  );
  if (child.error || child.status !== 0)
    throw new Error(
      `${binary} failed: ${child.error?.message ?? child.stderr}`,
    );
  const cpu = child.stderr.match(
    /([\d.]+)\s+real\s+([\d.]+)\s+user\s+([\d.]+)\s+sys/,
  );
  const rss = child.stderr.match(/(\d+)\s+maximum resident set size/);
  return {
    stdout: child.stdout,
    stderr: child.stderr,
    metrics: {
      wallSeconds: Number(((performance.now() - started) / 1000).toFixed(3)),
      userCpuSeconds: cpu ? Number(cpu[2]) : null,
      systemCpuSeconds: cpu ? Number(cpu[3]) : null,
      peakRssBytes: rss && os.platform() === "darwin" ? Number(rss[1]) : null,
    },
  };
}

const version = run(ffmpeg, ["-version"]).stdout;
if (version.includes("--enable-nonfree") || version.includes("--enable-gpl"))
  throw new Error(
    "Use the isolated LGPL source build; prebuilt nonfree/GPL packages are not this benchmark's selected build.",
  );
report.tools.ffmpeg = version;
report.tools.ffmpegLicense = run(ffmpeg, ["-L"]).stdout;
report.tools.whisper = run(whisper, ["--help"])
  .stderr.split("\n")
  .slice(0, 6)
  .join("\n");
report.tools.modelBytes = statSync(model).size;
report.tools.sharp = sharp.versions;
report.tools.font =
  "Noto Sans Devanagari, SIL OFL 1.1; license retained alongside font";
const inputInfo = JSON.parse(
  run(ffprobe, ["-v", "error", "-show_format", "-of", "json", narration])
    .stdout,
);
if (!(Number(inputInfo.format?.duration) > 0))
  throw new Error("Narration must contain non-empty audio before looping");

const captions = [
  "फोन थोड़ा दूर रखें",
  "एक काम पर ध्यान दें",
  "फिर छोटा ब्रेक लें",
];
for (let i = 0; i < 3; i++) {
  const icon =
    i === 0
      ? '<rect x="250" y="310" width="220" height="350" rx="28"/><path d="M325 620h70M320 345h80"/>'
      : i === 1
        ? '<circle cx="360" cy="480" r="140"/><path d="M360 480V370M360 480l70 45M320 285h80"/>'
        : '<path d="M200 330h320v330H200zM250 410h200M250 470h200M250 530h130"/>';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280"><rect width="720" height="1280" fill="#F7F5F0"/><rect x="40" y="170" width="640" height="600" rx="24" fill="white" stroke="#E5E1D8"/><g fill="none" stroke="#C97822" stroke-width="12" stroke-linecap="round" stroke-linejoin="round">${icon}</g><rect x="50" y="850" width="620" height="250" rx="20" fill="#FFFFFF" stroke="#E5E1D8"/></svg>`;
  const text = await sharp({
    text: {
      text: `<span foreground="#20201E">${captions[i]}</span>`,
      font: "Noto Sans Devanagari 42",
      fontfile: font,
      rgba: true,
      width: 560,
      align: "center",
    },
  })
    .png()
    .toBuffer();
  const textInfo = await sharp(text).metadata();
  await sharp(Buffer.from(svg))
    .composite([
      { input: text, left: Math.round((720 - textInfo.width) / 2), top: 925 },
    ])
    .png()
    .toFile(join(root, `scene-${i}.png`));
}

for (const seconds of [30, 60]) {
  const wav = join(root, `audio-${seconds}.wav`);
  run(ffmpeg, [
    "-y",
    "-v",
    "error",
    "-stream_loop",
    "-1",
    "-i",
    narration,
    "-t",
    String(seconds),
    "-ar",
    "16000",
    "-ac",
    "1",
    "-c:a",
    "pcm_s16le",
    wav,
  ]);
  const list = join(root, `scenes-${seconds}.txt`);
  writeFileSync(
    list,
    [0, 1, 2]
      .map((i) => `file 'scene-${i}.png'\nduration ${seconds / 3}\n`)
      .join("") + "file 'scene-2.png'\n",
  );
  const video = join(root, `video-${seconds}.mp4`);
  const render = run(
    ffmpeg,
    [
      "-y",
      "-v",
      "error",
      "-f",
      "concat",
      "-safe",
      "1",
      "-i",
      list,
      "-i",
      wav,
      "-t",
      String(seconds),
      "-vf",
      "fps=30,zoompan=z='min(zoom+0.00002,1.01)':d=1:s=720x1280:fps=30,format=yuv420p",
      "-c:v",
      "mpeg4",
      "-q:v",
      "5",
      "-threads",
      "4",
      "-c:a",
      "aac",
      "-b:a",
      "96k",
      "-movflags",
      "+faststart",
      video,
    ],
    true,
  );
  const inspection = JSON.parse(
    run(ffprobe, [
      "-v",
      "error",
      "-show_streams",
      "-show_format",
      "-of",
      "json",
      video,
    ]).stdout,
  );
  const vs = inspection.streams.find((s) => s.codec_type === "video");
  const audio = inspection.streams.find((s) => s.codec_type === "audio");
  if (
    vs?.width !== 720 ||
    vs?.height !== 1280 ||
    !audio ||
    Math.abs(Number(inspection.format.duration) - seconds) > 0.15
  )
    throw new Error("Output geometry/audio/duration validation failed");
  run(ffmpeg, [
    "-y",
    "-v",
    "error",
    "-ss",
    String(seconds / 2),
    "-i",
    video,
    "-frames:v",
    "1",
    join(root, `frame-${seconds}.png`),
  ]);
  const prefix = join(root, `transcript-${seconds}`);
  const transcription = run(
    whisper,
    [
      "-m",
      model,
      "-f",
      wav,
      "-l",
      sampleLanguage,
      "-t",
      "4",
      "-ng",
      "-oj",
      "-osrt",
      "-of",
      prefix,
    ],
    true,
  );
  const transcript = JSON.parse(readFileSync(`${prefix}.json`, "utf8"));
  const segments = transcript.transcription ?? [];
  if (!segments.length || !segments.some((s) => s.text?.trim()))
    throw new Error("No speech segments returned");
  const captionMaxEndSeconds =
    Math.max(...segments.map((s) => Number(s.offsets?.to ?? 0))) / 1000;
  report.results.push({
    seconds,
    render: render.metrics,
    transcription: transcription.metrics,
    transcriptionRealtimeFactor: Number(
      (transcription.metrics.wallSeconds / seconds).toFixed(3),
    ),
    captionSegments: segments.length,
    captionMaxEndSeconds,
    captionTimingWithinAudio: captionMaxEndSeconds <= seconds,
    videoBytes: statSync(video).size,
    videoCodec: vs.codec_name,
    audioCodec: audio.codec_name,
    width: vs.width,
    height: vs.height,
    actualDuration: Number(inspection.format.duration),
    file: video,
  });
  console.log(JSON.stringify(report.results.at(-1)));
}
writeFileSync(join(root, "benchmark.json"), JSON.stringify(report, null, 2));
console.log(`Benchmark evidence: ${join(root, "benchmark.json")}`);
