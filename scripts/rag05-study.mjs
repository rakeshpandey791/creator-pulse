import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ARMS = ["current", "sourced"];
const BRIEFS = ["A", "B"];
const COVERAGE = ["supported", "sparse", "conflicting"];
const SEQUENCES = [
  "current A / sourced B",
  "sourced A / current B",
  "current B / sourced A",
  "sourced B / current A",
];
const OUTCOMES = ["record_ready", "incomplete", "not_attempted"];
const REASONS = [
  "source_gap",
  "provider_error",
  "time_limit",
  "creator_declined",
  "interruption",
  "not_scheduled",
  "other",
];
const numberFields = [
  "seconds",
  "edits",
  "credits",
  "providerCostMicrousd",
  "retrievalMs",
  "generationMs",
  "externalRetrievalCostMicrousd",
  "verifiedClaims",
  "auditedVerifiedClaims",
  "unsupportedVerifiedClaims",
  "auditedMaterialClaims",
  "unsupportedMaterialClaims",
];

const sum = (values) => values.reduce((total, value) => total + value, 0);
const average = (values) =>
  values.length ? sum(values) / values.length : null;
const measured = (rows, key) =>
  rows.map((row) => row[key]).filter(Number.isFinite);

function median(values) {
  if (!values.length) return null;
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

function p95(values) {
  return values.length
    ? values.toSorted((a, b) => a - b)[Math.ceil(0.95 * values.length) - 1]
    : null;
}

function validateStudy(study) {
  if (
    !["creator_study", "rehearsal"].includes(study?.kind) ||
    !Array.isArray(study.participants)
  )
    throw new Error("Expected a study kind and a participants array.");
  const budget = study.maxAddedProviderMicrousdPerAttempt;
  if (budget != null && (!Number.isSafeInteger(budget) || budget < 0))
    throw new Error(
      "The provider budget must be null or non-negative integer microdollars.",
    );
  const codes = new Set();
  for (const [index, participant] of study.participants.entries()) {
    if (
      !participant ||
      typeof participant.code !== "string" ||
      !participant.code.trim() ||
      codes.has(participant.code) ||
      participant.consented !== true ||
      !Array.isArray(participant.attempts) ||
      participant.attempts.length !== 2
    )
      throw new Error(
        `Invalid consent, participant code or attempt count at row ${index + 1}.`,
      );
    codes.add(participant.code);
    const sequence = participant.attempts
      .map((attempt) => `${attempt?.arm} ${attempt?.brief}`)
      .join(" / ");
    if (!SEQUENCES.includes(sequence))
      throw new Error(`Invalid arm or brief order at row ${index + 1}.`);
    for (const attempt of participant.attempts) {
      if (
        !ARMS.includes(attempt.arm) ||
        !BRIEFS.includes(attempt.brief) ||
        !OUTCOMES.includes(attempt.outcome) ||
        !COVERAGE.includes(attempt.coverageCase) ||
        typeof attempt.settingsKey !== "string" ||
        !attempt.settingsKey.trim() ||
        numberFields.some(
          (field) =>
            attempt[field] != null &&
            (!Number.isSafeInteger(attempt[field]) || attempt[field] < 0),
        ) ||
        (attempt.outcome === "record_ready" &&
          (!(attempt.seconds > 0) || attempt.edits == null)) ||
        (attempt.outcome === "incomplete" && attempt.seconds == null) ||
        (attempt.outcome !== "record_ready" &&
          !REASONS.includes(attempt.reason)) ||
        (attempt.auditedVerifiedClaims ?? 0) > (attempt.verifiedClaims ?? 0) ||
        (attempt.unsupportedVerifiedClaims ?? 0) >
          (attempt.auditedVerifiedClaims ?? 0) ||
        (attempt.unsupportedMaterialClaims ?? 0) >
          (attempt.auditedMaterialClaims ?? 0)
      )
        throw new Error(`Invalid attempt metrics at row ${index + 1}.`);
    }
  }
}

export function summarizeStudy(study) {
  validateStudy(study);
  const participants = study.participants;
  const rows = participants.flatMap(({ attempts }) => attempts);
  const matched = participants
    .filter(
      ({ attempts: [first, second] }) =>
        first.settingsKey === second.settingsKey,
    )
    .map(({ attempts }) => [
      attempts.find(({ arm }) => arm === "current"),
      attempts.find(({ arm }) => arm === "sourced"),
    ]);
  const pairs = matched.filter((pair) =>
    pair.every(({ outcome }) => outcome === "record_ready"),
  );
  const pairedCurrent = pairs.map(([current]) => current);
  const pairedSourced = pairs.map(([, sourced]) => sourced);
  const currentSeconds = median(measured(pairedCurrent, "seconds"));
  const sourcedSeconds = median(measured(pairedSourced, "seconds"));
  const timeReduction = currentSeconds
    ? (currentSeconds - sourcedSeconds) / currentSeconds
    : null;
  const currentEdits = median(measured(pairedCurrent, "edits"));
  const sourcedEdits = median(measured(pairedSourced, "edits"));
  const pairedCredits = pairs.filter((pair) =>
    pair.every(({ credits }) => credits != null),
  );
  const summary = Object.fromEntries(
    ARMS.map((arm) => {
      const assigned = rows.filter((row) => row.arm === arm);
      const attempted = assigned.filter(
        ({ outcome }) => outcome !== "not_attempted",
      );
      const complete = assigned.filter(
        ({ outcome }) => outcome === "record_ready",
      ).length;
      const costs = measured(attempted, "providerCostMicrousd");
      const incompleteReasons = assigned
        .filter(({ outcome }) => outcome !== "record_ready")
        .map(({ reason }) => reason);
      return [
        arm,
        {
          assigned: assigned.length,
          complete,
          incomplete: attempted.length - complete,
          notAttempted: assigned.length - attempted.length,
          completionRate: assigned.length ? complete / assigned.length : null,
          medianIncompleteSeconds: median(
            measured(
              attempted.filter(({ outcome }) => outcome === "incomplete"),
              "seconds",
            ),
          ),
          incompleteReasons: Object.fromEntries(
            REASONS.filter((reason) => incompleteReasons.includes(reason)).map(
              (reason) => [
                reason,
                incompleteReasons.filter((value) => value === reason).length,
              ],
            ),
          ),
          generationP95Ms: p95(measured(attempted, "generationMs")),
          costSamples: costs.length,
          averageProviderMicrousdPerAttempt:
            costs.length === attempted.length ? average(costs) : null,
          auditedMaterialClaims: sum(
            measured(attempted, "auditedMaterialClaims"),
          ),
          unsupportedMaterialClaims: sum(
            measured(attempted, "unsupportedMaterialClaims"),
          ),
        },
      ];
    }),
  );
  const sourced = rows.filter(
    ({ arm, outcome }) => arm === "sourced" && outcome !== "not_attempted",
  );
  const sourcedCoverage = Object.fromEntries(
    COVERAGE.map((kind) => [
      kind,
      sourced.filter(({ coverageCase }) => coverageCase === kind).length,
    ]),
  );
  const order = Object.fromEntries(
    SEQUENCES.map((sequence) => [
      sequence,
      participants.filter(
        ({ attempts }) =>
          attempts.map(({ arm, brief }) => `${arm} ${brief}`).join(" / ") ===
          sequence,
      ).length,
    ]),
  );
  const verified = sum(measured(sourced, "verifiedClaims"));
  const audited = sum(measured(sourced, "auditedVerifiedClaims"));
  const unsupportedVerified = sum(
    measured(sourced, "unsupportedVerifiedClaims"),
  );
  const citationCountsComplete =
    sourced.length > 0 &&
    sourced.every((row) =>
      [
        "verifiedClaims",
        "auditedVerifiedClaims",
        "unsupportedVerifiedClaims",
      ].every((key) => Number.isFinite(row[key])),
    );
  const retrievalTimes = measured(sourced, "retrievalMs");
  const retrievalP95Ms = p95(retrievalTimes);
  const externalRetrievalCosts = measured(
    sourced,
    "externalRetrievalCostMicrousd",
  );
  const costsKnown = ARMS.every(
    (arm) => summary[arm].averageProviderMicrousdPerAttempt !== null,
  );
  const addedProviderMicrousdPerAttempt = costsKnown
    ? summary.sourced.averageProviderMicrousdPerAttempt -
      summary.current.averageProviderMicrousdPerAttempt
    : null;
  const gateChecks = {
    creatorData: study.kind === "creator_study" && participants.length > 0,
    cohortSize: participants.length >= 8 && participants.length <= 12,
    matchedSettings:
      matched.length === participants.length && participants.length > 0,
    counterbalancedOrder:
      Object.values(order).every((count) => count > 0) &&
      Math.max(...Object.values(order)) - Math.min(...Object.values(order)) <=
        1,
    coverageMix:
      sourcedCoverage.supported > 0 &&
      sourcedCoverage.sparse + sourcedCoverage.conflicting > 0,
    timeReduction: timeReduction !== null && timeReduction >= 0.2,
    edits: currentEdits !== null && sourcedEdits <= currentEdits,
    completion:
      summary.current.completionRate !== null &&
      summary.sourced.completionRate >= summary.current.completionRate,
    verifiedClaims:
      citationCountsComplete &&
      verified > 0 &&
      audited === verified &&
      unsupportedVerified === 0,
    retrievalLatency: retrievalP95Ms !== null && retrievalP95Ms <= 2000,
    creatorCredits:
      pairedCredits.length > 0 &&
      pairedCredits.length === pairs.length &&
      pairedCredits.every(
        ([current, sourced]) => sourced.credits <= current.credits,
      ),
    externalRetrievalSpend:
      externalRetrievalCosts.length > 0 &&
      externalRetrievalCosts.length === sourced.length &&
      sum(externalRetrievalCosts) === 0,
    providerBudget:
      study.maxAddedProviderMicrousdPerAttempt != null &&
      addedProviderMicrousdPerAttempt !== null &&
      addedProviderMicrousdPerAttempt <=
        study.maxAddedProviderMicrousdPerAttempt,
  };

  return {
    decision: Object.values(gateChecks).every(Boolean)
      ? "ready_for_rollout_review"
      : "hold",
    kind: study.kind,
    participants: participants.length,
    completePairs: pairs.length,
    order,
    sourcedCoverage,
    arms: summary,
    paired: {
      currentSeconds,
      sourcedSeconds,
      timeReduction,
      currentEdits,
      sourcedEdits,
    },
    citations: {
      verified,
      audited,
      unsupportedVerified,
      countsComplete: citationCountsComplete,
    },
    operations: {
      retrievalSamples: retrievalTimes.length,
      retrievalP95Ms,
      addedProviderMicrousdPerAttempt,
      maxAddedProviderMicrousdPerAttempt:
        study.maxAddedProviderMicrousdPerAttempt ?? null,
    },
    gateChecks,
  };
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const inputPath = process.argv[2];
  try {
    const study = inputPath
      ? JSON.parse(readFileSync(inputPath, "utf8"))
      : { kind: "creator_study", participants: [] };
    console.log(JSON.stringify(summarizeStudy(study), null, 2));
  } catch (error) {
    console.error(
      error instanceof SyntaxError ? "Invalid JSON input." : error.message,
    );
    process.exitCode = 1;
  }
}
