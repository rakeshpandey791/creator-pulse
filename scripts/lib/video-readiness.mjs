import { evaluateVideoUpgradeEvidence } from "./video-upgrade-readiness.mjs";
export function videoTaskRows(text) {
  const rows = new Map();
  for (const line of text.split("\n")) {
    if (!line.startsWith("|")) continue;
    const cells = line
      .split("|")
      .map((value) => value.trim())
      .filter(Boolean);
    const index = cells.findIndex((value) =>
      /^(VID|QA|REL|SEC)-\d+$/u.test(value),
    );
    if (index >= 0)
      rows.set(cells[index], {
        status: cells[index + 5],
        review: cells[index + 7],
        qa: cells[index + 8],
      });
  }
  return rows;
}
export function evaluateVideoReadiness(input) {
  const blockers = [];
  if (input.upgradeRequired)
    blockers.push(
      ...evaluateVideoUpgradeEvidence({
        ...input.upgrade,
        candidateHash: input.candidateHash,
        now: input.now,
      }).blockers,
    );
  const check = (ok, message) => {
    if (!ok) blockers.push(message);
  };
  const rows = videoTaskRows(input.tasks);
  for (const id of [
    "VID-01",
    "VID-02",
    "VID-03",
    "VID-04",
    "VID-05",
    "VID-06",
  ]) {
    const row = rows.get(id);
    check(
      row?.status === "IMPLEMENTATION_COMPLETE",
      `${id}: implementation evidence missing`,
    );
    check(
      row?.review === "APPROVED" && row?.qa === "QA_PASSED",
      `${id}: independent review/QA approval pending`,
    );
  }
  check(
    input.core?.decision === "go",
    "Existing MVP release/security/backup gates are not approved",
  );
  const matrix = input.matrix,
    cases = matrix?.cases ?? [];
  check(
    matrix?.providerConfiguration?.geminiEnabled === false &&
      matrix?.providerConfiguration?.paidApiKeysPresent === false,
    "Offline provider-disabled matrix evidence missing",
  );
  for (const seconds of [30, 45, 60]) {
    const item = cases.find((value) => value.seconds === seconds);
    check(
      item?.success === true &&
        item.frameCount === seconds * 30 &&
        item.width === 720 &&
        item.height === 1280 &&
        item.videoCodec === "h264" &&
        item.audioCodec === "aac",
      `${seconds}s: verified MP4 matrix case missing`,
    );
    check(
      item?.decodedAudioSeconds >= seconds &&
        item?.decodedAudioSeconds < seconds + 0.15,
      `${seconds}s: complete audio decode evidence missing`,
    );
    check(
      item?.templatesChecked === 5 &&
        Number.isFinite(item?.maxPreviewError) &&
        item.maxPreviewError <= 8,
      `${seconds}s: preview/export readability-layout comparison missing`,
    );
    check(
      item?.peakRssBytes > 0 &&
        item.peakRssBytes <= 1024 ** 3 &&
        item?.peakDiskBytes > 0 &&
        item.peakDiskBytes <= 256 * 1024 ** 2 &&
        item.wallSeconds > 0 &&
        item.wallSeconds <= 180,
      `${seconds}s: resource capacity evidence exceeds pilot bounds or is missing`,
    );
    check(
      item?.restoredCopyVerified === true &&
        input.verifiedArtifacts?.includes(seconds),
      `${seconds}s: retained/restored media checksum verification missing`,
    );
  }
  const age = input.now - Date.parse(matrix?.recordedAt ?? "");
  check(
    Number.isFinite(age) && age >= 0 && age <= 7 * 86400000,
    "Render matrix is missing, future-dated or older than seven days",
  );
  check(
    input.speech?.success === true &&
      input.speech.actualLocalWhisper === true &&
      input.speech.paidProvidersDisabled === true &&
      input.speech.reviewRequired === true &&
      input.speech.audioEnvelopeCorrelation >= 0.95,
    "Actual offline speech/caption/export preservation evidence missing",
  );
  check(
    input.validation?.candidateHash === input.candidateHash &&
      input.validation.checksPassed === true &&
      input.validation.buildPassed === true &&
      input.testsVerified === true,
    "Automated validation/build is not bound to this candidate and test report",
  );
  check(
    input.tests?.success === true &&
      input.tests.numPassedTests > 0 &&
      input.tests.numFailedTests === 0,
    "Current automated validation has not passed",
  );
  check(
    input.quality?.automaticHindiHinglishGate === "PASSED" ||
      (input.quality?.automaticHindiHinglishGate === "NOT_PASSED" &&
        input.approvals?.regionalCaptions?.mode === "manual_review_only" &&
        input.approvals?.regionalCaptions?.status === "approved"),
    "Automatic Hindi/Hinglish accuracy is unapproved; manual-only scope needs explicit reviewed acceptance",
  );
  // Technical transcripts, synthetic controls and model confidence cannot replace human approval.
  for (const name of [
    "product",
    "engineering",
    "browserDevice",
    "regionalCaptions",
    "audioVideoSync",
    "coordinatedRestore",
  ]) {
    const approval = input.approvals?.[name];
    check(
      input.approvals?.candidateHash === input.candidateHash &&
        approval?.status === "approved" &&
        typeof approval.reviewer === "string" &&
        approval.reviewer.trim().length > 0 &&
        Number.isFinite(Date.parse(approval.reviewedAt)) &&
        approval.evidenceVerified === true,
      `${name}: candidate-bound human/operational evidence pending`,
    );
  }
  check(
    input.approvals?.regionalCaptions?.languages?.includes("hi") &&
      input.approvals?.regionalCaptions?.languages?.includes("hinglish"),
    "Hindi and genuine Hinglish native-speaker reviews are both required",
  );
  check(
    input.cohortLimit === 10 &&
      input.globalMonthlyLimit <= 100 &&
      input.globalMonthlyLimit > 0,
    "Invited cohort/global capacity policy is missing or exceeds the pilot",
  );
  return {
    version: 1,
    candidateHash: input.candidateHash,
    reviewedAt: new Date(input.now).toISOString(),
    decision: blockers.length ? "no-go" : "go",
    blockers,
    limits: {
      invitedCreators: 10,
      successfulExportsPerCreatorUtcMonth: 3,
      globalSuccessfulExportsUtcMonth: input.globalMonthlyLimit,
      workerConcurrency: 1,
      pendingJobs: 10,
      retentionDays: 7,
      storageBytes: 4 * 1024 ** 3,
      workspaceReservationBytes: 256 * 1024 ** 2,
      minFreeBytes: 512 * 1024 ** 2,
    },
    notes: [
      "This report does not enable video processing, invite creators, activate billing or waive existing release gates.",
      "Synthetic tone fixtures check composition/timing bounds, not speech accuracy or semantic caption synchronization.",
    ],
  };
}
