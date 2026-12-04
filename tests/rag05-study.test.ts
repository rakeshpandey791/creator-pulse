import { describe, expect, it } from "vitest";
import { summarizeStudy } from "../scripts/rag05-study.mjs";

function plan(kind = "creator_study") {
  const sequences = [
    [
      ["current", "A"],
      ["sourced", "B"],
    ],
    [
      ["sourced", "A"],
      ["current", "B"],
    ],
    [
      ["current", "B"],
      ["sourced", "A"],
    ],
    [
      ["sourced", "B"],
      ["current", "A"],
    ],
  ];
  return {
    kind,
    maxAddedProviderMicrousdPerAttempt: 20,
    participants: Array.from({ length: 8 }, (_, index) => ({
      code: `synthetic-private-${index}`,
      consented: true,
      attempts: sequences[index % 4]!.map(([arm, brief]) => ({
        arm,
        brief,
        outcome: "record_ready",
        reason: null as string | null,
        coverageCase: index === 0 ? "sparse" : "supported",
        settingsKey: "matched-default",
        seconds: arm === "current" ? 100 : 80,
        edits: 1,
        credits: 3,
        generationMs: 3000,
        providerCostMicrousd: arm === "current" ? 20 : 40,
        retrievalMs: arm === "sourced" ? 2000 : null,
        externalRetrievalCostMicrousd: 0,
        verifiedClaims: arm === "sourced" ? 1 : 0,
        auditedVerifiedClaims: arm === "sourced" ? 1 : 0,
        unsupportedVerifiedClaims: 0,
        auditedMaterialClaims: 1,
        unsupportedMaterialClaims: 0,
      })),
    })),
  };
}

describe("RAG-05 aggregate decision report", () => {
  it("keeps an empty study and a threshold-passing rehearsal on hold", () => {
    const empty = summarizeStudy({ kind: "creator_study", participants: [] });
    expect(empty).toMatchObject({
      decision: "hold",
      participants: 0,
      completePairs: 0,
      paired: {
        currentSeconds: null,
        sourcedSeconds: null,
        timeReduction: null,
      },
      citations: { countsComplete: false },
    });
    expect(summarizeStudy(plan("rehearsal"))).toMatchObject({
      decision: "hold",
      gateChecks: { creatorData: false, timeReduction: true },
    });
  });

  it("applies the proposed thresholds at their boundary and only reports aggregates", () => {
    const report = summarizeStudy(plan());
    expect(report).toMatchObject({
      decision: "ready_for_rollout_review",
      participants: 8,
      completePairs: 8,
      paired: { currentSeconds: 100, sourcedSeconds: 80, timeReduction: 0.2 },
      citations: { verified: 8, audited: 8, unsupportedVerified: 0 },
      operations: { retrievalP95Ms: 2000, addedProviderMicrousdPerAttempt: 20 },
    });
    expect(JSON.stringify(report)).not.toMatch(
      /synthetic-private-|matched-default/,
    );
  });

  it("counts incomplete and unattempted sessions in completion while using completed pairs for medians", () => {
    const study = plan();
    const first = study.participants[0]!.attempts[1]!;
    Object.assign(first, {
      outcome: "incomplete",
      reason: "source_gap",
      seconds: 500,
    });
    const second = study.participants[1]!.attempts[0]!;
    Object.assign(second, {
      outcome: "not_attempted",
      reason: "not_scheduled",
    });
    expect(summarizeStudy(study)).toMatchObject({
      decision: "hold",
      completePairs: 6,
      paired: { sourcedSeconds: 80 },
      arms: {
        sourced: {
          assigned: 8,
          complete: 6,
          incomplete: 1,
          notAttempted: 1,
          completionRate: 0.75,
          medianIncompleteSeconds: 500,
          incompleteReasons: { source_gap: 1, not_scheduled: 1 },
        },
      },
      gateChecks: { completion: false },
    });
  });

  it("holds on an unsupported citation, missing spend, mismatched settings or pending audit", () => {
    const study = plan();
    const sourced = study.participants[0]!.attempts[1]!;
    Object.assign(sourced, {
      unsupportedVerifiedClaims: 1,
      providerCostMicrousd: null,
    });
    study.participants[1]!.attempts[0]!.settingsKey = "different-config";
    expect(summarizeStudy(study)).toMatchObject({
      decision: "hold",
      gateChecks: {
        verifiedClaims: false,
        providerBudget: false,
        matchedSettings: false,
      },
    });
    sourced.unsupportedVerifiedClaims = 0;
    sourced.auditedVerifiedClaims = 0;
    expect(summarizeStudy(study).gateChecks.verifiedClaims).toBe(false);
  });

  it("rejects duplicate records, absent consent, and impossible audit counts without echoing identities", () => {
    const absentConsent = plan();
    absentConsent.participants[0]!.consented = false;
    expect(() => summarizeStudy(absentConsent)).toThrow("row 1");
    const duplicate = plan();
    duplicate.participants[1]!.code = duplicate.participants[0]!.code;
    expect(() => summarizeStudy(duplicate)).toThrow("row 2");
    const impossible = plan();
    impossible.participants[0]!.attempts[1]!.auditedVerifiedClaims = 2;
    expect(() => summarizeStudy(impossible)).toThrow(
      "Invalid attempt metrics at row 1",
    );
  });
});
