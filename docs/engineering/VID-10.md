# VID-10 — Relevant motion templates and animated preview

**Date:** 2026-11-15  
**Status:** Implementation complete; independent review and manual/browser/device QA pending.

## Scope and authorization

The owner requested VID-10 after approving the VID-08 motion sample and requesting VID-09. This task implements that visual direction, not ElevenLabs narration or a public launch. The established [video design system](../design/vid08/DESIGN.md), approved sample and existing preview/editor reference were read before changes. New Stitch screen details retain their own review status; the only additional editor action is a secondary, explicit visual-version upgrade inside the existing editor panel.

## Versioned renderer

New application-created storyboard projects use `saffron-v2`. Existing `saffron-v1` projects/manifests retain their original renderer, including prepared/finished export snapshots. Migration 005 extends strict project/nested export validators with the new style enum; it does not rewrite records or files. The migration is rerunnable and is included after 002–004 in the database workflow.

Existing v1 projects that already have a VID-09 storyboard expose **Use updated visuals** in Preview & edit. It is disabled during dirty/saving/active work, uses the same ownership/optimistic revision checks, saves a new revision, preserves narration/captions/scene edits, and requires caption review again. Previous downloads remain available as older exports. Older projects without source-grounded storyboard metadata should create a new video from the approved script; no unrelated asset is inferred retroactively. No downgrade or arbitrary template version can be posted through this action.

V2 consumes VID-09's registry metadata with a second relevance check against its exact source span. A single matching source title identifies the beat; ambiguous/custom-unmatched titles use typography rather than guessing an illustration. That conservative behavior can remove an illustration after a creator changes a title. Source/asset metadata is never executable SVG or an external URL.

Registry: a phone moving away, a notebook task highlight, ingredient containers, a savings wallet, and connected sequence stages. Comparison, steps/timeline and closing use the same controlled visual language. No invented financial amounts, quantitative charts, exercise demonstrations or generic floating document/check icons. An asset-free plan is a deliberate readable typography composition.

Motion entrances use cubic ease-out over 550ms, small source-related movements and restrained staggered reveals; every illustration settles rather than oscillating indefinitely. Labelled layouts use fixed anchors, and object geometry scales into the upper illustration zone where necessary so labels remain separate. Captions retain their safe lower zone. Native Devanagari uses the existing licensed font; v2 wraps whole words and reports text that cannot fit rather than silently clipping it. This does not expand the current Latin/Devanagari font profile to every regional script.

## Shared preview and export composition

`packages/video/src/motion.ts` is a browser-safe export containing only allowlisted geometry and pure time-based composition. The renderer imports the same module. No Sharp, filesystem, MongoDB or model client enters the browser bundle; the Next production build verifies that dependency split.

The authenticated PNG preview additionally accepts `layer=foreground` for v2: transparent native-text/caption pixels from the actual renderer. Ownership, saved revision, media expiry and time checks are unchanged. Unknown layers and foreground requests for v1 are rejected. The normal PNG endpoint remains a complete composed frame.

The browser places the shared animated vector background under that transparent foreground. It follows the actual narration playback time, updates locally up to 30fps only while playing, and respects reduced-motion preferences. Server requests occur on scene/caption/revision changes, not each animation tick. The SVG source is a data URL made exclusively from validated fixed geometry; user labels stay in the server-rendered PNG. At the end of playback the last scene/caption remains visible. Reduced-motion preview intentionally settles the same composition immediately; export's existing reduced-motion renderer option is independently testable, not a new persisted user export preference.

Tests compose the browser-safe SVG and foreground and compare them byte-for-byte with renderer preview frames for every asset. Actual encoded MP4 frames are also decoded and compared to the preview with a lossy H.264 tolerance. Network delivery at caption/scene boundaries and low-powered phone playback still need manual/device QA; the component tests do not establish zero frame latency in a browser.

Cache/export identity includes the immutable manifest and its template version, so v1/v2 exports cannot share content hashes. Existing queue policy/retry/allowance semantics remain unchanged. Upgrading visuals does not regenerate narration or invoke an AI provider.

## Verification and evidence

- New motion tests cover relevance/unknown asset rejection, meaningful time variation followed by stable holds, reduced-motion stability, exact foreground composition parity, Hindi rendering, all supported diagram types and v1 compatibility.
- Component tests cover local time-driven SVG changes without per-frame network calls and explicit upgrade only after a creator action. Service regression verifies an old prepared manifest stays v1 after a project upgrade.
- `npm run vid10:smoke` renders 30/45/60 seconds through the actual renderer and FFmpeg. All outputs have H.264 720×1280/30fps and AAC audio. The six-scene fixtures cover every registry asset; synthetic tone is a tooling fixture, not narration-quality evidence. A silent `motion-review.mp4` derivative is provided for visual review.
- Retained [renderer evidence](evidence/vid10-render.json) includes output bytes/hashes, 900/1350/1800 frames, per-output run time and decoded-frame pixel differences. Mean absolute RGB differences are approximately two of 255. These host measurements are not a performance SLA. Contact sheet and decoded frames were inspected for layout, distinct object relevance and native text.
- Real development MongoDB migration/persistence checks passed twice, preserving legacy style support and allowing new style/nested exports. Only randomly owned disposable fixtures were inserted/deleted. [Database evidence](evidence/vid10-mongo.json).
- API/worker types/build, web typecheck/production build, targeted lint, architecture and diff checks passed. The complete non-browser suite is recorded separately below. No browser tests ran.

