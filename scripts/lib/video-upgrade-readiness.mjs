/** VID-12 evidence extends the existing pilot gate; synthetic controls cannot approve speech quality. */
export function evaluateVideoUpgradeEvidence(input) {
  const blockers = [],
    check = (ok, message) => {
      if (!ok) blockers.push(message);
    };
  const matrix = input.matrix;
  check(
    matrix?.candidateHash === input.candidateHash,
    "VID-12: render matrix is missing or belongs to another candidate",
  );
  const age = input.now - Date.parse(matrix?.recordedAt ?? "");
  check(
    Number.isFinite(age) && age >= 0 && age <= 7 * 86400000,
    "VID-12: matrix evidence is stale or future-dated",
  );
  for (const source of ["creator", "ai_fixture"])
    for (const seconds of [30, 45, 60]) {
      const c = matrix?.cases?.find(
        (c) => c.source === source && c.seconds === seconds,
      );
      check(
        c?.success === true &&
          c.width === 720 &&
          c.height === 1280 &&
          c.frameCount === seconds * 30 &&
          c.videoCodec === "h264" &&
          c.audioCodec === "aac" &&
          c.decodedAudioSeconds >= seconds &&
          c.decodedAudioSeconds < seconds + 0.15 &&
          c.compositionParity === true &&
          Number.isFinite(c.maxPreviewError) &&
          c.maxPreviewError <= 5 &&
          c.restoredCopyVerified === true &&
          input.verifiedArtifacts?.includes(`${source}-${seconds}`),
        `VID-12: ${source} ${seconds}s technical render evidence missing or unverified`,
      );
    }
  for (const topic of ["fitness", "food", "education", "finance"])
    check(
      matrix?.cases?.some((c) => c.topic === topic && c.success === true),
      `VID-12: ${topic} visual coverage missing`,
    );
  check(
    input.validation?.candidateHash === input.candidateHash &&
      input.validation?.checksPassed === true &&
      input.validation?.buildPassed === true &&
      input.testsVerified === true,
    "VID-12: current regression/build evidence is missing or unbound",
  );
  check(
    input.speech?.liveProviderRequests > 0 &&
      input.speech?.status === "ready" &&
      input.speech?.timing === "provider_characters",
    "VID-12: real generated-speech processing evidence missing",
  );
  for (const source of ["creator", "ai"])
    for (const seconds of [30, 45, 60])
      check(
        input.speechCoverage?.some(
          (c) =>
            c.source === source &&
            c.seconds === seconds &&
            c.realSpeech === true &&
            c.evidenceVerified === true,
        ),
        `VID-12: real ${source} speech at ${seconds}s has not been verified (synthetic controls do not count)`,
      );
  for (const name of ["renderedQuality", "generatedNarration"]) {
    const a = input.approvals?.[name];
    check(
      input.approvals?.candidateHash === input.candidateHash &&
        a?.status === "approved" &&
        typeof a.reviewer === "string" &&
        a.reviewer.trim().length > 0 &&
        Number.isFinite(Date.parse(a.reviewedAt)) &&
        a.evidenceVerified === true,
      `VID-12: ${name} independent review pending`,
    );
  }
  check(
    input.approvals?.generatedNarration?.languages?.includes("hi") &&
      input.approvals?.generatedNarration?.languages?.includes("hinglish"),
    "VID-12: native Hindi and Hinglish pronunciation/caption-sync approval pending",
  );
  check(
    input.commercialLicenseVerified === true,
    "VID-12: generated narration has no verified commercial license; non-commercial local testing only",
  );
  return { decision: blockers.length ? "no-go" : "go", blockers };
}
