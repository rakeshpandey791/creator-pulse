import { readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
function files(path) {
  return readdirSync(path, { withFileTypes: true }).flatMap((entry) => {
    const child = join(path, entry.name);
    return entry.isDirectory()
      ? files(child)
      : /\.(ts|tsx|css|json|sh|mjs|js)$/u.test(entry.name)
        ? [child]
        : [];
  });
}
export function videoCandidateHash() {
  const hash = createHash("sha256");
  for (const file of [
    ...files("apps/api/src"),
    ...files("apps/worker/src"),
    ...files("apps/web/components"),
    ...files("apps/web/app"),
    ...files("apps/web/lib"),
    ...files("packages/video/src"),
    ...files("packages/contracts/src"),
    ...files("scripts/lib"),
    ...files("database/migrations"),
    ...files("tests/fixtures"),
    "scripts/vid12-matrix.ts",
    "scripts/vid12-validate.mjs",
    "package.json",
    "scripts/video-readiness.mjs",
    "scripts/vid07-validate.mjs",
    "scripts/vid07-matrix.mjs",
    "scripts/vid07-speech.ts",
    "scripts/vid03-smoke.ts",
    "Dockerfile",
    "docker-compose.yml",
    ".env.example",
    "package-lock.json",
    "docs/product/VIDEO_PILOT.md",
  ].sort())
    hash.update(file).update("\0").update(readFileSync(file));
  return hash.digest("hex");
}
