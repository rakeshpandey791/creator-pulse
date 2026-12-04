# VID-09 — Semantic storyboards and narration phrase alignment

**Date:** 2026-11-15  
**Status:** Implementation complete; independent review and QA pending.

## Authorization and boundaries

The owner approved the VID-08 animation sample and requested VID-09. That authorizes semantic planning/timing implementation. It does not record blanket approval of every new Stitch screen, activate ElevenLabs, implement VID-10 motion templates, or waive public-pilot gates. Existing SVG/Sharp/FFmpeg rendering and old saved projects remain compatible.

## Implemented behavior

New projects created through the application receive optional `storyboard-v2` metadata. The API uses the existing `JsonAiClient`: Groq first, one Gemini fallback, then a conservative local text plan. An independent per-provider deadline defaults to eight seconds via `VIDEO_STORYBOARD_TIMEOUT_MS`; no provider retry loops. Existing busy confirmation now says it is preparing scenes and prevents duplicate clicks.

The model chooses consecutive whole-sentence source groups and an evidence-supported allowlisted visual key. It never supplies executable diagrams, arbitrary URLs, invented title text or timing. Exact UTF-16 source spans, word-safe short source quotes and conservative template selection are constructed/validated locally. This deliberate extraction boundary replaced a less reliable live trial that asked the model to quote Hindi labels itself. The trial returned paraphrases/overlong labels and correctly failed validation.

Scene metadata includes source coverage/hash, versioned cache key, mode/provider, source spans, titles/labels, asset keys, phrase references, narration hash and timing status. It covers the entire approved source in order without gaps or overlaps. The allowed asset registry is none/phone/notebook/ingredients/savings/sequence, each requiring lexical evidence in its own source span. Unsupported assets, unknown output fields, dropped source units and invented/executable data are rejected. Compare/sequence geometry requires explicit source evidence. Asset keys are planning metadata for VID-10; this task does not promise upgraded illustrations in the old renderer.

Fallback uses whole sentence units and quotes on word boundaries, no invented visuals, at most eight scenes and readable provisional timing. Short scripts can have fewer than four scenes. Full script remains in the approved source/captions; visual labels are excerpts, not a reconstruction of every spoken word. An unbreakably long first word receives a request to shorten it.

## Cache, ownership and recovery

Successful plans are reused from persisted projects by creator plus cache key. The key includes script text/language/duration, planner/extraction/style revision, provider mode and configured models. Another creator cannot read the plan. Shared in-flight work prevents duplicate provider calls within an API process. A bounded 100-entry process cache bridges concurrent persistence and cools down fallback requests for 60 seconds; successful entries last five minutes. Failed/fallback plans do not become a permanent persistent cache hit after provider recovery. Existing idempotent project keys and revision checks remain in force. Separate API processes may independently plan a cold source; a distributed AI-request lock is not claimed.

Provider failures emit a safe structured reason without prompt, source text, keys or raw provider diagnostics. A stored plan records `ai` versus `fallback`; generated scene titles do not contain system IDs. Creator edits to diagram wording remain explicit edits and are never silently regenerated on autosave.

## Audio alignment

The shared contract helper maps source spans onto narration phrase times only when the full normalized caption transcript matches the script. Normalization preserves word boundaries and numeric decimal/grouping forms; “now here” is not “nowhere,” and 1.5 is not 15. Source beats crossing a single spoken phrase merge into one scene rather than producing overlapping timestamps. Very short unreadable scene intervals keep a provisional plan. Start/end coverage includes the complete measured 30–60-second recording.

The browser uses automatic draft timings when attaching a new recording. Manual fallback captions remain provisional. The API independently checks captions against the durable owned automatic narration job and actual media hash before recording `phrase_aligned`. Client-supplied timestamps alone cannot establish that provenance. Intentionally edited scene content is preserved; custom timing/content is marked `custom`. Phrase alignment is technical timing metadata, not native-speaker accuracy or final caption approval. Existing caption review before export remains required.

Old projects without storyboard metadata keep the existing attach/edit/render path. No historical project is rewritten. New storyboard metadata survives saves and immutable export snapshots. Replacing narration or changing captions never initiates a fresh AI planning or synthesis call.

## Database and rollout

Migration `004_video_storyboards.js` additively extends strict project and nested export-manifest validators with optional bounded metadata and adds the creator/cache lookup index. It is rerunnable; existing required fields and strict unknown-field rejection remain. `db:migrate` and isolated database smoke order include 004 after 002/003. Running 002 manually after 004 must be followed by 004 again, as the normal migration command does.

The development Atlas migration was applied twice and checked with disposable project/export fixtures only: legacy schema compatibility, new metadata persistence, nested exports, cache lookup and rejection of unknown storyboard properties passed. No customer data was reset. Evidence: `docs/engineering/evidence/vid09-mongo.json`.

## Validation and limitations

- Seven new tests exercise source coverage, executable/invented/unrelated output rejection, Hindi/Hinglish fallback, phrase alignment, lexical/numeric mismatch, cross-phrase merging, Groq-invalid-output → Gemini routing, owned persistent cache, duplicate requests, quota/unavailable fallback, fake/offline mode, edited-scene preservation and custom timing.
- Existing complete non-browser suite run: 278 passed; five HTTP tests were blocked solely by sandbox localhost restrictions, then all five passed on the authorized localhost rerun. Two opt-in tests skipped. Subsequent structural-prompt/cache changes passed the final seven storyboard tests and ten existing component tests. No browser tests ran.
- API/worker TypeScript build, web TypeScript check, targeted ESLint and architecture boundary checks passed. No production renderer or TTS adapter changed.
- A live Hindi fixture request reached Groq. The original label-generating prompt was rejected for non-extractive output. After changing the model boundary to structural choices, the latest check received Groq HTTP 429 and Gemini did not complete within deadline, exercising safe fallback. That direct Hindi fixture attempt did not produce an AI plan. A subsequent authenticated end-to-end English-reference check on the restarted API did create `storyboard-v2` in `ai` mode and completed audio upload → automatic captions → preview → actual MP4 export → repeat download. Its record does not identify the winning provider, so it is not claimed as Groq-specific success. Routing validation also has deterministic tests. Evidence: `docs/engineering/evidence/vid09-provider.json`.
- VID-10 supplies the approved motion/illustration upgrade; VID-11 supplies generated narration. Native-speaker pronunciation/sync, browser/device QA and existing release gates remain outstanding.

### Applied runtime verification

The API was gracefully restarted after confirming durable MongoDB connections and applying the additive migration; no data reset occurred. The authenticated live flow created a new AI-planned project, transcribed real 30-second reference audio into six caption phrases, returned a PNG preview, exported a 2,416,953-byte MP4 on the first attempt and downloaded identical bytes twice with one successful-export allowance. All disposable test account/source/video records were cleaned. Existing user data was preserved. Evidence: [vid09-http.json](evidence/vid09-http.json). This successful English fixture does not establish Hindi pronunciation, animation-quality or browser/device approval.
