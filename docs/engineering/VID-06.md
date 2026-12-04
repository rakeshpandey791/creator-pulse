# VID-06 — Creator video workspace

Implemented 2026-11-14. Independent review and browser QA are pending. The owner explicitly requested no browser testing in this chat; none was run. Regional automatic-caption quality remains unapproved under VID-04/VID-07.

## Creator journey

Open a completed script and choose **Create video**. An inline approval confirms that the creator has reviewed the current script. The approved snapshot contains the selected hook, edited script and CTA. Only completed, owned 30–60-second script assets are eligible. The new workspace opens at `/app/videos/:projectId`; the existing script flow and script-credit ledger remain independent.

1. **Add your voice:** read the saved script, record locally or upload MP3/WAV/M4A/WebM. Microphone access is requested only on Start recording. Blocked permission or unsupported recording offers upload. Takes stay on the device until **Use this recording**; they can be played or discarded first. Capture stops before the 60-second ceiling, rejects known short/oversized takes and releases tracks on exit. The server measures audio duration and validates it against the script. Upload is one file up to 10 MiB.
2. **Preview & edit:** after the durable narration job finishes, **Review recording & captions** attaches the normalized recording and editable draft. A manual fallback starts from the saved script and clearly says that these are not verified spoken words. It does not present rejected/wrong-script transcription as approved captions. Listen, seek, correct phrase text/timings, split captions and change diagram templates/headings/labels. Caption review is explicit and resets after edits or reopening the editor. The preview uses authenticated PNG frames from the same SVG/Sharp renderer as export, with local narration playback; it changes frames at scene/caption boundaries rather than requesting a network render on every animation frame.
3. **Export & download:** show real allowance, saved format and one export action. Queued, normalizing, transcribing, rendering, cancelled, failed and completed states are distinct. Actual frame counts drive render progress; unknown phases use an indeterminate indicator. A ready export has MP4 playback, measured file details, expiry and download. Older completed outputs are labelled when they do not include the latest edits. Re-download reads the existing file without starting another job.

Library includes owner-scoped video cards with progress/resume, preview/edit and download links. Newest projects come first using a stable creation-time/ID cursor, 20 projects per page. Files last seven days. Expired downloads are disabled and the creator can add a new recording. No system IDs appear in visible titles or rationale; they remain opaque routing references.

## Design verification

