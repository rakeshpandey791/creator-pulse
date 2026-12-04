# VID-07 — Video pilot evidence and release decision

Date: 2026-11-14. Decision: **NO-GO for creator/public pilot release**. Technical implementation/evidence is ready for independent review; product, engineering and required human/browser/operational approvals remain pending. No billing, paid provider, invitation or production enablement was activated.

## Evidence and measured capacity

Actual 720×1280 H.264/AAC files were rendered sequentially on Apple M1/arm64, 16 GiB RAM, using the pinned local FFmpeg build and hardware H.264 encoder. Gemini was disabled and AI API keys were removed from the matrix subprocess environment. All five templates were checked in each case against exported PNG frames; full audio tracks were decoded, and retained/restored MP4 copies were SHA-256 verified.

| Duration | Frames | Wall time including inspection | Peak measured command RSS | Peak working/artifact disk | MP4 bytes | Decoded audio |
| -------- | ------ | ------------------------------ | ------------------------- | -------------------------- | --------- | ------------- |
| 30 s     | 900    | 10.55 s                        | 179.7 MiB                 | 46.3 MiB                   | 2,488,407 | 30.016 s      |
| 45 s     | 1,350  | 14.33 s                        | 174.9 MiB                 | 69.2 MiB                   | 3,729,164 | 45.056 s      |
| 60 s     | 1,800  | 18.89 s                        | 173.2 MiB                 | 92.1 MiB                   | 4,771,921 | 60.032 s      |

Maximum frame mean absolute error was 2.04/255, below the existing threshold of 8. RSS is `/usr/bin/time`’s measured process-family maximum, not aggregate simultaneous memory. These are single-machine sequential technical controls, not a hosting latency SLA or concurrent-load promise. Synthetic tone plus Devanagari text checks composition/readability bounds; it does not validate linguistic caption synchronization. Original artifacts, manifests, frames, time measurements and logs remain in `.ci-artifacts/vid07/`; non-sensitive summaries are retained under `evidence/`.

An additional actual English reference ran through local Whisper/base → timed captions → scene plan → MP4 with no hosted provider. It produced six review-required caption phrases, a 30-second video (3,699,337 bytes), complete 30.016-second decoded audio and 0.9999995 RMS-envelope correlation with normalized source speech. This measures technical audio preservation, not word-level or native-speaker sync accuracy. The reference is the earlier upstream Whisper JFK internal test fixture; it is not a representative creator recording or a caption-quality approval.

That run found a real default-text overflow: 70-character scene labels and long Whisper phrases could exceed the safe rendering slots. The planner now uses conservative 32-code-unit source chunks without dropping text, and Whisper is asked for 80-character phrases using its own timestamps. No word timing is inferred by dividing text length. The caption cache revision is `captions-v2`; the model weights are unchanged. A rendered English default-plan regression and the actual speech export pass after correction. Long manual edits still fail explicitly rather than clipping or shrinking below readable text size.

## Limits proposed for approval and enforced bounds

- Maximum **ten explicitly invited creator IDs**. Production processing requires a nonempty `VIDEO_PILOT_CREATOR_IDS` list. An empty explicit list admits nobody. Development without this setting preserves existing local behavior.
- Three successful exports per invited creator per UTC month; global ceiling 100 successes/month. Production startup rejects higher configured monthly limits. Ten creators at their allowance can use at most 30 successes/month; the global ceiling is an independent backstop, not an allocation promise.
- One worker globally, one active job/creator, ten pending jobs, two attempts, four-minute job deadline and seven-day files. Keep the existing 4 GiB stored/reserved budget, 256 MiB workspace reservation per pending job and 512 MiB free-disk floor.
- Invitation enforcement runs before multipart parsing and again in the service/worker. Read-only work/downloads remain owned and accessible when creation is unavailable. No script-credit or billing behavior changes.

The measured render disk maximum fits the 256 MiB workspace reservation with margin. The preliminary operating target is at least 1 GiB memory for one renderer plus application/Whisper headroom; container limits and co-located worker load must still be measured on the deployment host. Do not increase concurrency or promise unlimited free hosting from this benchmark. Hosting, electricity, storage and bandwidth still consume resources even with free local tools.

## Free-toolchain record

| Runtime part                          | Pinned basis                               | Evidence/constraint                                                                    |
| ------------------------------------- | ------------------------------------------ | -------------------------------------------------------------------------------------- |
| SVG/Sharp preview/export              | Shared `saffron-v1` renderer               | VID-03 frame/layout checks; no Remotion dependency                                     |
| FFmpeg 8.0.1                          | Source build, GPL/nonfree/network disabled | `docker/video-toolchain.sh`, checksum-pinned sources and retained build/license recipe |
| OpenH264 2.6.0                        | Source-built encoder for Linux             | Source checksum and license copied into worker image                                   |
| whisper.cpp 1.9.5 + multilingual base | Local MIT-licensed engine/model            | Pinned SHA-256 in VID-04 and model-license copy in `docker/`                           |
| Noto Sans Devanagari                  | Bundled OFL font                           | `packages/video/assets/OFL.txt`; Latin/Devanagari profile only                         |

