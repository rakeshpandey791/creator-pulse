import { execFileSync } from "node:child_process";

const compose = ["compose"];
const databaseUri = "mongodb://127.0.0.1:27017/creatorpulse";

function run(args) {
  execFileSync("docker", [...compose, ...args], {
    cwd: process.cwd(),
    stdio: "inherit",
  });
}

function runMongo(file, extra = []) {
  run([
    "exec",
    "-T",
    "-w",
    "/opt",
    "mongodb",
    "mongosh",
    databaseUri,
    ...extra,
    "--file",
    file,
  ]);
}

function waitForMongo() {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    try {
      execFileSync(
        "docker",
        [
          ...compose,
          "exec",
          "-T",
          "mongodb",
          "mongosh",
          databaseUri,
          "--quiet",
          "--eval",
          "db.runCommand({ ping: 1 }).ok",
        ],
        { cwd: process.cwd(), stdio: "ignore" },
      );
      return;
    } catch {
      execFileSync("sleep", ["1"]);
    }
  }
  throw new Error("MongoDB did not become ready within 30 seconds.");
}

run(["up", "-d", "mongodb"]);
try {
  waitForMongo();
  runMongo("/opt/database/migrations/001_initial_schema.js", [
    "--eval",
    'var CP_SCHEMA_PATH="/opt/docs/database/SCHEMA.sql"',
  ]);
  runMongo("/opt/database/migrations/001_initial_schema.js", [
    "--eval",
    'var CP_SCHEMA_PATH="/opt/docs/database/SCHEMA.sql"',
  ]);
  runMongo("/opt/database/seeds/001_reference_data.js");
  runMongo("/opt/database/migrations/002_video_schema.js");
  runMongo("/opt/database/migrations/002_video_schema.js");
  runMongo("/opt/database/tests/002_video_integrity.js");
  runMongo("/opt/database/migrations/003_video_jobs.js");
  runMongo("/opt/database/migrations/003_video_jobs.js");
  runMongo("/opt/database/migrations/004_video_storyboards.js");
  runMongo("/opt/database/migrations/004_video_storyboards.js");
  runMongo("/opt/database/migrations/005_video_motion.js");
  runMongo("/opt/database/migrations/005_video_motion.js");
  runMongo("/opt/database/migrations/006_video_subjects.js");
  runMongo("/opt/database/migrations/006_video_subjects.js");
  runMongo("/opt/database/migrations/007_video_synthesis.js");
  runMongo("/opt/database/migrations/007_video_synthesis.js");
  runMongo("/opt/database/migrations/008_video_editorial.js");
  runMongo("/opt/database/migrations/008_video_editorial.js");
  runMongo("/opt/database/migrations/009_video_search_diagrams.js");
  runMongo("/opt/database/migrations/009_video_search_diagrams.js");
  runMongo("/opt/database/migrations/011_rag02_sources.js");
  runMongo("/opt/database/migrations/012_rag03_grounding.js");
  runMongo("/opt/database/migrations/012_rag03_grounding.js");
  runMongo("/opt/database/migrations/013_video_story_motion.js");
  runMongo("/opt/database/migrations/013_video_story_motion.js");
  runMongo("/opt/database/migrations/014_instagram_connections.js");
  runMongo("/opt/database/migrations/014_instagram_connections.js");
  runMongo("/opt/database/migrations/015_instagram_media_grants.js");
  runMongo("/opt/database/migrations/015_instagram_media_grants.js");
  runMongo("/opt/database/migrations/016_instagram_publish_jobs.js");
  runMongo("/opt/database/migrations/016_instagram_publish_jobs.js");
  execFileSync(
    "npx",
    [
      "vitest",
      "run",
      "tests/vid02-mongo.test.ts",
      "tests/rag03-checked-drafts.test.ts",
      "tests/igp04-publish.test.ts",
    ],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        VID02_MONGO_URI: databaseUri,
        RAG03_MONGO_URI: databaseUri,
        IGP04_TEST_MONGO_URI: databaseUri,
      },
    },
  );
  runMongo("/opt/database/seeds/001_reference_data.js");
  runMongo("/opt/database/tests/001_integrity.js");
  console.log("DB-01 live smoke check passed.");
} finally {
  run(["down", "-v"]);
}
