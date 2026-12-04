import { spawn } from "node:child_process";
import {
  mkdir,
  readFile,
  writeFile,
  readdir,
  stat,
  copyFile,
} from "node:fs/promises";
import { createHash } from "node:crypto";
import { resolve, join } from "node:path";
import os from "node:os";

const output = resolve(process.env.VID07_OUTPUT ?? ".ci-artifacts/vid07");
await mkdir(output, { recursive: true });
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
async function size(path) {
  let total = 0;
  for (const entry of await readdir(path, { withFileTypes: true }).catch(
    () => [],
  )) {
    const file = join(path, entry.name);
    if (entry.isDirectory()) total += await size(file);
    else if (entry.isFile())
      total += (await stat(file).catch(() => ({ size: 0 }))).size;
  }
  return total;
}
const report = {
  version: 1,
  recordedAt: new Date().toISOString(),
  hardware: {
    platform: process.platform,
    architecture: process.arch,
    cpu: os.cpus()[0]?.model,
    totalMemoryBytes: os.totalmem(),
  },
  providerConfiguration: {
    geminiEnabled: false,
    paidApiKeysPresent: false,
    providerMode: "mock",
  },
  limitations: [
    "Sequential synthetic-tone/Devanagari composition controls; not speech recognition or human caption-sync approval",
    "Resource maxima are the measured command/process-family maximum, not aggregate simultaneous RSS or a hosting SLA",
    "No browser/device testing; no paid provider calls; no real user media",
  ],
  cases: [],
};
for (const seconds of [30, 45, 60]) {
  const directory = join(output, String(seconds));
  await mkdir(directory, { recursive: true });
  const env = {
    ...process.env,
    VID03_OUTPUT: directory,
    VIDEO_FFMPEG_PATH: resolve(
      process.env.VIDEO_FFMPEG_PATH ??
        ".ci-artifacts/vid03/ffmpeg-8.0.1/ffmpeg",
    ),
    VIDEO_FFPROBE_PATH: resolve(
      process.env.VIDEO_FFPROBE_PATH ??
        ".ci-artifacts/vid03/ffmpeg-8.0.1/ffprobe",
    ),
    VIDEO_H264_ENCODER: process.env.VIDEO_H264_ENCODER ?? "h264_videotoolbox",
    GEMINI_ENABLED: "false",
    PROVIDER_MODE: "mock",
  };
  for (const key of Object.keys(env))
    if (/API_KEY|ACCESS_TOKEN|SECRET|MONGODB_URI|REDIS_URL/u.test(key))
      delete env[key];
  let peakDiskBytes = 0,
    sampling = false;
  const sample = async () => {
    if (sampling) return;
    sampling = true;
    try {
      peakDiskBytes = Math.max(peakDiskBytes, await size(directory));
    } finally {
      sampling = false;
    }
  };
  const timer = setInterval(() => void sample(), 200);
  let logs = "";
  try {
    const resourceFile = join(directory, "resources.txt");
    await new Promise((done, reject) => {
      const child = spawn(
        "/usr/bin/time",
        [
          process.platform === "darwin" ? "-l" : "-v",
          "-o",
          resourceFile,
          process.execPath,
          "node_modules/tsx/dist/cli.mjs",
          "scripts/vid03-smoke.ts",
          String(seconds),
        ],
        { env, stdio: ["ignore", "pipe", "pipe"] },
      );
      const timeout = setTimeout(() => child.kill("SIGKILL"), 300000);
      child.stdout.on("data", (chunk) => {
        logs += String(chunk);
      });
      child.stderr.on("data", (chunk) => {
        logs += String(chunk);
      });
      child.on("error", (error) => {
        clearTimeout(timeout);
        reject(error);
      });
      child.on("exit", (code) => {
        clearTimeout(timeout);
        if (code === 0) done();
        else
          reject(new Error(`Fixture ${seconds}s failed; see its command.log`));
      });
    });
    const evidence = JSON.parse(
      await readFile(join(directory, "evidence.json"), "utf8"),
    );
    const result = evidence.outputs[0];
    const resources = await readFile(resourceFile, "utf8");
    const match =
      process.platform === "darwin"
        ? resources.match(/(\d+)\s+maximum resident set size/u)
        : resources.match(/Maximum resident set size \(kbytes\):\s*(\d+)/u);
    if (!match) throw new Error("Resource measurement missing");
    await sample();
    const bytes = await readFile(join(directory, result.file));
    if (sha(bytes) !== result.sha256)
      throw new Error("Export checksum mismatch");
    const restored = join(directory, "restored.mp4");
    await copyFile(join(directory, result.file), restored);
    if (sha(await readFile(restored)) !== result.sha256)
      throw new Error("Restored-media checksum mismatch");
    report.cases.push({
      seconds,
      success: true,
      wallSeconds: result.wallSeconds,
      peakRssBytes:
        Number(match[1]) * (process.platform === "darwin" ? 1 : 1024),
      peakDiskBytes,
      bytes: result.bytes,
      sha256: result.sha256,
      frameCount: result.frameCount,
      decodedAudioSeconds: result.decodedAudioSeconds,
      maxPreviewError: Math.max(
        ...result.frames.map((frame) => frame.meanAbsoluteError),
      ),
      templatesChecked: result.frames.length,
      videoCodec: result.video.codec_name,
      audioCodec: result.audio.codec_name,
      width: result.video.width,
      height: result.video.height,
      restoredCopyVerified: true,
      artifact: `${seconds}/${result.file}`,
    });
    console.log(JSON.stringify(report.cases.at(-1)));
  } finally {
    clearInterval(timer);
    await writeFile(join(directory, "command.log"), logs);
    await writeFile(
      join(output, "matrix.json"),
      JSON.stringify(report, null, 2) + "\n",
    );
  }
}
