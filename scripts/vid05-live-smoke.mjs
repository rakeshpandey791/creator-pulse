import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";

// Only randomly named, disposable containers are touched. No application volume/DB is used.
const suffix = randomUUID().slice(0, 8);
const network = `vid05-${suffix}`;
const mongo = `${network}-mongo`;
const redis = `${network}-redis`;
const runner = `${network}-test`;
const image = process.env.VID05_WORKER_IMAGE ?? "creatorpulse-vid05-worker";
const output = resolve(process.env.VID05_LIVE_OUTPUT ?? ".ci-artifacts/vid05");
mkdirSync(output, { recursive: true });
const docker = (args) => execFileSync("docker", args, { stdio: "inherit" });
try {
  docker(["network", "create", network]);
  docker([
    "run",
    "-d",
    "--name",
    mongo,
    "--network",
    network,
    "-v",
    `${process.cwd()}:/source:ro`,
    "mongo:7",
  ]);
  docker([
    "run",
    "-d",
    "--name",
    redis,
    "--network",
    network,
    "redis:7-alpine",
  ]);
  let ready = false;
  for (let attempt = 0; attempt < 30; attempt++) {
    try {
      execFileSync(
        "docker",
        [
          "exec",
          mongo,
          "mongosh",
          "--quiet",
          "--eval",
          "db.runCommand({ping:1})",
        ],
        { stdio: "ignore" },
      );
      ready = true;
      break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  if (!ready) throw new Error("Isolated Mongo test server did not start");
  docker([
    "exec",
    "-w",
    "/source",
    mongo,
    "mongosh",
    "mongodb://127.0.0.1:27017/vid05",
    "--quiet",
    "--eval",
    'load("database/migrations/001_initial_schema.js");load("database/migrations/002_video_schema.js");load("database/migrations/003_video_jobs.js");load("database/migrations/003_video_jobs.js");',
  ]);
  docker([
    "run",
    "--rm",
    "--name",
    runner,
    "--network",
    network,
    "--user",
    "root",
    "-e",
    `VID05_MONGO_URI=mongodb://${mongo}:27017/vid05`,
    "-e",
    `VID05_REDIS_URL=redis://${redis}:6379`,
    "-e",
    "VIDEO_H264_ENCODER=libopenh264",
    "-e",
    "VIDEO_FFMPEG_PATH=/opt/video/bin/ffmpeg",
    "-e",
    "VIDEO_FFPROBE_PATH=/opt/video/bin/ffprobe",
    "-v",
    `${resolve("tests")}:/workspace/tests:ro`,
    "-v",
    `${resolve("tsconfig.base.json")}:/workspace/tsconfig.base.json:ro`,
    "-v",
    `${resolve("tsconfig.json")}:/workspace/tsconfig.json:ro`,
    "-v",
    `${resolve("packages/video/src")}:/workspace/packages/video/src:ro`,
    "-v",
    `${output}:/workspace/.ci-artifacts/vid05`,
    image,
    "node",
    "node_modules/vitest/vitest.mjs",
    "run",
    "tests/vid05-durable.test.ts",
  ]);
} finally {
  for (const name of [runner, redis, mongo]) {
    try {
      execFileSync("docker", ["rm", "-f", name], { stdio: "ignore" });
    } catch {
      /* Never remove unrelated containers. */
    }
  }
  try {
    execFileSync("docker", ["network", "rm", network], { stdio: "ignore" });
  } catch {
    /* Reported by Docker on next operator inventory. */
  }
}
