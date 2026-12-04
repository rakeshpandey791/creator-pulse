import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, resolve, relative } from "node:path";
import { evaluateVideoReadiness } from "./lib/video-readiness.mjs";
import { videoCandidateHash } from "./lib/video-candidate.mjs";

const root = process.cwd(),
  out = resolve(".ci-artifacts/vid07");
const candidateHash = videoCandidateHash();
function json(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}
const matrix = json(join(out, "matrix.json")),
  approvals = json("docs/release/video-pilot-approvals.json");
const upgradeValidationCandidate = json(".ci-artifacts/vid12/validation.json");
const useUpgradeValidation =
  upgradeValidationCandidate?.candidateHash === candidateHash;
const validation = useUpgradeValidation
  ? upgradeValidationCandidate
  : json(join(out, "validation.json"));
const testReportPath = useUpgradeValidation
  ? resolve(".ci-artifacts/vid12/tests.json")
  : join(out, "tests.json");
let testsVerified = false;
try {
  testsVerified =
    createHash("sha256").update(readFileSync(testReportPath)).digest("hex") ===
    validation?.testsSha256;
} catch {
  /* Missing validation is a no-go. */
}
const verifiedArtifacts = [];
for (const item of matrix?.cases ?? []) {
  try {
    const path = resolve(out, item.artifact);
    const rel = relative(out, path);
    if (rel.startsWith("..") || !rel) continue;
    const digest = createHash("sha256")
      .update(readFileSync(path))
      .digest("hex");
    const restored = createHash("sha256")
      .update(readFileSync(join(out, String(item.seconds), "restored.mp4")))
      .digest("hex");
    if (digest === item.sha256 && restored === digest)
      verifiedArtifacts.push(item.seconds);
  } catch {
    /* Missing/corrupt artifacts are an explicit no-go. */
  }
}
if (approvals)
  for (const name of [
    "product",
    "engineering",
    "browserDevice",
    "regionalCaptions",
    "audioVideoSync",
    "coordinatedRestore",
    "renderedQuality",
    "generatedNarration",
  ]) {
    const value = approvals[name];
    if (!value) continue;
    value.evidenceVerified = false;
    if (
      typeof value.evidencePath !== "string" ||
      !value.evidencePath ||
      typeof value.evidenceSha256 !== "string"
    )
      continue;
    const path = resolve(root, value.evidencePath);
    if (relative(root, path).startsWith("..")) continue;
    try {
      value.evidenceVerified =
        createHash("sha256").update(readFileSync(path)).digest("hex") ===
        value.evidenceSha256;
    } catch {
      /* Missing reviews cannot approve launch. */
    }
  }
const upgradeRoot = resolve(".ci-artifacts/vid12");
const upgradeMatrix = json(join(upgradeRoot, "matrix.json"));
const upgradeValidation = json(join(upgradeRoot, "validation.json"));
const upgradeVerified = [];
for (const c of upgradeMatrix?.cases ?? []) {
  try {
    const path = resolve(upgradeRoot, c.artifact),
      rel = relative(upgradeRoot, path);
    if (!rel || rel.startsWith("..")) continue;
    const original = createHash("sha256")
      .update(readFileSync(path))
      .digest("hex");
    const restored = createHash("sha256")
      .update(readFileSync(path.replace(/\.mp4$/u, "-restored.mp4")))
      .digest("hex");
    if (original === c.sha256 && restored === original)
      upgradeVerified.push(`${c.source}-${c.seconds}`);
  } catch {
    /* Retained artifacts are required, not just success flags. */
  }
}
let upgradeTestsVerified = false;
try {
  upgradeTestsVerified =
    createHash("sha256")
      .update(readFileSync(join(upgradeRoot, "tests.json")))
      .digest("hex") === upgradeValidation?.testsSha256;
} catch {
  /* Missing test evidence is no-go. */
}
const speechIndex = json("docs/release/video-upgrade-speech.json");
const speechCoverage = [];
if (speechIndex?.candidateHash === candidateHash)
  for (const item of speechIndex.cases ?? []) {
    try {
      const path = resolve(root, item.evidencePath),
        rel = relative(root, path);
      if (!rel || rel.startsWith("..")) continue;
      const bytes = readFileSync(path);
      if (
        createHash("sha256").update(bytes).digest("hex") !== item.evidenceSha256
      )
        continue;
      const evidence = JSON.parse(bytes);
      const artifact = resolve(root, evidence.artifact),
        artifactRel = relative(root, artifact);
      if (!artifactRel || artifactRel.startsWith("..")) continue;
      const mediaVerified =
        createHash("sha256").update(readFileSync(artifact)).digest("hex") ===
        evidence.sha256;
      const measured = evidence.measuredSeconds;
      const validDuration =
        Number.isFinite(measured) &&
        measured >= 30 &&
        measured <= 60 &&
        (item.source === "ai"
          ? evidence.acceptedMeasuredDuration === true
          : Math.abs(measured - item.seconds) <= 2);
      if (
        mediaVerified &&
        validDuration &&
        evidence.targetSeconds === item.seconds &&
        evidence.synthetic === false &&
        evidence.source === item.source
      )
        speechCoverage.push({
          ...item,
          realSpeech: true,
          evidenceVerified: true,
        });
    } catch {
      /* A real-speech declaration without verified evidence cannot satisfy this gate. */
    }
  }
const report = evaluateVideoReadiness({
  upgradeRequired: true,
  upgrade: {
    matrix: upgradeMatrix,
    validation: upgradeValidation,
    testsVerified: upgradeTestsVerified,
    verifiedArtifacts: upgradeVerified,
    speech: json("docs/engineering/evidence/vid11-live.json"),
    speechCoverage,
    approvals,
    commercialLicenseVerified:
      approvals?.generatedNarration?.status === "approved" &&
      approvals?.generatedNarration?.evidenceVerified === true &&
      approvals?.generatedNarration?.commercialLicenseVerified === true,
  },
  tasks: readFileSync("docs/project/TASK.md", "utf8"),
  core: json(".ci-artifacts/rel03-readiness.json"),
  matrix,
  tests: json(testReportPath),
  validation,
  testsVerified,
  quality: json("docs/engineering/evidence/vid04-narration.json"),
  speech: json(join(out, "speech/evidence.json")),
  approvals,
  verifiedArtifacts,
  now: Date.now(),
  candidateHash,
  cohortLimit: 10,
  globalMonthlyLimit: 100,
});
mkdirSync(out, { recursive: true });
writeFileSync(
  join(out, "readiness.json"),
  JSON.stringify(report, null, 2) + "\n",
);
console.log(
  JSON.stringify({
    decision: report.decision,
    blockerCount: report.blockers.length,
    candidateHash,
    report: ".ci-artifacts/vid07/readiness.json",
  }),
);
if (report.decision !== "go") process.exitCode = 1;
