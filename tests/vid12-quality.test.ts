import { expect, it } from "vitest";
import { SvgFfmpegVideoRenderer } from "@creator-pulse/video";
import { sceneAsset } from "@creator-pulse/video/motion";
import { evaluateVideoUpgradeEvidence } from "../scripts/lib/video-upgrade-readiness.mjs";
import { VID12_CASES, integratedVideoFixture } from "./fixtures/vid12.js";
function complete() {
  const candidateHash = "a".repeat(64),
    now = Date.now();
  const approval = {
    status: "approved",
    reviewer: "Fixture reviewer",
    reviewedAt: new Date(now).toISOString(),
    evidenceVerified: true,
  };
  return {
    candidateHash,
    now,
    matrix: {
      candidateHash,
      recordedAt: new Date(now).toISOString(),
      cases: VID12_CASES.map((c) => ({
        ...c,
        success: true,
        width: 720,
        height: 1280,
        frameCount: c.seconds * 30,
        videoCodec: "h264",
        audioCodec: "aac",
        decodedAudioSeconds: c.seconds + 0.02,
        compositionParity: true,
        maxPreviewError: 2,
        restoredCopyVerified: true,
      })),
    },
    verifiedArtifacts: VID12_CASES.map((c) => `${c.source}-${c.seconds}`),
    validation: { candidateHash, checksPassed: true, buildPassed: true },
    testsVerified: true,
    speech: {
      liveProviderRequests: 1,
      status: "ready",
      timing: "provider_characters",
    },
    speechCoverage: ["creator", "ai"].flatMap((source) =>
      [30, 45, 60].map((seconds) => ({
        source,
        seconds,
        realSpeech: true,
        evidenceVerified: true,
      })),
    ),
    approvals: {
      candidateHash,
      renderedQuality: { ...approval },
      generatedNarration: { ...approval, languages: ["hi", "hinglish"] },
    },
    commercialLicenseVerified: true,
  };
}
it("accepts complete candidate-bound upgrade evidence only as an addition to the existing pilot gates", () => {
  expect(evaluateVideoUpgradeEvidence(complete())).toEqual({
    decision: "go",
    blockers: [],
  });
});
it("synthetic render success never substitutes for real speech, native-speaker review or commercial rights", () => {
  const f = complete();
  f.speechCoverage = [];
  f.approvals.generatedNarration.status = "pending";
  f.commercialLicenseVerified = false;
  const r = evaluateVideoUpgradeEvidence(f);
  expect(r.decision).toBe("no-go");
  expect(r.blockers.filter((b) => b.includes("real "))).toHaveLength(6);
  expect(r.blockers.some((b) => b.includes("commercial"))).toBe(true);
  expect(r.blockers.some((b) => b.includes("independent review"))).toBe(true);
});
it("rejects missing, stale or different-candidate matrix and unverified artifacts", () => {
  const f = complete();
  f.matrix.recordedAt = new Date(f.now - 8 * 86400000).toISOString();
  f.matrix.candidateHash = "b".repeat(64);
  f.verifiedArtifacts = [];
  expect(
    evaluateVideoUpgradeEvidence(f).blockers.length,
  ).toBeGreaterThanOrEqual(8);
});
it("requires every topic, duration and voice path and current build/test binding", () => {
  const f = complete();
  f.matrix.cases = f.matrix.cases.filter((c) => c.topic !== "finance");
  f.validation.buildPassed = false;
  f.testsVerified = false;
  const r = evaluateVideoUpgradeEvidence(f);
  expect(r.blockers.some((b) => b.includes("finance"))).toBe(true);
  expect(r.blockers.some((b) => b.includes("ai_fixture 30s"))).toBe(true);
  expect(r.blockers.some((b) => b.includes("regression/build"))).toBe(true);
});
it("rejects decoded truncation, preview mismatch, unverified restoration and incomplete language review", () => {
  const f = complete();
  f.matrix.cases[0]!.decodedAudioSeconds = 29;
  f.matrix.cases[1]!.maxPreviewError = 10;
  f.matrix.cases[2]!.restoredCopyVerified = false;
  f.approvals.generatedNarration.languages = ["hi"];
  const r = evaluateVideoUpgradeEvidence(f);
  expect(r.decision).toBe("no-go");
  expect(r.blockers.length).toBe(4);
});
it("renders all four topic controls with grounded visuals, complete timelines and no paid provider dependency", async () => {
  const renderer = new SvgFfmpegVideoRenderer({
    ffmpeg: "/unused",
    ffprobe: "/unused",
    encoder: "libopenh264",
  });
  for (const c of VID12_CASES) {
    const { manifest } = integratedVideoFixture(c);
    expect(manifest.project.scenes.at(-1)?.end).toBe(c.seconds);
    expect(manifest.project.storyboard!.beats.map((b) => b.assetKey)).toEqual([
      ...c.assets,
    ]);
    expect(
      manifest.project.scenes.map((s) => sceneAsset(manifest.project, s)),
    ).toEqual([...c.assets]);
    for (const scene of manifest.project.scenes)
      expect(
        (await renderer.preview(manifest, scene.start + 1)).length,
      ).toBeGreaterThan(1000);
  }
});
