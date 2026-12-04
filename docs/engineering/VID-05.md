# VID-05 — Durable video processing

Implementation date: 2026-11-14. Independent review and QA remain pending. This task implements backend orchestration; the approved recording/preview/export UI is VID-06. No browser testing or application API restart was performed.

## Lifecycle and accounting

The API saves an immutable prepared export, then starts a dedicated `video-exports` BullMQ job. Narration uploads use a separate job kind on the same bounded queue. MongoDB stores phase, frame progress, attempts, cancellation, input hashes and output metadata. Raw narration is staged on the shared private filesystem before it becomes runnable. FFmpeg and local Whisper run in the worker; Groq/Gemini and paid services are unnecessary.

Export states are queued → rendering → succeeded/failed/cancelled. Narration states are staging → queued → normalizing → transcribing → review_required. A completed transcription is always a draft requiring creator review; it does not overwrite approved captions. The VID-04 Hindi/Hinglish quality gate remains **NOT PASSED**.

The pilot uses one bounded MongoDB control document with optimistic version replacement. Reservation, creator exclusion, global lease and success settlement are atomic even on standalone MongoDB. This is deliberately limited to 100 retained jobs and 8 MiB of control data. It is not a large-scale queue ledger. Capacity rejects new work instead of silently dropping old reservations. Expansion requires a new transactional/sharded design review.

Three **successful** exports per creator per UTC month are the default. Starting an export reserves one slot; success settles it exactly once. Failure/cancellation releases it by becoming terminal. Retrying or receiving a duplicate queue delivery does not consume another slot. The reservation's UTC month is used even if completion crosses midnight/month-end. Narration jobs consume no export slots. Script credits use the existing independent ledger and are not changed by these modules.

Idempotency keys bind to immutable inputs. Successful identical manifests reuse the existing output and can attach up to 20 prepared-export aliases; downloading never enqueues a render. Caption-only edits produce a new render manifest but reuse the existing normalized narration. Narration cache identity includes recording bytes, language, approved script revision, duration and pinned transcription revision. An unchanged render must use the same renderer revision; bump the configured revision after changes to templates/fonts/toolchain.

## Recovery and limits

MongoDB is the durable outbox: a Redis outage leaves a recoverable queued reservation. Every ten seconds the worker reconciles queued jobs, republishes settled output metadata, recovers expired leases, cleans expired files and reports health. Jobs have a 45-second renewable lease and four-minute execution deadline. Lease tokens fence old workers from publishing/charging. Transient I/O/network errors have at most two attempts with bounded backoff; malformed media and disk exhaustion fail without repeated processing. Cancelled running work is aborted on its next heartbeat; the global lease prevents immediate overlapping CPU work until acknowledgement/expiry.

Defaults: one running job globally, one active job per creator, ten pending jobs, 100 successful exports globally per month, 4 GiB stored/reserved budget, 512 MiB free-disk floor and 256 MiB workspace reservation per pending job. The VID-01/03 measured local renders and VID-05 real 30-second test justify a conservative single worker; these caps are pilot protections, not a throughput promise. The filesystem must also have an operator-enforced volume quota. Never increase worker concurrency without new CPU/RAM/disk benchmarks.

Outputs and source recordings expire after seven days. Cleanup removes bytes and matching export references; expired narration is detached from projects with a revision increment. Project/script text remains until account deletion. Successful usage counts survive file expiry and are kept for the current/previous UTC months. Unreferenced media files and killed-process `.work/creatorpulse-*` directories are removed after one hour; workspace cleanup skips live leases. Account deactivation/deletion triggers periodic video purge, including script-only accounts, files, projects, media, exports, reservations and usage references. Existing identity deletion/session revocation must happen first. There is no new unauthenticated deletion route.

## Configuration and API

Processing defaults to disabled. Apply migrations 001 → 002 → 003, configure MongoDB/Redis and an **absolute** `VIDEO_MEDIA_ROOT` shared by API and worker, then explicitly set `VIDEO_JOBS_ENABLED=true` for both. Missing durable dependencies cause processing to remain unavailable; no in-memory durable-job fallback is allowed. Existing script functionality is independent. Docker Compose already mounts the same media volume for API/worker. Local `.env.example` uses a relative legacy media path; replace it with an absolute path before enabling jobs.