The six product-approved Stitch HTML files were retrieved before implementation. Desktop Voice/Preview and mobile Preview screenshots were inspected directly through Stitch MCP, without a browser. Exact screen IDs remain in [`SCREEN_INVENTORY.md`](../design/SCREEN_INVENTORY.md), project [CreatorPulse](https://stitch.withgoogle.com/projects/3503066722097683519).

The implementation reuses the existing sidebar, Paper Canvas/Saffron/Charcoal palette, native-script typography, 20px panels, 10px controls and 44px targets. Desktop pairs the script with recording, then vertical preview with the editor; below 768px both stack. Mobile actions stay in document flow so they cannot cover captions. Working indicators use opacity/transform and honor reduced motion. Changes to the design-system guidance are in [`DESIGN.md`](../design/DESIGN.md).

Stitch’s illustrative studio names, timing percentages, file sizes, “lossless” and free-re-export claims are not production promises. Visible copy reflects actual state and the VID-05 allowance rules. This is design-reference verification, **not** a passed pixel comparison or browser visual QA.

## Persistence, retry and privacy

Project edits autosave after a short pause with optimistic revision checks. Text remains editable while an earlier save is in flight; later edits are saved against the next revision. A creator/project-scoped local backup protects unsaved text, with a conflict recovery action instead of silently overwriting newer server data. Save errors stop repeated autosave attempts until correction/retry. Binary recordings are not stored in localStorage.

Mutation locks prevent duplicate clicks in the same tick. Recording uploads reuse their request key after a transport failure; explicit retries after terminal failure use a new key. Prepared exports retain a revision-scoped key across a failed request. Project creation supports an optional UUID `idempotencyKey`, preserving the legacy behavior of creating separate projects when no key is supplied. Reusing a key with another script is rejected. Existing saved projects are never reset by a retry.

Reopening reads durable jobs from the server. Polling is serialized, backs off to ten seconds, pauses in hidden tabs and stops after repeated failures or a bounded waiting period; the creator can Check progress again. Leaving stops local polling, not the durable worker. Binary fetches use bearer authentication and the existing shared token-refresh mechanism, never tokens in image/video URLs. Blob URLs and microphone tracks are released on replacement/unmount.

## API additions

All routes require authentication and existing ownership guards:

| Method | Route                                                     | Result                                                                                |
| ------ | --------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| GET    | `/v1/video/projects?cursor=…`                             | Bounded owner video Library and next cursor                                           |
| GET    | `/v1/video/projects/:projectId/workspace`                 | Saved project, redacted export/media metadata, owner jobs and processing availability |
| GET    | `/v1/video/projects/:projectId/preview?revision=N&time=S` | Private PNG using the export renderer; stale revision is 409                          |

`VideoController` uses existing project/media/export storage and VID-05 jobs. Read-only saved work and downloads remain accessible when processing is disabled. Source scenes are planned when a project is first created; editing/approval does not call Groq or Gemini. The existing idempotent video schema migration adds the owner/creation-time index for Library pagination. Reapply it through `npm run db:migrate` during normal deployment.

## Validation and remaining gates

- Rendered React tests run in jsdom using Testing Library, not source-string assertions: confirmed upload → manual caption review/edit → export/download, duplicate clicks, server job resume/cancel, revision conflict/local backup, permission denial, late permission cleanup, approval/request retries, expiry and edits during an in-flight save. Axe checks DOM semantics; color contrast/layout are excluded because jsdom cannot measure them.
- Actual HTTP tests verify authentication/ownership, private renderer PNGs, stale/invalid preview requests, read-model redaction, owner Library pagination, job status and repeat downloads with one allowance charge. HTTP export bytes are a transport fixture; the real MP4/FFmpeg evidence remains VID-05.
- Real isolated Mongo testing verifies strict schemas, repeated migrations/index creation, concurrent project-key retries, newest-first cursor pagination, ownership and workspace redaction. Only the disposable test container is removed.
- Browser test **authored, not executed**: `npm run test:e2e:vid06`. It covers a recorded WAV upload, editing, export/download, Library reopening, Axe, overflow and a screenshot baseline for desktop and mobile. It mocks API transport and uses a retained renderer-generated PNG; it is not an end-to-end Whisper/FFmpeg production test. Screenshot baselines still require generation and human review in the authorized browser QA window.

Before release, complete real microphone capture on supported phones, keyboard/screen-reader and color-contrast checks, responsive screenshots against the approved Stitch screens, real audio → worker → MP4 device playback, navigation/reconnection recovery and native-speaker caption review. VID-07 owns the integrated pilot release evidence. These gates are not waived by passing developer tests.

Recorded developer validation: `npm run check` passed with 259 tests and two opt-in skips; `npm run build` passed. The separate `VID02_MONGO_URI=… npx vitest run tests/vid02-mongo.test.ts` run passed against a disposable MongoDB with the added VID-06 persistence/pagination assertions and repeated migrations. Logs are retained in `.ci-artifacts/vid06/`. The UI/API tests use fixture processing results; they do not claim new Whisper accuracy, a browser-validated recording pipeline or new MP4 quality approval.

## Running the feature

The UI is implemented; processing remains VID-05’s explicit opt-in. API and worker need durable MongoDB, Redis, the shared absolute media root, the migrations and `VIDEO_JOBS_ENABLED=true`. See [`VID-05.md`](VID-05.md) for toolchain, capacity and retention configuration. This task does not restart the running application API, clear temporary user data or silently enable a production pilot. If processing is disabled, the workspace explains that state while retaining saved work/downloads.

Runtime follow-up (2026-11-14): the owner reported `Cannot POST /v1/video/script-revisions` from Add my voice. The live API process was still running the pre-video build. MongoDB connectivity and the running process’s Mongo connections were verified before restarting the API with the current build; no database reset was performed. The live route now returns the expected 401 for an unauthenticated probe, rather than 404, and health is OK. This confirms route registration, not an authenticated browser journey. Video processing remains separately opt-in.

Script-reference correction (2026-11-14): a subsequent 400 exposed a missed integration contract: generation creates asset keys as `operationId:script`, while video approval had incorrectly required a UUID. Approval now accepts that exact generation-scoped script key plus legacy UUID assets, preserving existing ownership/result-asset checks and strict UUID validation for generation/project IDs. The live Mongo video schema was expanded additively, the API rebuilt/restarted without a reset, and 11 focused contract/HTTP tests passed. The shared test fixture now uses the actual generated-key format; regressions reject sibling hook/CTA keys and keys from another generation. No browser tests were run.

## Local video QA startup

The manual QA block on 2026-11-14 was caused by disabled processing, an unset shared media root and no video queue consumer. The local development `.env` now enables processing and supplies absolute paths to the installed FFmpeg, FFprobe, Whisper executable and base model. API and worker share the same absolute `VIDEO_MEDIA_ROOT`. MongoDB and Redis must be reachable; this pipeline cannot run using the API's temporary in-memory fallback.

For a video-only local worker, after building the worker, run from the repository root:

```sh
npm run build --workspace @creator-pulse/worker
npm run video:worker:local
```

This command loads the root `.env`, requires `NODE_ENV=development` and `VIDEO_JOBS_ENABLED=true`, and consumes only video jobs. Use it alongside the web/API when the full worker is not running. Do not start it in addition to the full worker just to enable the feature. Restart the API after changing its video environment; refresh the video page to fetch the enabled workspace state. Keep API and worker on the same database, Redis and media root. Local macOS QA uses `h264_videotoolbox`; container deployments use their configured encoder/tool paths instead.

An authenticated HTTP check against the running API and dedicated worker passed with an isolated disposable account: approve saved script → create project → enabled workspace → actual 30-second WAV upload → local Whisper automatic captions (six phrases) → save caption timeline → PNG preview → MP4 export on the first attempt → two matching downloads. The MP4 was 3,699,337 bytes; allowance usage stayed at one after the repeated download. Only that QA account, its source fixtures and its video data were removed. Existing users, scripts and videos were preserved. Evidence: `.ci-artifacts/video-local-qa/smoke.json`.

This enables local functional QA. Browser microphone capture, device playback and native-speaker caption approval remain manual QA checks; public pilot release gates remain unchanged.

Recording confirmation follow-up (2026-11-14): the initial live smoke used WAV and missed that the host's render-only FFmpeg/FFprobe build lacked Matroska/WebM and Opus support. Chrome microphone recordings failed before duration validation, while the job response hid the cause behind a generic failure. The local tools were rebuilt with Matroska, MP3, Opus and Vorbis support. The local worker now checks required input demuxers before starting. The original stored Chrome recording decoded successfully without altering its project; its measured duration was 50.1 seconds against a 30-second target. Processing at its actual duration returned the expected manual-caption draft for Bhojpuri; this is not regional transcription approval.

The recorder now provides immediate upload status and prevents duplicate submission while pending, validates known take durations beside the confirmation button, retains invalid takes for playback, and stops new recordings near the script target instead of always allowing 59 seconds. Unknown browser media durations still receive authoritative server validation after decoding. Deliberate duration-validation errors survive job publication as `invalid_recording`; internal media-tool diagnostics remain private. Validation: 32 focused component/caption/job tests, worker build, web typecheck and targeted lint passed. No browser tests were run.
