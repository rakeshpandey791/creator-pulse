# Instagram creator cohort rollout

**Decision on 2026-12-04** · NO-GO for external creators. Operational preparation is implemented. Activation depends on the evidence below.

## Release decision

| Requirement                            | Current evidence                                                                                      | Outcome  |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------- | -------- |
| Complete live Reel                     | Follow-up direct byte upload preserved 34.17 seconds of video and 34.49 seconds of audio.             | Passed   |
| Reliable media origin                  | Local resumable upload is verified. URL mode still requires reliable full-file hosting.               | Open     |
| Meta permissions for external accounts | Review packet drafted. Advanced Access approval and any applicable business verification are pending. | Open     |
| Video readiness                        | VID-07 and VID-12 have implementation evidence with outstanding release and quality reviews.          | Open     |
| Cohort roster                          | Existing creator UUID allowlist is available. No external creator roster has been approved.           | Open     |
| Operations                             | Runbook, rollback regression and aggregate reporting are available.                                   | Prepared |

The source, receipt and playback evidence are in the [IGP-06 packet](IGP-06_META_APP_REVIEW.md). Meta requires approved access for accounts outside the app's roles. Check the actual app dashboard permission levels before inviting external creators. [Meta App Review](https://developers.facebook.com/docs/resp-plat-initiatives/app-review/introduction/) · [Unified Login configuration](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/get-started)

## Admission and rollout

Use the existing `INSTAGRAM_CREATOR_IDS` list of CreatorPulse UUIDs. Email addresses and Instagram handles are not values for this setting. The connected destination remains the professional account confirmed through OAuth. Each creator must also meet the existing video pilot admission policy where applicable. Test-only ElevenLabs narration is ineligible for publishing.

Start with the managed account after IGP-06 passes. For an external cohort, the proposed first wave is up to three consenting creators with eligible professional accounts. The owner must approve the roster and observation period before activation. This proposed wave size is an operational choice, pending approval.

Record each cohort member in a private roster with their CreatorPulse UUID, consent date, eligibility, access confirmation and support contact. Keep that roster outside the repository. A publish remains an explicit action by each creator.

Before changing deployment configuration, record the build revision, passing IGP-06 evidence, Meta access decision, current video readiness result, approved roster and operator. Configure MongoDB migrations 014–016, Redis, encrypted Instagram credentials, callback and a reliable HTTPS media origin for URL mode. Resumable mode uploads local bytes directly. The API must see the export storage. Verify complete public MP4 bytes against the selected export checksum, playback, captions, audio and range handling.

Set `INSTAGRAM_ENABLED=true`, the approved `INSTAGRAM_CREATOR_IDS`, and `INSTAGRAM_PUBLISH_ENABLED=true` in the deployment's private configuration. Reload the API once. Verify an admitted creator can review the exact account and export, and a non-admitted creator retains MP4 download and caption copy. Observe the first approved publication and its playback before advancing the roster.

## Pause and recovery

To stop new submissions, set `INSTAGRAM_PUBLISH_ENABLED=false` and reload the API. Retain `INSTAGRAM_ENABLED`, the cohort UUIDs, encryption key, upload mode, database and Redis, plus the media origin when using URL mode. The runtime uses those resources to reconcile already submitted jobs. Queued or processing work pauses. Existing receipts and manual sharing remain accessible.

This switch cannot retract a request already sent to Meta. For uncertain jobs, use the saved job's check action and inspect the destination account. Reconcile the same container. Record any wrong destination, unintended post, duplicate, or truncated playback as an incident and pause the cohort. Deleting a live Reel requires its owner's decision.

Do not remove a creator from the connection allowlist while that creator has an uncertain submission. This also removes the access needed for reconciliation. First pause submissions globally, resolve that creator's submitted work, then remove the UUID and reload. Emergency credential revocation may interrupt reconciliation and requires a support follow-up against the actual Instagram account.

Re-enable only after documenting the cause, verifying the fix and playback, resolving ambiguous jobs, and confirming the same approved roster. Pending unsent confirmations can continue when enabled, so inspect the queue with affected creators before resuming.

## Monitoring and support

The project owner is the initial release operator and creator support contact. Name a backup before inviting external creators. During the first wave, check each attempted post and run the report after each session and daily during the agreed observation period.

