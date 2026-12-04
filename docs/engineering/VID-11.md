# VID-11 — Creator or generated narration

**Date:** 2026-11-15  
**Status:** Implementation complete; native-speaker pronunciation/sync and independent device/manual QA pending. Local activation is non-commercial testing only.

## Creator experience

Choose voice → Preview & edit → Download. Existing videos default to **My voice**, preserving recording/upload behavior. **AI voice** shows a configured shortlist, existing sample playback, pace, character allowance and explicit consent before sending the approved script to ElevenLabs. Selecting a voice or playing its sample makes no synthesis request. Generation shows indeterminate activity and blocks duplicate actions. No voice cloning or silently substituted regional language is supported.

Listen to the complete generated take, then explicitly choose **Use this AI voice** (or **Use AI voice instead**). The saved recording is not replaced by selecting or generating a voice. Saved takes recover on reload. The selected audio joins existing scene/caption editing, review, export allowance and Library. AI-generated narration and its non-commercial restriction remain identified in the workspace. Caption/diagram edits and repeated downloads reuse existing audio.

Targets are not TTS duration guarantees. AI audio must measure 30–60 seconds, without truncation. Its actual length and original target are displayed before acceptance. Explicitly using the take fits scene/caption timelines to measured speech. Renderer duration flexibility is limited to owned ElevenLabs media matching the attached approved script revision/hash. Creator recordings retain their ±2-second target checks. Out-of-range AI audio requires explicit pacing adjustment or script editing/new generation; no rewrite, speed alteration of audio or automatic regeneration occurs.

## Integration

- `NarrationSynthesizer` port / ElevenLabs adapter: server-only credentials, multilingual-v2 default, fixed timestamp endpoint and MP3 format, configured voices, bounded response size and 35-second provider timeout. No provider retries or Groq/Gemini routing for speech. Existing text-model routing remains unchanged.
- Audio reuses the existing FFmpeg normalization/analysis pipeline. Strict character alignment must reproduce approved source text, have valid monotonic timing and fit measured audio. Readable phrase captions retain provider timing. Invalid alignment becomes an honestly labeled manual draft; the editor provides estimated text/timing for correction. Source-grounded storyboards consume verified provider phrases after attachment. Pronunciation quality is not certified by schema validation.
- Media stores provider, voice/model, speed, approved source/revision, synthesis hash, timing provenance and declared license. Immutable export snapshots retain that metadata. The synthesis key includes owner/project, source, settings, provider-key fingerprint and license so later commercial configuration cannot silently reuse a free-generated take as newly licensed audio.
- API: authenticated owner-scoped `GET/POST /v1/video/projects/:projectId/ai-voice`. Generation also requires existing video-pilot processing access. It uses a bounded request, not a new worker queue. Leaving/restarting during the request does not trigger a new generation; check saved takes. An old pending reservation is shown as unconfirmed after 90 seconds and held conservatively.

## Usage, durability and recovery

`video_synthesis` uses versioned MongoDB compare-and-swap to reserve account and per-creator characters atomically. Generation is disabled without durable MongoDB, a key, declared license, configured samples/voices and nonzero caps. One pending request per creator, identical owned-request caching, idempotency conflict checks, a 500-record pilot bound and document-size bound prevent uncontrolled requests. Caps are lifetime application reservations, not monthly provider allowance promises or automatic resets. Operators must account for other clients using the same ElevenLabs account and keep caps below available allowance. No automatic billing/upgrade is configured.

Definitive provider rejection releases its reservation. Network/timeout/ambiguous provider failures and processing failures retain it because characters may already have been charged. Retrying the same request only reads its recorded state. A deliberate **Prepare a new take** action, renewed consent and a new key permit another generation with a clear usage warning. Old audio stays available until its ordinary expiry. Account deletion removes owned synthesis records; expiry removes associated take text/media references through existing worker cleanup, preserving aggregate budget consumption. Concurrent cleanup cannot overwrite reservations without advancing the ledger version.

Migration **007_video_synthesis.js** creates the validated ledger and additively extends media, nested export narration and job output schemas with optional synthesis provenance. It is rerunnable and does not rewrite customer media/projects. API Docker image now includes the existing FFmpeg tooling for this server-side normalization path; provider credentials/configuration are passed only to the API.

## Configuration and local activation

See `.env.example`: `ELEVENLABS_ENABLED`, `ELEVENLABS_API_KEY`, `ELEVENLABS_LICENSE`, `ELEVENLABS_TEST_CREATOR_IDS`, `ELEVENLABS_MODEL_ID`, `ELEVENLABS_VOICES_JSON`, and account/creator character caps. Voices require account-available IDs, supported language codes (`hi`, `hinglish`, `en`) and existing HTTPS sample URLs. Configure only pronunciation-tested voices for release; unsupported languages offer creator voice rather than Hindi substitution.

