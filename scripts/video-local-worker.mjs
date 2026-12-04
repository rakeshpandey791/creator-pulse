import { MongoClient } from "mongodb";
import { execFileSync } from "node:child_process";
import { startVideoRuntime } from "../apps/worker/dist/video/runtime.js";

// Dedicated local QA worker: does not also consume research/script-generation jobs.
if (
  process.env.NODE_ENV !== "development" ||
  process.env.VIDEO_JOBS_ENABLED !== "true"
)
  throw new Error(
    "Local video worker requires development mode and explicit video enablement",
  );
if (!process.env.MONGODB_URI || !process.env.REDIS_URL)
  throw new Error("Local video worker requires MongoDB and Redis");
// A render-only FFmpeg build can pass WAV checks but reject browser recordings.
for (const [name, path] of [
  ["FFmpeg", process.env.VIDEO_FFMPEG_PATH ?? "ffmpeg"],
  ["FFprobe", process.env.VIDEO_FFPROBE_PATH ?? "ffprobe"],
]) {
  const formats = execFileSync(path, ["-hide_banner", "-demuxers"], {
    encoding: "utf8",
    timeout: 10000,
    stdio: ["ignore", "pipe", "ignore"],
  });
  for (const format of ["wav", "mov", "matroska", "mp3"])
    if (!new RegExp(`^ D\\s+${format}(?:,|\\s)`, "m").test(formats))
      throw new Error(
        `${name} lacks ${format} audio support. Install the complete video toolchain before starting local QA.`,
      );
}
const client = await MongoClient.connect(process.env.MONGODB_URI, {
  serverSelectionTimeoutMS: 5000,
});
const runtime = await startVideoRuntime(client, process.env.REDIS_URL);
console.log(JSON.stringify({ event: "video.local.ready", pid: process.pid }));
let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  try {
    await runtime.close();
    await client.close();
    process.exit(0);
  } catch {
    process.exit(1);
  }
}
process.once("SIGTERM", () => void stop());
process.once("SIGINT", () => void stop());