Environment limits: `VIDEO_MONTHLY_EXPORT_LIMIT`, `VIDEO_GLOBAL_MONTHLY_LIMIT`, `VIDEO_MAX_PENDING`, `VIDEO_MAX_STORED_BYTES`, `VIDEO_MIN_FREE_BYTES`, `VIDEO_WORK_BUDGET_BYTES`. Cache versions: `VIDEO_MODEL_REVISION`, `VIDEO_RENDERER_REVISION`. Paths/encoders retain VID-03/04 configuration. Keep secrets outside source control.

Authenticated routes under `/v1/video`:

| Method | Path                                             | Purpose                                    |
| ------ | ------------------------------------------------ | ------------------------------------------ |
| GET    | `/allowance`                                     | Used/reserved/available and UTC reset      |
| POST   | `/projects/:projectId/exports/:exportId/start`   | Start/reuse prepared export                |
| POST   | `/projects/:projectId/narration-jobs?revision=N` | Multipart `file`, `Idempotency-Key` header |
| GET    | `/projects/:projectId/jobs/:jobId`               | Phase/progress or reviewable caption draft |
| POST   | `/projects/:projectId/jobs/:jobId/cancel`        | Idempotent owner cancellation              |

The existing project/export/media download routes remain authoritative. Ownership and disabled-feature guards run before multipart buffering; uploads are bounded to one file/10 MiB. Job responses omit request bytes/paths, storage keys and lease tokens. API errors distinguish 400 invalid input, 404 nonowned/missing, 409 active/stale/conflicting, 429 creator allowance and 503 disabled/global/disk capacity. The UI must not automatically retry a terminal job forever.

## Operations and verification

Structured `video.job.started/completed/failed`, `video.outbox.pending`, `video.queue.unavailable`, `video.recovery.failed` and ten-second `video.health` logs contain no transcript/recording data. Health reports queued/active/stale counts, disk bytes and the process-local metric snapshot (`video_job_attempts_total`, `video_jobs_total`, `video_outbox_events_total`, summed `video_job_duration_ms`). Counters reset on process restart; Mongo usage is authoritative. Alert on sustained outbox/recovery failures, stale leases, approaching free-disk floor, jobs older than the deadline plus reconciliation interval and repeated terminal failures. There is no public queue administration endpoint.

For Redis failure, restore connectivity and allow reconciliation; do not reset Mongo usage or flush Redis globally. For low disk, stop admission, let cleanup run and inspect the dedicated volume; never delete currently referenced recordings. For a stuck worker, stop that worker, restore dependencies, then let its lease expire. Do not manually mark exports successful or increment allowances. To disable admission, turn the API feature flag off while leaving the worker enabled to drain; then stop the worker after active jobs settle. Drain safely before a planned Mongo/Redis/volume migration. Script generation remains separate.

Tests:

- `npx vitest run tests/vid05-jobs.test.ts tests/vid05-api.test.ts`: actual HTTP auth/ownership, bounded uploads, quota races, redelivery/cache, cancellation/completion races, transient retry exhaustion, disk-full behavior, narration cache, retention/orphans and deleted-account purge.
- `docker build --target worker -t creatorpulse-vid05-worker .` then `npm run vid05:smoke`: isolated random Mongo/Redis containers, strict/idempotent migrations, eight concurrent replays, SIGKILL of a separate worker process, lease recovery, real offline 30-second MP4, redelivery, repeated reads, exactly one success charge. Only its own test containers/network are removed. No application ports/volumes are touched. CI runs the same Linux gate and retains artifacts.
- Full `npm run check` and `npm run build` remain required. The opt-in durable/Mongo tests are skipped by the ordinary suite and must also pass explicitly. This is backend verification, not browser or regional speech-quality approval.

Evidence: `.ci-artifacts/vid05/` contains logs, the actual MP4 and JSON summary; the non-sensitive retained summary is under `docs/engineering/evidence/`. No customer recordings or credentials are retained.

Recorded validation: full check passed with 250 tests and two opt-in skips; production build passed. Separate opt-in Mongo/Redis recovery tests passed on host and Linux. Linux output: 30 seconds, 900,384 bytes, one render after killed-worker recovery, one successful allowance charge, zero reserved slots and zero paid-provider calls. Retained summaries: [`VID-05-host.json`](evidence/VID-05-host.json), [`VID-05-linux.json`](evidence/VID-05-linux.json). Only disposable test containers were removed.