The owner explicitly approved non-commercial local testing. Read-only account verification reported a **free plan, 10,000 characters available initially**. Local activation is restricted to that creator, with a **10,000-character hard account/creator cap** (raised from 2,000 at the owner's later request within verified free allowance). One account-available multilingual voice is marked as a test voice; its existing sample is in English and is not presented as a Hindi pronunciation sample. Hindi/Hinglish native-speaker approval remains required. The supplied credential is stored only in ignored `.env`.

Free-account generated audio is non-commercial and requires ElevenLabs attribution. The UI obtains explicit non-commercial consent. A paid/license-appropriate account and newly licensed generations are necessary before commercial/monetized/client use; upgrading later does not relicense old takes. Existing recordings and their rights are independent of this provider setting. No zero-retention claim is made: provider default logging applies.

## Evidence and limitations

The one approved live Hindi request reserved 437 source characters (the provider reported 350 billed characters) and returned 32.1364 seconds of audio for a 45-second target. The captured response was reused to verify normalization, 13 provider-timed caption phrases, persisted provenance, duplicate reuse and an actual 720×1280 MP4 without another provider generation. An initial disposable fixture was removed by normal inactive-account cleanup; the service now handles disappearing projects/reservations safely, and the final fixture used an active disposable account. Only fixture data was cleaned; the real creator's records and earlier downloads were preserved.

Sanitized evidence: [vid11-live.json](evidence/vid11-live.json). Local non-commercial review sample: `.ci-artifacts/vid11/hindi-narration.wav` and `hindi-narration-test.mp4`. These are development artifacts, not commercial deliverables. Automated tests cover alignment, quota, concurrency, license-cache boundaries, timeout/rejection handling, duration compatibility, explicit generation/playback/replacement, recovery keys and authenticated routes. No browser/device or native-speaker test is claimed. VID-12 owns broader integrated quality/release evidence.

## Provider references checked 2026-11-15

- [Speech with character timing](https://elevenlabs.io/docs/api-reference/text-to-speech/convert-with-timestamps)
- [Models and supported languages](https://elevenlabs.io/docs/overview/models)
- [Account voice discovery](https://elevenlabs.io/docs/api-reference/voices/search)
- [Free-plan usage and attribution](https://elevenlabs.io/text-to-speech)
- [API pricing](https://elevenlabs.io/pricing/api)

Final validation: **309 automated tests passed; two opt-in skips**. API/worker typecheck, web typecheck and production build, targeted lint, architecture, secret and Compose smoke checks passed. Migration 007 applied twice. After confirming MongoDB connectivity and idle video queues, API and full worker were reloaded with the feature. Saved customer data was preserved.

### Manual QA correction — narration failure recovery

A real Hinglish script of 198 words produced 69.566984 seconds of audio, outside the 30–60-second policy. The Generate button remained visible and re-read the cached failure, making clicks appear ineffective. The refresh action also retained its selected stale take instead of replacing it with updated server status.

The UI now separates initial generation from checking a saved result. Failed/unknown takes show a clear heading and recovery actions: edit the script, switch to creator recording/upload, or deliberately prepare a new narration with renewed consent. Pending/ready/failed take refreshes update the selected result by ID. New generation is blocked when the remaining allowance cannot cover the script, including after a failed attempt; saved-take checks remain available. Errors and usage limits appear beside the relevant action. New duration errors identify **AI narration**, its measured seconds and the required range rather than instructing creators to re-record system speech.

The exact existing provider audio was retrieved from history and measured, without a synthesis request. Only the saved failure message was corrected. Existing audio, reservations and caps stayed unchanged: the test account's app allowance had only 29 characters remaining, so another 1,062-character attempt was not allowed. Shortening the approved script is required to fit this case; speech was not trimmed or sped up. The existing non-commercial restrictions remain in force.

Regression coverage includes failed-result controls, insufficient allowance, switching to creator voice, updated saved-take status and deliberate regeneration with renewed consent. The existing measured-duration, quota, timing and recording regressions remain in force. This source change invalidates earlier candidate-bound VID-12 release approval/evidence; it does not waive pending release gates.

Recovery-fix verification: 318 automated tests passed, two opt-in skips; API/worker typecheck, web typecheck, web production build and targeted lint passed. The updated processor rejected the exact retained 69.6-second take with the measured AI-specific error. No browser tests or new synthesis ran. API was reloaded after confirming MongoDB connectivity; creator recordings, provider caps and usage counters were preserved.

Local test access update (2026-11-15): the owner explicitly requested access for an additional active creator account. Its ID was added to ignored `.env` and the API reloaded. The account owns the video in the reported access-restriction screenshot. Non-commercial restrictions and aggregate/per-creator character caps remain in force; adding access does not reset the shared allowance (29 characters remaining at verification).

### Inline script revision and artificial-cap removal

The owner requested script regeneration from the video screen and removal of the low local allowance restriction. **Edit or regenerate script** now opens an inline editable script, revision instructions and target-length selector. Manual edits do not spend generation credits. **Regenerate script · 3 credits** explicitly uses the existing owner-scoped generation API/credit ledger and Groq/Gemini worker; it does not synthesize voice or replenish narration allowance. Progress is bounded and the returned operation is recoverable on reload. New content is shown for review; only explicit approval creates a new script revision/video copy using existing approve/create endpoints and idempotent project creation. Source recordings/exports are not overwritten. Creator voice and script operations are interlocked during work.

The provider account was checked read-only: free plan, 10,000-character limit, 1,578 used and 8,422 remaining. Local account/creator caps now use 10,000, preserving 1,971 reserved characters and yielding 8,029 app characters. This removes the former 2,000-character artificial restriction without disabling provider/cost protection, changing billing or resetting usage. The cap is still conservative application accounting, not a real-time mirror of external clients' provider spending. Existing non-commercial/test-account restrictions remain.

Regression tests cover inline manual editing/approval, regenerated-source approval, no automatic paid actions, existing-video preservation and in-flight operation recovery. Original quota, recording and AI voice regressions remain in force. Changing script creates a new project so earlier immutable narration/export snapshots stay coherent. Candidate-bound release evidence needs revalidation after this source change.

Inline-revision validation: 321 automated tests passed with two opt-in skips; web typecheck/production build and targeted lint passed. Script/pace fields use the existing responsive form styling. API reloaded with the updated cap after durable MongoDB verification. No live script or narration generation was triggered by the implementation/tests, and no usage reservation was reset.

### App quota dead-end correction — 2026-11-29

The reported 849-character script was blocked by an app balance of 213. A read-only ElevenLabs subscription check reported a free-account limit of 10,000 with 7,831 used (2,169 available), so this was an artificial local ledger limit, not an exhausted provider account. No narration was generated for verification.

Runtime configuration now defaults to provider-managed quota. `ELEVENLABS_ENFORCE_APP_CHARACTER_CAPS=true` explicitly opts into the existing account/creator application budgets; otherwise those caps do not disable voice configuration, reject generation or block the UI. The API returns `remainingCharacters: null` in provider-managed mode, meaning unknown/provider-managed rather than unlimited. The UI shows script length and the quota source instead of an invented remaining balance. ElevenLabs may still reject requests at its actual quota or account limits.

Existing usage counters and reservations are retained for audit/idempotency, with no credit or allowance reset. Consent, non-commercial access, ownership, bounded payloads, one-request synthesis and uncertain-response protection remain unchanged. Explicit app-budget mode retains its prior enforcement behavior. Regression tests cover exhausted historical counters, duplicate requests, unchanged usage history and an enabled consented Generate narration CTA in provider-managed mode.

Applied verification for the quota correction: targeted synthesis/component tests, workspace typecheck, full lint and web production build passed. The development API reloaded automatically after the source update and returned healthy; loaded configuration has AI voice enabled and app character caps disabled. MongoDB connectivity was verified before checking runtime health. No synthesis, balance edits, provider subscription changes or account resets were performed. Independent manual QA remains pending.

Local access update (2026-11-29). The additional owner-approved account was resolved to its active creator ID and added to `ELEVENLABS_TEST_CREATOR_IDS` in the ignored local environment file. The development stack was reloaded and the app configuration verified eligibility with one configured voice. No synthesis request was made.

English language support (2026-11-29). English is selectable in setup, profile settings and the script format step. English drafts use the existing English narration and caption review capabilities with a configured voice that advertises `en`. Migration 010 adds the stable English taxonomy entry without rewriting existing languages or profiles. The local ElevenLabs voice already lists English, Hindi and Hinglish. Native-speaker release review remains pending for English.

English verification covered the live local catalog, the development MongoDB reference row, script language override, and English voice eligibility with no synthesis request. Typecheck, targeted lint and all 351 automated tests passed, with two skips.

### Real ElevenLabs credit shortfall

The reported English take needed 1,005 credits with Multilingual v2. The provider reported 9,915 of 10,000 credits used and confirmed that the configured voice was available. The failed take had released its app reservation. Its saved generic message came from the adapter's coarse HTTP error mapping.

Eligible Multilingual v2 voice options now expose read-only ElevenLabs credit balance and reset date when the subscription endpoint allows access. The adapter caches that read for 30 seconds and clears it after synthesis. The panel shows a shortfall and the recording alternative. The balance is informational, and the existing app-budget opt-in and provider authority remain in place. Legacy and current quota error codes produce a specific message and release the local reservation for a definitive provider rejection. No narration request was required to verify the account balance.
