# VID-12 — Integrated video quality and release evidence

**Date:** 2026-11-15  
**Status:** Implementation and developer validation complete; independent QA and release sign-off pending.

## Scope

The owner requested VID-12 after VID-09–VID-11 implementation. This task adds a reproducible integrated evidence matrix and extends the existing video release checker. It does not claim independent review, activate commercial narration, request new synthesis, alter customer data, or authorize browser/device testing. Existing local non-commercial testing remains available.

## Repeatable checks

`npm run vid12:matrix` creates six actual H.264/AAC exports: 30/45/60 seconds in the creator-recording path and the AI-provenance path. **All six use synthetic tone**, clearly labeled `creator`/`ai_fixture` transport controls. They exercise duration/provenance validation and rendering, not microphones, TTS pronunciation or speech recognition. Representative fitness, food, education and finance scripts include Hindi and Hinglish. Unsupported exercise depictions are not invented; grounded neutral objects/processes are used.

Every case checks 720×1280/30 fps encoding, decoded full audio length, actual scene/caption rendering, three decoded-frame comparisons with the renderer preview, exact shared vector/foreground composition parity, output checksum and restored-file-copy checksum. The restored copy is not a coordinated database/Redis/media disaster-recovery drill. Render wall time is measured, not a hosting SLA or new resource-capacity approval. Existing VID-07 capacity/restore gates still apply.

When the retained authorized VID-11 Hindi audio/alignment is available, the harness verifies its source/audio hashes and replays it through the current source-grounded storyboard, provider-timed captions and v2 renderer. It does not call ElevenLabs or spend more characters. A 32.1-second sample for a 45-second target is measured-duration evidence, not three separate 30/45/60-second real-speech trials. Pronunciation and human caption sync remain unapproved.

`npm run vid12:validate` runs the full project `check` and `build`, retains the JSON test report, and binds results to a source/configuration fingerprint and test-report hash. Candidate identity now includes relevant migration scripts, test fixtures, package commands and VID-12 harnesses. Source changes invalidate old evidence. A formatting defect in existing video job-data code was corrected without changing its behavior.

## Existing release gate extended

`npm run video:readiness` retains all prior VID-07/MVP/security/review/QA/backup restrictions and additionally requires VID-12 evidence. It verifies retained MP4/restored-copy hashes and candidate-bound test/build evidence; synthetic success cannot satisfy real-speech coverage. A current VID-12 full validation can supply shared project test/build results to the existing gate without pretending old approval records are current.

`docs/release/video-upgrade-speech.json` indexes the six real-speech cases still required for acceptance. Each case needs a JSON evidence file/checksum; that file must identify the source/target, measured 30–60-second audio, a retained MP4 and its hash, and `synthetic: false`. Creator recordings must fit their target within two seconds. AI speech requires explicit measured-duration acceptance. Candidate hashes must match. Empty/missing/corrupt entries remain no-go.

Evidence-file shape for independent QA to populate after actual recording/generation:

```json
{
  "source": "ai",
  "targetSeconds": 45,
  "measuredSeconds": 43.5,
  "acceptedMeasuredDuration": true,
  "synthetic": false,
  "artifact": ".ci-artifacts/vid12/reviewed-speech-example.mp4",
  "sha256": "SHA256_OF_THE_ACTUAL_RETAINED_FILE"
}
```

This is a format example, not a successful trial. A declaration alone is insufficient: the checker verifies referenced file hashes and still requires independent review.

The existing `video-pilot-approvals.json` now includes **renderedQuality** and **generatedNarration** review records. They remain pending. Named reviewer/date, current candidate and verified review artifact are required. Native Hindi **and** genuine Hinglish pronunciation/caption-sync approval and verified commercial narration rights are required for a commercial upgrade release. Free-generated test audio does not gain commercial rights after an account upgrade.

## Reproduction

```sh
npm run vid12:matrix
npm run vid12:validate
npm run video:readiness # expected no-go while required reviews/evidence are pending
```

Outputs remain in ignored `.ci-artifacts/vid12`. No original customer video or saved record is overwritten. These checks require the already-configured local FFmpeg/FFprobe toolchain; default hardware encoding is macOS-specific. Linux release-host performance is not inferred from this host.

## Remaining acceptance work

- Real, consented creator speech and generated speech across all requested 30/45/60-second targets; no new provider credit consumption was authorized by this task's harness.
- Independent rendered-quality review of relevance, motion, typography, caption safe areas and phone-size readability.
- Native-speaker Hindi/Hinglish pronunciation and audio/video caption-sync review; prior known caption-quality limitations remain open.
- Separately authorized browser/device QA and the coordinated MongoDB/Redis/media restore drill.
- Existing review/product/engineering approvals and a license-appropriate account before commercial narration rollout.

Local technical validation does not mark these approvals passed. See `TASK.md` for the developer task state and the readiness report for the current public/commercial no-go result.

## Final developer result

- Full `npm run check` and all workspace builds passed; **315 tests passed, two opt-in skips**. No browser tests were executed. [Candidate-bound validation](evidence/vid12-validation.json).
- Six actual 30/45/60-second H.264/AAC technical exports passed. All decoded audio lengths, restored-copy hashes and exact foreground/motion composition comparisons passed. Maximum decoded preview error was **2.014/255** mean absolute RGB difference (limit 5/255). Measured case wall time was **13.1–33.8 seconds** on this host while project checks/builds ran concurrently; it is not a production SLA. [Matrix](evidence/vid12-matrix.json).
- Replayed the retained **32.1364-second real Hindi sample** through current v2 storyboard/rendering with 13 source-matching timestamp captions. The resulting MP4 is H.264 720×1280/30 fps with AAC; container duration 32.1667 seconds. No new provider calls were made. Decoded contact-sheet frames and a real-Hindi encoded frame were visually inspected for text/graphic separation and caption safe areas; this is developer inspection, not independent human sync or native-speaker approval.
- `npm run video:readiness` correctly returned **no-go, 25 explicit blockers**, all concerning missing real-speech acceptance/independent reviews or pre-existing release/operational/commercial gates; it did not reject the current technical matrix/build evidence. [Readiness report](evidence/vid12-readiness.json).
- Customer media/data, running service configuration, commercial flags and provider budgets were not changed by VID-12. Runtime restart was unnecessary because changes are validation fixtures/scripts and release documentation (plus behavior-preserving formatting).

Review artifact: `.ci-artifacts/vid12/real-hindi-replay.mp4` (non-commercial test with ElevenLabs attribution required). Contact sheet: `.ci-artifacts/vid12/contact.png`. Readiness remains no-go until genuine evidence and approvals are supplied; no approval fields were marked passed to satisfy a checker.
