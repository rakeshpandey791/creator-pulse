# STOR-01 — Cloudflare R2 Standard video storage

**Created:** 2026-11-26  
**Status:** STOR-01.1–01.5 implemented in source; STOR-01.6 test bucket verified, physical-device QA pending  
**Priority:** P1 — video MVP infrastructure  
**Owner:** Engineering (unassigned)  
**Scope authorization:** The owner requested a task and implementation plan. No cloud account, bucket, credentials, runtime configuration or stored media is changed by this plan.

## Outcome

Move generated MP4s and narration from a shared local directory to private Cloudflare R2 Standard storage. Keep scripts, captions, ownership, checksums and file references in MongoDB. API and rendering workers can then run on separate machines without a shared media disk. Keep the existing renderer, Groq/Gemini routing, voice providers, export allowances and local development option.

R2 stores/delivers media; it does not render videos, transcribe speech or replace worker compute. Cloud storage alone is not a backup strategy.

## Free-first operating envelope

Verified against official documentation on 2026-11-26: Standard includes 10 GB-month storage, one million Class A requests and ten million Class B requests monthly; direct R2 egress is free. Standard overage is $0.015/GB-month, $4.50/million Class A and $0.36/million Class B requests. Infrequent Access is outside this free allowance. These allowances apply to account usage; other buckets consume them too. [R2 pricing](https://developers.cloudflare.com/r2/pricing/).

Preserve the current application storage/export limits initially, including the existing 4 GiB stored-media default; a separate explicit capacity change can expand that within available account headroom. Add storage reservations, per-owner limits, request throttling and usage alerts before expansion. Account for narration, orphan uploads and retained local/cloud migration copies. App limits and alerts reduce exposure; they are not a provider-enforced zero-dollar spending cap. Large deployment changes or paid capacity are separate decisions.

## Architecture and technologies

- Use TypeScript and the AWS SDK for JavaScript v3 (`@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`) against R2's S3 endpoint with region `auto`.
- Extend the existing API `MediaStorage` and worker `VideoJobStorage` abstractions with a shared object-storage adapter. Preserve local adapters for development and existing records.
- Persist each media object's backend, bucket/location, object key, byte size, content type, SHA-256, creation and expiration time. Make schema additions backward compatible: legacy records resolve to their original local location. Do not infer legacy location solely from the current environment flag.
- Use a private bucket with environment/owner/project/media prefixes and opaque IDs. Keep credentials server-side and bucket-scoped. Separate runtime object permissions from administrative lifecycle configuration.
- Keep FFmpeg/Whisper scratch files on worker-local disk. Download inputs to bounded scratch space, upload validated final media and publish readiness only after successful durable upload/verification.
- R2 storage availability is not local disk capacity: separate local scratch free-space checks from durable remote byte reservations. Avoid scanning every object on every request. Reconcile tracked bytes periodically with paginated storage inventory.

Proposed configuration: `VIDEO_STORAGE_PROVIDER=local|r2`, R2 account/endpoint, bucket, access key ID and secret access key, allowed app origins and link lifetime. Keep `VIDEO_MEDIA_ROOT`/work root for local media and scratch. Validate configuration consistently in API and worker; fail closed if cloud storage is selected but unavailable. Do not silently split production writes between disk and R2.

## Access, playback and retention

Authenticate ownership in the existing API before issuing short-lived GET links (proposed five minutes). Generate fresh links rather than persisting signed URLs in MongoDB; treat them as bearer secrets and redact them from logs. Private playback/download links are supported by [R2 presigned URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/).

Update the current authenticated Blob-based playback/download clients as needed for direct cloud delivery; verify CORS for approved origins, seeking/range reads, content type, download filename and expired-link renewal. Preserve the API authorization boundary and existing local download behavior. Account deletion must remove all owned objects and prevent new link issuance. Already-issued links may remain usable until expiry unless the object is deleted.

Proposed policy for new cloud media: finished MP4s/thumbnails 30 days; original/normalized narration seven days; temporary uploads/scratch cleaned after bounded job recovery windows. Keep project text metadata according to existing account retention. Downloads remain possible while an export is retained, but re-rendering after narration expires requires a new recording/upload. Surface both expiration dates in Library/editor; do not present 30-day retention as permanent archiving.

Apply explicit application expiration/access checks and idempotent deletion, with bucket lifecycle rules as a delayed safety net. Lifecycle deletion is not instantaneous; do not promise exact-time physical deletion. Coordinate job/export/media expiration so old seven-day job cleanup cannot delete a 30-day MP4. [R2 lifecycle behavior](https://developers.cloudflare.com/r2/buckets/object-lifecycles/).

## Tasks and sequence

| ID        | Deliverable                                                                         | Size | Dependencies                   | Acceptance                                                                                                                   |
| --------- | ----------------------------------------------------------------------------------- | ---- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| STOR-01.1 | Storage contracts, backend/location metadata, additive validators and configuration | M    | Existing VID-02/VID-05 storage | Legacy/local records resolve correctly; API/worker agree; secrets never reach browser                                        |
| STOR-01.2 | Shared R2 adapter, worker input/output integration and capacity reservations        | L    | STOR-01.1                      | Checksum/size validation, bounded retries, idempotent writes/deletes, no premature readiness; local scratch checks preserved |
| STOR-01.3 | Private playback/download and expiry recovery                                       | M    | STOR-01.2                      | Ownership enforced; browser can play/seek/download; expired links renew safely; local flow still works                       |
| STOR-01.4 | Retention, cleanup, usage accounting and Library expiry UX                          | M    | STOR-01.2–01.3                 | Separate media-type lifetimes, race-safe reservations, deletion retries, clear expired states; counters unchanged            |
| STOR-01.5 | Resumable local-to-R2 migration, rollback and operational runbook                   | M    | STOR-01.1–01.4                 | Dry-run inventory, verified copies, compare-and-swap metadata cutover, mixed backends and rollback supported                 |
| STOR-01.6 | Regression, isolated live smoke and rollout evidence                                | M    | STOR-01.1–01.5                 | Local/R2 tests, real private upload-to-download checksum proof, cleanup/rollback evidence and independent review             |

STOR-01.1 adds optional private storage-location metadata and migration 017 for media records, export narration snapshots and job outputs. Records without a location remain local. API and worker share fail-closed provider configuration. The migration must be applied before writing location metadata; it does not rewrite or migrate existing records. Configure an R2 account and private test bucket before the isolated live smoke; credentials belong in the local secret environment, not chat or committed files.

STOR-01.2 adds an R2 adapter using the S3-compatible API and an atomic MongoDB reservation registry (migration 018). API narration and worker input/output use the shared adapter when configured; uploads are verified against the recorded SHA-256 and size before becoming ready. Legacy local locations remain readable, and scratch-space checks remain local. Upload claims prevent concurrent overwrite and deletion; failed or uncertain uploads retain a reservation for later cleanup. Runtime storage remains local by default and local media retain seven-day retention. A private R2 test bucket has passed synthetic checks; migrations have not been applied to the configured Atlas database. The registry currently caps tracked entries at 10,000 and a single control document at 8 MiB; revisiting that limit is necessary before broad scale.

STOR-01.3 adds owner-authorized `/access` routes for media and completed exports. Local items use the existing authenticated download; R2 items receive an inline GET URL, valid for at most `R2_LINK_SECONDS` (default 300 seconds) and never past the media or storage-record expiry. URLs are returned with no-store headers, never persisted and must not be logged. The web player reloads failed playback links and restores its position; narration and downloads retry an expired link and fall back to the authenticated API if direct delivery fails. The app's authentication token is not sent to R2. For direct browser downloads, configure the private bucket CORS to allow GET and HEAD from each exact web app origin, including the local development origin when needed, and permit Range requests. The actual bucket CORS, browser seeking and expiration must be verified against an isolated real R2 bucket in STOR-01.6. A previously issued link remains usable until its expiry or object deletion.

STOR-01.4 applies 30-day retention to new R2 exports and seven days to narration and existing local media. The registry and output share the same expiry. An output can remain available after its job or narration expires. Expired export history remains visible without an available MP4. Cleanup retries failed deletions independently and retains references until deletion succeeds. Registry usage reports ready, reserved and deleting bytes. Pending and deleting reservations continue to count against storage admission limits. Local legacy bytes count toward the global limit, while the per-owner cloud limit covers registered R2 objects. Cloudflare bills against account-wide R2 usage. The production media bucket has 31-day export and eight-day narration backstops plus the default seven-day incomplete-upload cleanup rule. The application remains responsible for authorization and timely logical expiry. See [production media verification](LIVE-04_MEDIA_WORKER_READINESS.md#production-media-ready).

## Migration and rollback

Inventory existing metadata/files first; report missing or expired media without pretending to recover it. Copy only selected eligible files, verify SHA-256 and length, then atomically switch that media record's storage location if its source reference has not changed. Preserve IDs and immutable export snapshots; resolve any snapshot media reference through the compatible storage-location layer. Do not rewrite historical manifests or double-count migrated objects against application allowance.

Retain verified source copies for a documented rollback window, with both backends readable. Retries resume without duplicate copies or exposing another owner's object. Do not delete the source as part of the initial copy command. Produce a dry-run report and explicit apply/cleanup commands. Rollback must restore valid metadata pointers before source copies expire; a global environment toggle is insufficient. Back up MongoDB and define a separate media recovery copy/export procedure before public rollout.

### STOR-01.5 operator runbook

The migration command is dry-run by default and requires an owner UUID. It reports the selected media's ID, kind, size, current backend, local source verification and expiry without printing paths, URLs or credentials. Before any applied operation, back up MongoDB and the local media volume, verify restore procedures, apply migrations 017 and 018, and configure **both** API and worker for the same private R2 bucket. Use a replica-set MongoDB deployment: atomic switches require transactions. Confirm both processes are using R2 and the target creator has no active video job. Explicitly select one owned media ID at a time:

```sh
npm run video:storage-migrate -- --mode=inventory --owner=OWNER_UUID
npm run video:storage-migrate -- --mode=copy --owner=OWNER_UUID --media=MEDIA_UUID
npm run video:storage-migrate -- --mode=copy --owner=OWNER_UUID --media=MEDIA_UUID --apply
npm run video:storage-migrate -- --mode=rollback --owner=OWNER_UUID --media=MEDIA_UUID --apply
npm run video:storage-migrate -- --mode=cleanup-r2 --owner=OWNER_UUID --media=MEDIA_UUID --apply
npm run video:storage-migrate -- --mode=cleanup-local --owner=OWNER_UUID --media=MEDIA_UUID --apply
```

Copy verifies local and cloud bytes, reserves storage, and atomically switches the media record and matching job outputs; immutable export manifests are not rewritten. The original expiry is preserved. A conflict leaves the verified cloud copy in the registry for a safe retry; no source file is removed. Rollback requires the verified local source and restores both pointers while retaining the cloud copy. `cleanup-r2` explicitly removes the redundant cloud copy after rollback. `cleanup-local` explicitly removes the source only after seven days, after checking the cloud copy and atomically disabling rollback. Normal media expiry still applies and can end availability sooner than seven days after a migration. Failed cleanup can be retried. Neither cleanup mode is run automatically by this command. Do not switch the global provider to local as a substitute for per-record rollback.

When the owner explicitly directs immediate removal of a local copy, `cleanup-local --apply --discard-rollback` removes it after verifying the R2 object and disabling rollback. This gives up the local rollback copy; it does not change the media's expiry. Without the flag the seven-day window still applies. A private archive operation is underway for generated and unregistered local media; no source file is removed by the archiving script.

Local development cutover on 2026-12-04: the configured Atlas database received additive validators 017 and 018; all 22 registered local media records were copied and checksum verified in the private R2 bucket, then switched and cleaned up individually. Their original expiry was retained. An independent private archive under `creatorpulse-archive/2026-12-04T10-19-25.599Z/` contains a manifest mapping original paths to verified objects, including generated artifacts and previously unregistered media. After verifying each archive object again, the matching generated copies were removed. This archive is separate from application-managed media and currently has no automatic expiration; it contributes to R2 usage. Runtime scratch now uses an absolute directory under `/private/tmp`, outside the repository. Library playback and Instagram publishing after this cutover require an end-to-end check.

Migration conflict and rollback paths were tested with simulated services, and the copy/rollback path was subsequently tested with an isolated MongoDB replica set and the private R2 test bucket. Backups and a controlled canary remain necessary before migrating user media.

STOR-01.6 update: an isolated local MongoDB 7 replica set passed strict-schema migrations 017 and 018 twice. The combined real-MongoDB/real-R2 synthetic copy and rollback passed. The guarded command below uses a unique temporary namespace and synthetic audio, performs an actual worker render, checks signed full and ranged reads plus unsigned S3-endpoint denial, then removes only its own objects. Its redacted evidence is written under `.ci-artifacts/stor01/`; a failed cleanup records its generated namespace for manual investigation. It does not prove that a separately configured public bucket domain is inaccessible.

```sh
STOR016_ALLOW_LIVE=true STOR016_R2_TEST_BUCKET=YOUR_PRIVATE_TEST_BUCKET npm run stor016:live-r2
```

The named test bucket must match `R2_BUCKET` in the private environment. The command requires configured R2 credentials and renderer binaries. It does not migrate or alter existing user media. On 2026-12-04 the test bucket passed the live smoke and a Chrome playback/range/expired-link check, and was empty afterward. The test bucket's local-origin CORS and 31-day export/eight-day narration and upload safety-net rules were verified. A $5 account budget alert was configured; it is informational, not a spending cap. Production origins, physical-device testing, backups and a controlled canary remain before rollout. Runtime storage remains local; the configured Atlas database was not migrated.

On 2026-12-16 LIVE-04 verified the production bucket's CORS, retention, signed delivery and synthetic cleanup. The production video database has the required storage validators and no existing exports. The live worker canary awaits free compute capacity.

## Verification and Definition of Done

- Adapter tests: upload/read/delete, missing objects, unsafe keys, corrupt/oversized streams, content types, timeouts, retries, multipart leftovers where applicable and credential redaction.
- Authorization tests: another creator cannot mint a link, enumerate media, migrate/delete objects or reuse a foreign project reference. Signed URLs never appear in durable application logs.
- Job tests: concurrent reservations, crashes between upload/publication, partial uploads, cancellation/deletion races, orphan cleanup, expired input, storage outage and safe retry without extra successful-export charges.
- Compatibility tests: old local records/exports, new R2 records, mixed-location reads, frozen historical manifests, caption/voice-path rendering and additive migrations rerun twice.
- Retention tests: seven-day audio versus 30-day output, repeated cleanup, job expiry and account deletion; UI clearly distinguishes expired source audio from retained final video.
- Isolated real R2 smoke: one existing fixture through upload, worker render, private playback/download, checksum verification and disposable-only cleanup. Reuse fixtures/saved consented audio; no new paid AI request is needed.
- Run relevant tests, types, lint and builds. Record browser/device playback/seek/download QA separately; this chat's existing no-browser-test instruction remains in force. Manual QA evidence is required before release, not inferred from API tests.
- Update TASK.md, this plan, product/design behavior docs, environment examples, schemas, deployment/readiness and backup/restore runbooks with final implementation/evidence. Completion requires independent review/QA; developer checks alone mean IMPLEMENTATION_COMPLETE.

## Rollout

Implement and test locally → isolated private test bucket → opt-in staging canary → verified migration → review/QA and controlled production enablement. Preserve existing local files, usage history and account data throughout. Change retention and storage selection only when the implementation is ready; no service restart or migration is needed for this planning task.

## Deferral — 2026-11-27

The owner postponed Cloudflare. The local storage path, retention and active configuration are preserved. Partial adapter/registry/migration/test work is archived privately in `.ci-artifacts/stor01/deferred-source/`; it is unfinished and must be reviewed against current source before reuse. Active R2 wiring and dependencies were removed. No cloud bucket/key/alert, schema application or media migration was completed. Account sign-in succeeded, but activation remained unverified; subscription state must be checked when resuming. A $5 alert would not be a hard R2 spending cap. No cloud or media deletion/cancellation was performed as part of deferral.
