import { execFileSync } from "node:child_process";

if (process.env.MIGRATION_FIXTURE === "fail") {
  console.error("Deliberate migration failure fixture.");
  process.exit(1);
}

if (!process.env.MONGODB_URI) {
  throw new Error(
    "MONGODB_URI is required for db:migrate; use npm run test:db for the Docker-backed smoke test.",
  );
}

execFileSync(
  "mongosh",
  [
    process.env.MONGODB_URI,
    "--quiet",
    "--eval",
    'var CP_SCHEMA_PATH="docs/database/SCHEMA.sql"',
    "--file",
    "database/migrations/001_initial_schema.js",
  ],
  { stdio: "inherit" },
);

execFileSync(
  "mongosh",
  [
    process.env.MONGODB_URI,
    "--quiet",
    "--file",
    "database/migrations/002_video_schema.js",
  ],
  { stdio: "inherit" },
);

execFileSync(
  "mongosh",
  [
    process.env.MONGODB_URI,
    "--quiet",
    "--file",
    "database/migrations/003_video_jobs.js",
  ],
  { stdio: "inherit" },
);

execFileSync(
  "mongosh",
  [
    process.env.MONGODB_URI,
    "--quiet",
    "--file",
    "database/migrations/004_video_storyboards.js",
  ],
  { stdio: "inherit" },
);

execFileSync(
  "mongosh",
  [
    process.env.MONGODB_URI,
    "--quiet",
    "--file",
    "database/migrations/005_video_motion.js",
  ],
  { stdio: "inherit" },
);

execFileSync(
  "mongosh",
  [
    process.env.MONGODB_URI,
    "--quiet",
    "--file",
    "database/migrations/006_video_subjects.js",
  ],
  { stdio: "inherit" },
);

execFileSync(
  "mongosh",
  [
    process.env.MONGODB_URI,
    "--quiet",
    "--file",
    "database/migrations/007_video_synthesis.js",
  ],
  { stdio: "inherit" },
);

execFileSync(
  "mongosh",
  [
    process.env.MONGODB_URI,
    "--quiet",
    "--file",
    "database/migrations/008_video_editorial.js",
  ],
  { stdio: "inherit" },
);

execFileSync(
  "mongosh",
  [
    process.env.MONGODB_URI,
    "--quiet",
    "--file",
    "database/migrations/009_video_search_diagrams.js",
  ],
  { stdio: "inherit" },
);

execFileSync(
  "mongosh",
  [
    process.env.MONGODB_URI,
    "--quiet",
    "--file",
    "database/migrations/010_english_language.js",
  ],
  { stdio: "inherit" },
);

execFileSync(
  "mongosh",
  [
    process.env.MONGODB_URI,
    "--quiet",
    "--file",
    "database/migrations/011_rag02_sources.js",
  ],
  { stdio: "inherit" },
);

execFileSync(
  "mongosh",
  [
    process.env.MONGODB_URI,
    "--quiet",
    "--file",
    "database/migrations/012_rag03_grounding.js",
  ],
  { stdio: "inherit" },
);

execFileSync(
  "mongosh",
  [
    process.env.MONGODB_URI,
    "--quiet",
    "--file",
    "database/migrations/013_video_story_motion.js",
  ],
  { stdio: "inherit" },
);

execFileSync(
  "mongosh",
  [
    process.env.MONGODB_URI,
    "--quiet",
    "--file",
    "database/migrations/014_instagram_connections.js",
  ],
  { stdio: "inherit" },
);

execFileSync(
  "mongosh",
  [
    process.env.MONGODB_URI,
    "--quiet",
    "--file",
    "database/migrations/015_instagram_media_grants.js",
  ],
  { stdio: "inherit" },
);

execFileSync(
  "mongosh",
  [
    process.env.MONGODB_URI,
    "--quiet",
    "--file",
    "database/migrations/016_instagram_publish_jobs.js",
  ],
  { stdio: "inherit" },
);

execFileSync(
  "mongosh",
  [
    process.env.MONGODB_URI,
    "--quiet",
    "--file",
    "database/migrations/017_video_storage_locations.js",
  ],
  { stdio: "inherit" },
);

execFileSync(
  "mongosh",
  [
    process.env.MONGODB_URI,
    "--quiet",
    "--file",
    "database/migrations/018_video_storage_control.js",
  ],
  { stdio: "inherit" },
);

execFileSync(
  "mongosh",
  [
    process.env.MONGODB_URI,
    "--quiet",
    "--file",
    "database/migrations/019_subscription_entitlement_indexes.js",
  ],
  { stdio: "inherit" },
);

execFileSync(
  "mongosh",
  [
    process.env.MONGODB_URI,
    "--quiet",
    "--file",
    "database/migrations/020_runtime_visual_plans.js",
  ],
  { stdio: "inherit" },
);