VID-01/03/04 document attribution, build configuration and source retention. The host benchmark uses VideoToolbox, while the previous VID-05 Linux durable test uses OpenH264. The Mac results are not a fresh Linux capacity benchmark. Remotion remains unused; any future adoption/organization change requires separate eligibility review. No paid storage, AI voice, cinematic generation, automatic billing or external account was added.

## Recovery and restoration

Fresh automated coverage includes ownership/authorization, noninvited access, concurrent reservations, global and per-creator budget refusal, cancellation races, bounded retries, disk exhaustion, cleanup and lease fencing. Prior VID-05 real Mongo/Redis/Linux evidence demonstrates SIGKILL recovery, eight replays, one MP4 render and exactly one allowance charge; that evidence remains separately labelled in `VID-05.md`.

VID-07 checks byte-for-byte restoration of the actual retained MP4 files. **A coordinated production Mongo + Redis/outbox + media-volume backup/restore drill is still unverified and blocks launch.** The existing REL-02 backup script archives Mongo/Redis and does not by itself prove media-volume recovery. Do not treat a database-only backup or an MP4 copy as full video restoration approval.

For that drill, stop new admission, drain/stop workers, record a consistent database/outbox and encrypted media-volume checkpoint, then restore into an isolated environment. Verify owners, project revisions, file hashes, lease recovery, usage counters and expiry/account deletion before approving. No customer backup, deletion or live restoration was attempted here. Follow the existing key-management/retention rules; do not put private recordings in tracked evidence.

## Release gate and outstanding approvals

`npm run video:readiness` writes `.ci-artifacts/vid07/readiness.json` and exits nonzero for no-go. It does not start services or change flags. It requires:

1. VID-01–VID-06 independent review and QA approvals, plus the existing MVP/security/backup release gate.
2. Current 30/45/60 evidence, verified retained/restored checksums and resource bounds; actual offline speech preservation evidence.
3. Passing full project validation/build bound to the candidate source fingerprint and the SHA-256 of the test report.
4. Candidate-bound product, engineering, browser/device, regional-caption, audio/video-sync and coordinated-restore approvals with named reviewers, dates and verified evidence files.
5. Hindi and genuine Hinglish native-speaker reviews. The known wrong-script Hindi result remains **NOT_PASSED**. A manual-only release scope requires explicit reviewed acceptance; it cannot be inferred from technical success or the earlier design approval.

Approval template: `docs/release/video-pilot-approvals.json`. All records remain pending. Copy the candidate hash from the generated report only after review, attach genuine evidence/checksums and record the actual reviewer/date. Changing source/configuration invalidates candidate-bound approvals. Never mark these fields approved just to make CI pass.

Browser testing was explicitly prohibited in this chat and was not performed. The VID-06 browser/device/contrast/responsive/screenshot tests and native-speaker media review remain open. No P0/P1 or unverified required journey is silently waived. The open coordinated restore, existing review gates and final product/engineering sign-off also remain release blockers.

## Reproduction and rollout

```sh
npm run vid07:matrix
# Existing VID-04 English reference/model/local tools must be present:
GEMINI_ENABLED=false GROQ_API_KEY= GEMINI_API_KEY= PROVIDER_MODE=mock node --import tsx scripts/vid07-speech.ts
npm run vid07:validate
npm run release:readiness  # expected no-go until existing approvals are complete
npm run video:readiness   # expected no-go until all video evidence/approvals are complete
```

The matrix uses existing VID-03 local FFmpeg binaries and defaults to the macOS hardware encoder; explicit tool paths/encoder can be supplied for another validated host. The speech harness currently targets that same Mac toolchain. Keep the separate Linux durable smoke and release-host performance/device drills; do not infer them from the Mac matrix.

After all gates return go and product/engineering approve the ten-creator capacity policy, configure identical invite IDs and bounds on API/worker, apply migrations, verify absolute shared media storage and only then opt in with `VIDEO_JOBS_ENABLED=true`. Start with a small invited batch and watch queue age, failures, free disk and successful export settlement. Downloads remain free re-reads of an existing file. No such rollout was executed in this task.

To pause, disable API admission first and let the worker drain, preserving Mongo/Redis/media for recovery. Do not reset usage, flush Redis globally or delete active files. Paid voices, hosted workers, higher resolution, larger cohorts and other script/font profiles need separate cost, license, quality and capacity approval; there is no automatic paid expansion.