## Runtime verification

The compatible worker is restarted before the API that creates v2 projects, after applying migration 005. No customer records/media are cleared. The live authenticated upload/transcription/preview/export/download check uses a disposable account and removes only its own data. The final result is recorded below. Existing creator-voice workflows, usage limits and retention remain in force; AI narration is VID-11.

### Regression result

The complete final non-browser suite passed **291 tests**, with **two opt-in skips**. One existing HTTP regression initially caught a missing await in the new PNG dispatch; it was fixed so invalid preview times still return 400. Live testing then exposed the existing ledger/projection readiness race. Terminal status reads now idempotently publish the owned, unexpired output projection before announcing ready, and return a retryable service response if publication is temporarily unavailable. A failure-injection regression verifies download metadata is repaired and successful-export allowance is not double-counted. Neither correction changes an existing exported file.

A transient network change caused Atlas TLS failures during the final restart and stopped the full worker. The owner switched back to the original connection; Mongo ping succeeded, the API was reconnected and the full worker restored. The queued disposable narration job resumed with its first processing attempt; no queue reset or customer-data deletion was used. A redundant dedicated video-only worker was removed once the full worker was available.

### Final applied result

Authenticated live v2 creation and actual 30-second audio processing passed after connectivity restoration: automatic captions (six phrases), full PNG and transparent foreground preview, H.264/AAC export on the first attempt and identical repeated downloads with one successful-export allowance. Output: 2,202,516 bytes, SHA-256 `5c6d013c800801996e6f7f5fe63755ccfb69b166f8164fcd8bc3520c79dc2c39`. The test account and its source/video/media records were removed; no customer data was reset. [Live evidence](evidence/vid10-http.json).

Publication is also monotonic: a stale queued/rendering or older reconciliation snapshot cannot replace a newer completed export projection or clear its output reference. Both memory failure-injection and real Mongo checks verify this guard, including one-time allowance settlement. The final API and full worker were reloaded with this protection after the successful live render/download check. Runtime services are left running against restored MongoDB/Redis. Browser/device animation and native-speaker review remain pending.

### Export defect correction — subject graphics and empty comparisons

The owner's exported 30.73-second MP4 exposed two real-content defects: an unsupported monkey subject fell back to typography, and comparison beats with no labels rendered empty cards. A broad Hindi food matcher also treated animal eating as an ingredient illustration. These were missed by the original fixture matrix.

Source-grounded monkey illustrations are now allowlisted. Animal passages cannot select ingredient graphics from eating references. Comparison labels are extracted from the same source span; a comparison without two grounded labels becomes an opening composition rather than empty containers. Portraits are neutral conceptual illustrations, not evidence of species-specific anatomy. Preview and export resolve the same geometry and labels. Planner cache policy is versioned to avoid reusing the previous mappings. Migration `006_video_subjects.js` additively extends both project and nested export asset validators; it is rerunnable.

Existing storyboard projects expose **Refresh visuals** in Preview & edit (v1 retains **Use updated visuals**). The explicit action repairs source metadata, saves a new revision and invalidates export identity while preserving narration, captions, scene timings and custom edits. It makes no AI/narration requests. Previous downloads remain immutable; review and export the refreshed revision to obtain a corrected MP4.

The exact owner-provided video was re-rendered with the saved narration, then muxed with the original AAC packets unchanged. Its original file and saved export were preserved. [Sanitized render evidence](evidence/vid10-visual-fix.json) records dimensions, codecs, duration, hash and populated comparison labels. Private script/media manifests remain in ignored local artifacts. Corrected output was visually inspected. Regression tests cover the Hindi subject, wrong ingredient selection, empty comparison fallback, preview/export parity and explicit refresh preserving edits/audio/captions. This repair does not change provisional caption timing or certify the script's factual claims.

Applied verification for this correction: **293 tests passed, two opt-in skips**; targeted lint, API/worker typecheck and web typecheck passed. Six frames decoded from the corrected MP4 were inspected, and all 481 original AAC packets matched exactly. Migration 006 passed twice against development MongoDB. After confirming durable connectivity and idle queues, the API and full worker were reloaded successfully. No browser testing, customer-data deletion or original export replacement occurred.

### Professional explanatory graphics follow-up — 2026-11-16

The later inbox export still had five asset-free beats. A new `saffron-v3` style now supplies distinct explanatory scenes and grounded subject coverage for both voice paths, with explicit existing-project refresh and preserved legacy exports. The original v2 behavior above is historical. See [VIDEO_VISUAL_QUALITY.md](VIDEO_VISUAL_QUALITY.md) for current behavior, compatibility, exact-video evidence and remaining review gates.