Run the read-only report from the repository using private environment configuration.

```sh
node --env-file=.env scripts/instagram-publish-report.mjs
```

`INSTAGRAM_REPORT_DAYS` selects 1–90 days and defaults to seven. The report includes job statuses, failure counts, creators with confirmed receipts, median and 95th-percentile confirmation-to-receipt time, overdue work and unresolved checks. It omits handles, captions, tokens, media links and creator IDs. Use an operational account with read permission.

Records store the latest attempt, so retries and first-attempt completion require a private observation log. Meta's published receipt does not establish playback quality. The report does not infer duplicate posts or time saved. For every observed creator record the first confirmation outcome, exact Reel inspection, any retries, errors, duplicates, unintended posts and time spent. Ask the creator for their manual-upload baseline and compare like-for-like elapsed times.

Review `instagram.queue.unavailable`, `instagram.worker.unavailable`, `instagram.job.interrupted` and `instagram.outbox.unavailable` in the API logs alongside the report. Overdue work can reflect an intentional pause. For quota or rate limits, explain the provider response and wait for capacity. For reconnect, renew the same destination and check any submitted job before retrying.

Any duplicate, unintended post or incomplete playback stops cohort expansion. Expansion timing and latency targets remain pending the owner’s review of successful managed-account results. Record successful first attempts over all observed first attempts, confirmed publication latency, creator time saved, error categories and reviewed duplicate count in the rollout decision.

## Remaining activation work

The managed direct-upload test passed. Complete the remaining IGP-06 review materials. Capture the reviewer screencast and deploy the reviewable app, privacy and deletion materials. Complete Meta review, confirm required access and applicable business verification, resolve the existing video release requirements, and approve the private cohort roster. Record the date, operator and evidence when activation actually occurs.

## Verification on 2026-12-04

The Instagram suite passed 56 tests. One opt-in MongoDB/Redis case was skipped in this run and passed in IGP-06. The new rollback test verifies that disabling publishing rejects new confirmations, preserves exact replays and pauses both queued and processed uploads. Existing tests verify read-only reconciliation after disable. Report tests cover redaction, receipt latency, unresolved work and invalid timestamps.

The live read-only report returned zero publishing jobs from the configured Atlas database. IGP-06 ran in an isolated database, so its test post is recorded in the retained IGP-06 evidence instead of this aggregate. Scoped lint, formatting, architecture and secret checks passed. External cohort activation and success measurements remain pending.

## ReelRahi production pilot readiness

Meta's Redirect URI Validator accepted `https://reelrahi.com/instagram/callback` for the existing unpublished app. Strict matching and HTTPS are enforced. Production MongoDB has the connection, publish job and media grant indexes from migrations 014–016. The API's Instagram connection and publishing flags are disabled. This is why Settings lacks the Connect Instagram button and completed exports offer manual sharing.

The current production FFprobe supports audio and lacks the MOV demuxer used by the Instagram export validator. A replacement static x86-64 FFprobe 8.0.1 was built off the VM. It passed every check in `inspectInstagramExport` on a 34.19-second synthetic vertical MP4 and returned duration and codec information for WAV and MP3. The binary uses file and pipe protocols only, with MOV, WAV and MP3 demuxers. Keep the source archive and LGPL notice with the deployment artifact. The tested binary has SHA-256 `19a18845c1540d1ab2b0170c8cf2490ea78d1928150dd7980fb4180df68570e8`.

Once the website, API and SSH are reachable, stage the probe separately from the current audio tools. On the host, run the production `inspectInstagramExport` with the staged binary and repeat the WAV and MP3 checks. Point `VIDEO_FFPROBE_PATH` to the staged path in the production API's private configuration after verification. Admit the managed tester by creator UUID and start with connection enabled and new publish submissions paused. Verify the account and export review, then use resumable mode for the separately approved live test Reel. Check its saved receipt and full playback. Record the previous values before any API reload so they can be restored.

The browser regression now waits for OAuth to return to the exact export and includes the media access endpoint in its fixtures. These checks use a simulated Meta response. Live production connection, upload and playback remain pending. Oracle SSH and both public HTTPS endpoints timed out during staging, and UptimeRobot independently reported both endpoints down. The Oracle console requires sign-in to continue host recovery.
