import { expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import {
  evaluateVideoReadiness,
  videoTaskRows,
} from "../scripts/lib/video-readiness.mjs";
import { videoPolicyFromEnv } from "../packages/video/src/job-policy.js";
import { VideoJobs } from "../packages/video/src/jobs.js";
import { MemoryVideoLedger } from "../packages/video/src/job-ledger.js";
import { MemoryVideoJobData } from "../packages/video/src/job-data.js";

function completeEvidence() {
  const candidateHash = "a".repeat(64),
    now = Date.now();
  return {
    candidateHash,
    now,
    cohortLimit: 10,
    globalMonthlyLimit: 120,
    tasks: Array.from(
      { length: 6 },
      (_, i) =>
        `| VID-0${i + 1} | Test task | P1 | M | deps | IMPLEMENTATION_COMPLETE | Fixture | APPROVED | QA_PASSED |`,
    ).join("\n"),
    core: { decision: "go" },
    tests: { success: true, numPassedTests: 60, numFailedTests: 0 },
    quality: { automaticHindiHinglishGate: "PASSED" },
    validation: { candidateHash, checksPassed: true, buildPassed: true },
    testsVerified: true,
    speech: {
      success: true,
      actualLocalWhisper: true,
      paidProvidersDisabled: true,
      reviewRequired: true,
      audioEnvelopeCorrelation: 0.99,
    },
    verifiedArtifacts: [30, 45, 60],
    matrix: {
      recordedAt: new Date(now).toISOString(),
      providerConfiguration: {
        geminiEnabled: false,
        paidApiKeysPresent: false,
      },
      cases: [30, 45, 60].map((seconds) => ({
        seconds,
        success: true,
        frameCount: seconds * 30,
        width: 720,
        height: 1280,
        videoCodec: "h264",
        audioCodec: "aac",
        decodedAudioSeconds: seconds + 0.03,
        templatesChecked: 5,
        maxPreviewError: 2,
        peakRssBytes: 200 * 1024 ** 2,
        peakDiskBytes: 100 * 1024 ** 2,
        wallSeconds: 40,
        restoredCopyVerified: true,
      })),
    },
    approvals: {
      candidateHash,
      ...Object.fromEntries(
        [
          "product",
          "engineering",
          "browserDevice",
          "regionalCaptions",
          "audioVideoSync",
          "coordinatedRestore",
        ].map((name) => [
          name,
          {
            status: "approved",
            reviewer: "Test fixture only",
            reviewedAt: new Date(now).toISOString(),
            evidenceVerified: true,
            languages: ["hi", "hinglish"],
          },
        ]),
      ),
    },
  };
}
it("evaluates complete simulated evidence; does not write or grant real approvals", () => {
  expect(evaluateVideoReadiness(completeEvidence()).decision).toBe("go");
});
it.each([
  "product",
  "engineering",
  "browserDevice",
  "regionalCaptions",
  "audioVideoSync",
  "coordinatedRestore",
])("blocks absent %s approval even when technical tests pass", (name) => {
  const input = completeEvidence();
  delete input.approvals[name];
  const report = evaluateVideoReadiness(input);
  expect(report.decision).toBe("no-go");
  expect(report.blockers.some((item) => item.startsWith(`${name}:`))).toBe(
    true,
  );
});
it("blocks stale approvals, failed language quality, absent matrix duration and corrupt media", () => {
  const input = completeEvidence();
  input.approvals.candidateHash = "b".repeat(64);
  input.quality.automaticHindiHinglishGate = "NOT_PASSED";
  input.matrix.cases = input.matrix.cases.filter((item) => item.seconds !== 45);
  input.verifiedArtifacts = [];
  const report = evaluateVideoReadiness(input);
  expect(report.decision).toBe("no-go");
  expect(report.blockers).toContain("45s: verified MP4 matrix case missing");
  expect(
    report.blockers.some((value) => value.startsWith("Automatic Hindi")),
  ).toBe(true);
});
it("blocks failed tests, oversized resource use, old evidence and missing existing release gates", () => {
  const input = completeEvidence();
  input.tests.success = false;
  input.core.decision = "no-go";
  input.matrix.recordedAt = "2020-01-01T00:00:00.000Z";
  input.matrix.cases[0].peakDiskBytes = 300 * 1024 ** 2;
  const report = evaluateVideoReadiness(input);
  expect(report.decision).toBe("no-go");
  expect(
    report.blockers.some((value) => value.includes("resource capacity")),
  ).toBe(true);
  expect(report.blockers.some((value) => value.includes("seven days"))).toBe(
    true,
  );
});
it("parses both video and existing wider tracker rows without accepting pending QA", () => {
  const row =
    "| 1 | Phase | VID-01 | title | P1 | M | deps | IMPLEMENTATION_COMPLETE | owner | APPROVED | Pending |";
  expect(videoTaskRows(row).get("VID-01")?.qa).toBe("Pending");
});
it("requires production invitations and accepts configured export allowances", () => {
  const base = { NODE_ENV: "production", VIDEO_JOBS_ENABLED: "true" };
  expect(() => videoPolicyFromEnv(base)).toThrow("invitations");
  expect(
    videoPolicyFromEnv({
      ...base,
      VIDEO_PILOT_CREATOR_IDS: randomUUID(),
      VIDEO_MONTHLY_EXPORT_LIMIT: "60",
      VIDEO_GLOBAL_MONTHLY_LIMIT: "120",
    }),
  ).toMatchObject({ monthlyLimit: 60, globalMonthlyLimit: 120 });
  expect(
    videoPolicyFromEnv({ ...base, VIDEO_PILOT_CREATOR_IDS: randomUUID() })
      .allowedCreatorIds,
  ).toHaveLength(1);
});
it("enforces invitation admission in the service, before storage writes, while preserving old owner status reads", async () => {
  const owner = randomUUID(),
    other = randomUUID(),
    ledger = new MemoryVideoLedger();
  const storage = {
    put: async () => {
      throw new Error("Must not write");
    },
    read: async () => Buffer.alloc(0),
    remove: async () => undefined,
    files: async () => [],
    capacity: async () => ({ available: 1024 ** 4, stored: 0 }),
  };
  const jobs = new VideoJobs(
    ledger,
    new MemoryVideoJobData(),
    storage,
    { add: async () => undefined },
    { allowedCreatorIds: [owner] },
  );
  expect(jobs.canCreate(owner)).toBe(true);
  expect(jobs.canCreate(other)).toBe(false);
  await expect(
    jobs.stageNarration(
      other,
      randomUUID(),
      1,
      "invite-request",
      Buffer.alloc(0),
      "audio/wav",
    ),
  ).rejects.toMatchObject({ code: "disabled" });
  expect((await jobs.allowance(owner)).available).toBe(60);
  await expect(jobs.allowance(other)).rejects.toMatchObject({
    code: "disabled",
  });
  expect((await ledger.snapshot()).jobs).toHaveLength(0);
});
