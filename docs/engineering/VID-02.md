# VID-02 — Video contracts, ownership and private media

**Date:** 2026-11-14 (Asia/Kolkata)  
**Status:** Implementation complete; independent review and QA pending.

## Boundary

The API now saves an explicitly approved script revision before creating a video project. Existing browser-local script edits are not silently treated as server-saved content. The caller submits the edited script and its successful generation/script-asset references with `approved: true`. The server checks ownership, successful generation, result membership, script type and source idea existence. It saves an immutable revision with source hash, language, duration and approval timestamp. Later script approvals create new IDs; existing projects keep their original snapshot.

This implements metadata and storage, not the creator UI or video production pipeline. The six approved Stitch drafts are unchanged. Rendering, transcription, export queue/allowance/retention jobs and integrated UI remain VID-03–VID-06. No browser testing was performed and no running API was restarted or user state cleared.

## Contracts and API

Shared request/response types and runtime timeline validation are in `packages/contracts/src/video.ts`. Schema version `1` is explicit; unknown fields are rejected. All timestamps use UTC ISO strings. Timelines use seconds, finite ordered/non-overlapping ranges and unique IDs. Plain text labels cannot contain HTML/control characters. Scenes support only `opening`, `steps`, `comparison`, `timeline`, `closing`; at most 12 scenes, six labels per scene, 120 captions. Title/label/caption lengths are bounded to 120/80/160 characters; script text to 12,000.

All routes below require the existing bearer access token. A guard authenticates and checks project ownership **before** multipart buffering. Foreign IDs return 404 without exposing another creator's records.

| Method | `/v1/video` path                                  | Behavior                                                                                       |
| ------ | ------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| POST   | `/script-revisions`                               | `{schemaVersion:1,generationId,assetId,content,approved:true}`; persist approved text          |
| POST   | `/projects`                                       | `{schemaVersion:1,scriptRevisionId}`; create project revision 1                                |
| GET    | `/projects/:projectId`                            | Read owned project and saved script snapshot                                                   |
| PATCH  | `/projects/:projectId`                            | `{schemaVersion:1,expectedRevision,scenes,captions,narrationMediaId}`; atomic compare-and-swap |
| POST   | `/projects/:projectId/narration`                  | Multipart single `file`, no other fields; inspect and store recording                          |
| GET    | `/projects/:projectId/media/:mediaId/download`    | Owned, unexpired verified bytes; attachment with server-generated filename                     |
| POST   | `/projects/:projectId/exports`                    | `{schemaVersion:1,expectedRevision,idempotencyKey}`; prepare immutable manifest only           |
| GET    | `/projects/:projectId/exports/:exportId`          | Owned metadata; includes exact project snapshot                                                |
| GET    | `/projects/:projectId/exports/:exportId/download` | Only succeeded export with owned, verified output; otherwise 409                               |

Responses omit internal storage keys, including inside export manifests. Private download responses disable caching and MIME sniffing. Errors use 400 for malformed input, 401 for authentication, 404 for missing/foreign references, 409 for stale revisions or conflicting idempotency keys, 410 for expired/missing/corrupt media and 413 for upload size limits.

Project revision covers scene, caption and narration selection changes together. A stale update returns 409 and cannot overwrite a concurrent edit. Export preparation captures project revision, approved script, template version `saffron-v1`, narration digest/metadata, scene/caption data and 720×1280/30fps render settings with a SHA-256 manifest hash. Unique owner/project/idempotency indexes deduplicate concurrent preparation; reuse against different inputs returns 409. `prepared` explicitly means no render was enqueued and no video allowance or script credits were charged. VID-05 must implement queue transitions, accounting and recovery before export is functional.

## Upload and file policy

- VID-02 accepts **RIFF PCM WAV only**, MIME `audio/wav`, 30–60 seconds, maximum **10 MiB**. Header, exact RIFF/chunk lengths, format, sample rate, bit depth, channels, block alignment and byte rate are checked. Accepted rates: 8/16/22.05/24/44.1/48 kHz; mono/stereo; 16/24/32-bit integer PCM. Unknown/compressed/extended formats are rejected.
- Duration is measured from validated PCM frame bytes, never a client field or text estimate. Recording duration must match the approved script within two seconds; narration's actual duration bounds the timeline. Speech/silence/language quality is not inferred by this container parser.
- WebM, M4A/MP4, MP3, browser-recording decode/normalization and speech-quality evaluation remain VID-04 work. The UI must convert through that validated path before promising those formats. No silent truncation or MIME-only acceptance.
- No request accepts remote media URLs, filesystem paths or original filenames as storage references. Local storage generates opaque UUID keys, uses private files, exclusive creation and no-follow opens, rejects traversal and final symlinks, and verifies size/SHA-256 before serving. Failed metadata insertion removes the just-written file.
- Bytes stay outside MongoDB. `MediaStorage` is a replaceable port; `LocalMediaStorage` uses `VIDEO_MEDIA_ROOT`, default `.video-media` relative to the API process working directory. Keep it outside web/public/static paths. `.gitignore`/`.dockerignore` exclude generated media. Compose shares a private named media volume between API and future workers; container image ownership supports the non-root service user.
- Media metadata records seven-day expiry. Reads reject expired files immediately. **Physical cleanup, account-deletion integration, disk/global upload limits, quotas, worker timeouts and crash-orphan reconciliation remain VID-05/release gates**; this is not a public video release. In-memory development metadata still disappears on API restart; do not interpret local file survival as metadata durability.

## MongoDB migration and validation

`database/migrations/002_video_schema.js` adds strict versioned validators and owner lookup indexes for `video_script_revisions`, `video_projects`, `video_media`, `video_exports`, plus unique storage keys and owner/project/export idempotency. Re-running updates validators/indexes without deleting documents. `npm run db:migrate` runs both migrations in order. Fresh MongoDB 8 validation exposed a redundant explicit `_id` unique-index declaration in the existing research-job schema; that declaration was removed because MongoDB already provides the unique `_id` index and rejects redefining its options. Existing records are not backfilled or modified.

References and cross-document ownership are enforced by the service because MongoDB validators do not implement foreign keys. ISO expiry values have an ordinary index, not a TTL index: deleting metadata alone would orphan file bytes. VID-05 must delete files and metadata together. Source revisions/project snapshots intentionally survive later edits; deleting media makes its download unavailable rather than redirecting to another recording.

The Docker database smoke command now applies the new migration twice, exercises shell validator/index checks and runs `tests/vid02-mongo.test.ts` with an explicit `VID02_MONGO_URI`. That test normally skips without its dedicated connection; it is not counted as a live pass by ordinary unit checks. It uses random owner/reference IDs and cleans only its own documents. The existing `npm run test:db` command still tears down its Compose volumes; use it only in its intended disposable environment.

Tests cover malformed timelines/audio, stale concurrent writes, source/orphan checks, project/media/export ownership, real HTTP authentication and multipart size enforcement, verified downloads, expiry/corruption/path/symlink rejection, failed-metadata cleanup, Mongo persistence across service re-creation, unique concurrent exports and strict validators. Migration reruns and real Mongo tests were executed against a separate disposable MongoDB 8 container, not Atlas or the running application's temporary database.

Validation passed: full `npm run check` with `VID02_MONGO_URI` enabled (44 test files / 222 tests), including actual HTTP and Mongo tests, and full `npm run build` (API, web, worker and packages). Both migrations ran together against MongoDB 8; the video migration rerun and shell validator/index tests passed. Local HTTP tests require permission to bind a loopback socket; they do not launch a browser. The build reports the existing advisory that the Next.js ESLint plugin is not configured; it completed successfully.
