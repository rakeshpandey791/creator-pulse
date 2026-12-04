import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { videoCandidateHash } from "./lib/video-candidate.mjs";
mkdirSync(".ci-artifacts/vid12", { recursive: true });
const candidateHash = videoCandidateHash(),
  result = {
    candidateHash,
    recordedAt: new Date().toISOString(),
    checksPassed: false,
    buildPassed: false,
    testsSha256: null,
  };
for (const [command, key] of [
  ["check", "checksPassed"],
  ["build", "buildPassed"],
]) {
  const r = spawnSync("npm", ["run", command], {
    encoding: "utf8",
    maxBuffer: 32 * 1024 ** 2,
    env: {
      ...process.env,
      VID07_TEST_REPORT: ".ci-artifacts/vid12/tests.json",
    },
  });
  writeFileSync(
    `.ci-artifacts/vid12/${command}.log`,
    (r.stdout ?? "") + (r.stderr ?? ""),
  );
  result[key] = r.status === 0;
  if (r.status !== 0) {
    process.exitCode = 1;
    break;
  }
}
if (videoCandidateHash() !== candidateHash) {
  result.checksPassed = false;
  process.exitCode = 1;
}
try {
  result.testsSha256 = createHash("sha256")
    .update(readFileSync(".ci-artifacts/vid12/tests.json"))
    .digest("hex");
} catch {
  process.exitCode = 1;
}
writeFileSync(
  ".ci-artifacts/vid12/validation.json",
  JSON.stringify(result, null, 2) + "\n",
);
console.log(JSON.stringify(result));
