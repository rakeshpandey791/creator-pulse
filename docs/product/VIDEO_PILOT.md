# Script-to-video pilot

**Decision date:** 2026-11-13  
**Status:** VID-01–VID-06 implementations recorded, including durable jobs and creator UI; six video-flow designs product-approved on 2026-11-14. VID-07 technical evidence/release gate is implemented. Release remains **NO-GO** pending independent review, browser/device QA, native-speaker caption/sync review, coordinated backup restoration and product/engineering sign-off. No paid adapter, billing or public pilot is enabled.

**Task IDs:** VID-01 through VID-07 in `../project/ENGINEERING_TASKS.md`.

**Proposed extension (2026-11-15):** professional script-relevant motion and optional ElevenLabs narration are specified in [VIDEO_UPGRADE_PLAN.md](VIDEO_UPGRADE_PLAN.md), with proposed VID-08–VID-12 tasks. This awaits product approval; the approved scope below and release gates remain in force. ElevenLabs free-tier use is not a commercial narration license.

## Approved scope

Convert an approved creator script into a 30–60 second vertical explainer with animated diagrams, the creator’s recorded/uploaded narration, editable synchronized captions, preview and MP4 download. Start with one visual style and reusable opening, numbered-step, comparison, timeline and closing templates. Do not invent quantitative chart values or new factual claims to fill a diagram.

The tools must support an initially free workflow. No paid video-generation, caption, voice or AI API is required. Free software does not mean free hosting: local rendering/transcription consume CPU, memory, disk and electricity. Public hosting capacity must be measured and funded separately. This pilot is an additive release, not evidence that existing MVP launch gates are complete.

## Creator journey

1. From a completed script, choose **Create video**. Use the current saved script revision, language and duration.
2. Record narration while reading the script, or upload an audio file. Explain microphone permission and offer upload if permission is denied. Keep recording local until the creator confirms upload. Re-recording must be possible.
3. Preview the planned video and captions. Allow caption corrections, scene-label edits and selection of supported diagrams. No general-purpose timeline editor in the pilot.
4. Choose **Export video**. Show actual queued/rendering/completed/failed states, progress where measurable, and a clear explanation while transcription is running. Allow leaving and reopening the project.
5. Download the vertical MP4 from the project or Library. Re-downloading an unchanged export does not start another render.

If narration falls outside 30–60 seconds or does not fit the chosen script duration, ask the creator to re-record, shorten the script or choose a permitted duration. Never silently truncate speech or infer duration from text alone.

## Technology decisions

| Capability                   | Initial tool                                         | Constraint                                                                      |
| ---------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------- |
| UI and API                   | Existing Next.js/React and NestJS                    | Extend current ownership/authentication boundaries                              |
| Scene plan                   | Deterministic script segmentation and template rules | Works without Gemini, including during quota exhaustion                         |
| Diagrams                     | React/SVG and versioned template registry            | Validated data only; no AI-generated executable code                            |
| Preview/rendering            | Shared SVG/Sharp composition and FFmpeg encoding     | Implemented VID-03 alternative; Remotion is not a runtime dependency            |
| Encoding/audio normalization | FFmpeg                                               | Record build/license configuration and codec decisions                          |
| Narration                    | Browser recording or audio upload                    | No paid or unofficial speech service dependency                                 |
| Captions                     | Self-hosted Whisper                                  | No hosted transcription API; actual regional-language quality must be evaluated |
| Queue                        | Existing BullMQ and Redis-compatible infrastructure  | Dedicated bounded render queue; protect existing script jobs                    |
| Metadata                     | Existing MongoDB                                     | Versioned projects, media metadata and export jobs                              |
| Files                        | Local filesystem in development/private pilot        | Portable storage interface; never store MP4/audio bytes in MongoDB              |

The implemented runtime uses the source-built LGPL FFmpeg/SVG alternative documented in [`VID-01.md`](../engineering/VID-01.md), with actual H.264/AAC evidence from VID-03/VID-05/VID-07. Remotion was evaluated but is not a dependency. The owner's individual eligibility confirmation applies only to that earlier feasibility check; any future adoption/organization change requires a new eligibility review. No paid dependency is activated.

Whisper software is MIT licensed; inference still needs local compute. Prefer phrase-level captions initially. Hindi/Hinglish must be evaluated with real recordings; Bhojpuri and other regional languages are not promised accurate transcription without native-speaker evidence. Provide editable captions and a manual phrase-timing path if transcription is unsuitable. Bundle appropriately licensed fonts supporting the target scripts.

VID-04 implements local normalization/transcription with a base model, review-required captions and manual timing fallback; see [`VID-04.md`](../engineering/VID-04.md). The public Hindi benchmark failed the required output-script check and is gated to manual correction. Genuine Hinglish and native-speaker approval remain mandatory; technical test success does not imply regional speech accuracy. VID-05 now stages WAV/WebM/M4A/MP3 jobs, and VID-06 supplies the record/upload confirmation and editable caption UI. VID-07 requests shorter native Whisper phrases and versions the caption cache; it does not infer word timestamps or approve regional accuracy.

## Pipeline and interfaces

Approved script revision → validated scene plan → confirmed narration upload → audio validation/normalization → caption transcription/timing → preview edits → immutable export manifest → queued render → file inspection → downloadable MP4.

Define replaceable ports for `ScenePlanner`, `Transcriber`, `VideoRenderer` and `MediaStorage`. Store source-script revision, template version, caption revision, narration hash and render settings in the export manifest. Cache by these inputs; edits invalidate affected assets only. Caption-only edits reuse narration and transcription. Gemini can be an optional future planner, never a prerequisite for export.

VID-03 implements shared PNG preview/export composition and deterministic scene planning; see [`VID-03.md`](../engineering/VID-03.md). H.264/AAC fixtures are verified without browsers or AI calls. The font profile supports Latin/Devanagari and blocks unsupported glyph profiles. VID-05/VID-06 add durable worker integration and creator UI. VID-07 retains 30/45/60-second composition controls plus an actual offline English Whisper-to-video case; neither substitutes for human regional caption/sync approval.

Metadata collections and strict validators/indexes are implemented in VID-02; see [`VID-02.md`](../engineering/VID-02.md). An additional `video_script_revisions` collection saves explicitly approved script text before project creation:

- `video_projects`: creator, idea/script reference and snapshot, duration, language, scene/caption revisions and state.
- `video_media`: creator/project ownership, storage key, media type, hash, measured duration, size and expiry.
- `video_exports`: creator/project/revision, idempotency key, queue phase, output reference, progress, safe error and allowance reservation.

Authenticated project creation/read/update, upload jobs, immutable export preparation/start/status, private previews, Library resume and guarded downloads are implemented. Every media/export lookup enforces creator ownership; media tools receive validated local files, not arbitrary URLs or shell fragments. Uploads remain bounded to 10 MiB and measured 30–60 seconds; confirmation and normalization are part of the current flow.

## Limits and operating policy

Proposed pilot defaults, configurable before release: three successful exports per creator per month, 30–60 seconds, vertical 720×1280 MP4, one active export per creator, one render worker initially, and seven-day generated-media retention. These are application limits, not provider quotas or a promise of unlimited free hosting. Expiry must be visible; retain text project metadata separately under the existing account-retention policy.

Reserve an allowance atomically when export starts; settle once on success and release once on failure/cancellation. Duplicate clicks and queue redelivery cannot double count. Define stale-job recovery and reconciliation before launch. Keep this video allowance separate from existing three-credit script generation; no silent changes to script balances.

VID-05 enforces byte/time/disk/queue bounds, one worker, bounded transient retries and explicit cleanup. VID-07 limits the production cohort to ten configured creator IDs, three successful exports each per UTC month and a global ceiling of 100 successes per UTC month. Production startup requires explicit invitations; exceeding the reviewed monthly bounds is rejected. No invitations or runtime enablement were applied in this task. Capacity policy and go/no-go evidence are in [`VID-07.md`](../engineering/VID-07.md).

No AI-generated cinematic clips, AI voice/cloning, paid storage subscription, stock-media subscription, direct social publishing, music catalogue, arbitrary video editing or public cloud scale commitment in this pilot. Future paid adapters may add AI narration, generated clips, higher resolution and hosted workers after separate approval and cost measurement.

## Delivery and evidence

1. VID-01: Stitch desktop/mobile design, tool/license check, local capability benchmark.
2. VID-02: ownership-scoped contracts, metadata, media storage and revisions.
3. VID-03 and VID-04: template renderer and voice/caption processing in parallel after contracts.
4. VID-05: durable export orchestration, usage limits and recovery.
5. VID-06: integrate recording, preview/editing, progress and Library/download UI against approved Stitch screens.
6. VID-07: output quality, regional-language review, resilience, cost and pilot release evidence.

Acceptance requires an actual 30- and 60-second media export, inspected dimensions/audio/caption timing, restart recovery, ownership tests, quota/double-settlement tests, and a full run with Gemini and all paid providers disabled. Benchmark CPU/memory, wall time and output size on named hardware; do not promise render latency before this evidence. Browser/component/accessibility/visual evidence is required for release, but browser testing remains deferred in this chat per user instruction. Document outstanding evidence rather than marking it passed.

## Reference sources

Checked during planning on 2026-11-13; recheck eligibility before adoption:

- [Remotion license and pricing](https://www.remotion.dev/docs/license/pricing)
- [FFmpeg licensing/build considerations](https://www.ffmpeg.org/legal.html)
- [Whisper MIT license](https://github.com/openai/whisper/blob/main/LICENSE)
- [Remotion caption tooling](https://www.remotion.dev/docs/captions)

Cloud storage, AI voice and hosted rendering are future options, not free-pilot dependencies. No payment account or external service is created by this plan.

## VID-09 storyboard extension (2026-11-15)

The owner approved the VID-08 motion sample and requested VID-09. New application-created projects now use source-grounded semantic planning through Groq/Gemini, with a conservative text fallback and optional persisted storyboard/timing metadata. The model selects groups and relevant registry assets; title text comes from approved source quotes. Automatic caption alignment requires matching source speech; manual/estimated or custom timing remains explicit. Existing projects and renderer remain compatible. See [VID-09.md](../engineering/VID-09.md). The default semantic planning deadline is eight seconds per provider; previews/edits/downloads do not regenerate the plan or narration. VID-10 visual templates and VID-11 generated narration remain unimplemented. Existing release and native-speaker/browser gates remain open.

## VID-10 motion extension (2026-11-15)

New storyboard projects render with `saffron-v2`: relevant allowlisted illustrations, restrained source-related motion and a genuine typography fallback. Preview uses shared local vector motion beneath renderer-produced native-text/caption pixels; export uses the same composition. No per-frame network rendering. Existing v1 storyboard videos have an explicit **Use updated visuals** action in the editor, saving a new revision and preserving prior exports/recordings/edits. Historical projects without storyboard metadata can create a new video from their reviewed script. See [VID-10.md](../engineering/VID-10.md). Voice synthesis remains VID-11; no public release or regional speech approval is implied.

#### Refreshing existing storyboard visuals

In Preview & edit, use **Refresh visuals** to rebuild source-grounded diagrams for an existing storyboard video, then review and export the new revision. Older-style projects use **Use updated visuals**. Recording, caption text/timing and custom edits are retained; earlier downloads stay available. Comparisons require two labels quoted from the script; otherwise a readable opening composition is used. Supported animal portraits are conceptual illustrations and do not establish anatomical or factual differences.

#### VID-11 generated narration

Choose voice now offers My voice and AI voice. AI voice is an explicit opt-in: select an available voice/pace, consent to ElevenLabs processing and character usage, generate, listen, then use the take. The actual measured 30–60-second duration is shown before accepting. Caption/diagram editing and export reuse the saved audio. Existing recordings remain safe until replacement; My voice remains the default. Unsupported languages and unavailable configuration retain recording/upload. Local AI voice is non-commercial testing only with attribution, restricted to the approved creator and a configured free-allowance cap. See [VID-11.md](../engineering/VID-11.md) for usage accounting, configuration, evidence and pending pronunciation/device review.

#### VID-12 integrated release evidence

The existing video readiness command now also requires candidate-bound VID-12 motion/voice-path evidence. Six synthetic 30/45/60-second exports are technical controls, not a replacement for real speech or human quality approval. Hindi/Hinglish native-speaker sync review, independent rendered-quality review, browser/device QA, coordinated backup restoration and commercial narration rights remain mandatory release gates. Local non-commercial testing remains available while public/commercial rollout is no-go. See [VID-12.md](../engineering/VID-12.md).

#### Narration failure recovery

A failed narration remains a saved result; reading it never starts another synthesis. Check saved takes refreshes its status. Editing the script or switching to creator recording/upload remains available. A new paid-character attempt requires explicit preparation, renewed consent and sufficient allowance. Failed duration messages show the actual AI audio length and 30–60-second requirement; audio is never silently cut. Prior successful takes remain available until their ordinary expiry.

#### Edit or regenerate before narration

The Choose voice screen includes **Edit or regenerate script**. Edit the words free, or explicitly use **Regenerate script · 3 credits** with instructions and a target length. Review/approve the result to open a new video copy, then choose/generate its voice. Existing recordings and downloads stay with the original video. Script generation and narration use separate allowances. The earlier local 2,000-character test cap was raised within the verified provider free allowance; real provider limits and non-commercial restrictions still apply.

## Professional graphics correction (2026-11-16)

New storyboard projects now default to `saffron-v3` for creator and AI voices. Scenes use relevant fixed illustrations and source-quoted labels: an inbox story progresses through overload, sorting, concrete actions and a clear inbox; food/travel/meeting passages receive supported variants. Unsupported subjects retain a neutral keyword composition. Existing storyboard videos upgrade with **Refresh visuals**, followed by caption review and a new export. Audio, captions, timings, custom edits and earlier downloads are preserved. No additional narration generation is required. See [visual behavior and evidence](../engineering/VIDEO_VISUAL_QUALITY.md). Public release and independent visual/device approval remain pending.

### Search diagrams and local QA allowance correction (2026-11-16)

Algorithm videos now have a labelled sorted-array demonstration for linear versus binary search. Unsupported scenes use relevant source keywords rather than graphics borrowed from an unrelated part of the script. An exhausted export allowance shows its reason and renewal date, with a refresh action and access to completed downloads. For continued local testing, the owner selected **10 exports/month**; three existing uses are retained, leaving seven available. This local configuration does not change the production pilot's three-export bound or narration/script allowances.

### Planned R2 Standard storage — 2026-11-26

STOR-01 proposes private cloud storage for video/audio, with project metadata remaining in MongoDB. New cloud exports would be retained for 30 days and narration for seven days; Library would show expiration and explain that re-rendering requires source audio after it expires. Existing local seven-day behavior remains active until implementation. The plan includes source-preserving migration, temporary authorized playback/download links, bounded capacity and cleanup, with existing script/narration/export allowances preserved. Account-wide free allowances can incur overages. See [CLOUDFLARE_R2_PLAN.md](../engineering/CLOUDFLARE_R2_PLAN.md). Status: NOT_STARTED; no cloud service or product behavior changed by task creation.

R2 update (2026-11-27): STOR-01 is DEFERRED by the owner. The proposed cloud retention/delivery changes are inactive; local storage and existing seven-day retention remain in use.

STOR-01.4 update (2026-12-04): retention and expiry UX are implemented in source. New R2 exports are intended to remain available for 30 days, with recordings available for seven; existing local media retain seven-day availability. Library shows the video and recording separately, including expired exports. A private R2 test bucket passed synthetic checks; the application remains on local storage pending a controlled cutover.

### Narration quota behavior — 2026-11-29

AI voice defaults to provider-managed quota. Script length remains visible, but the app no longer blocks Generate narration because of a lifetime application character counter. Actual ElevenLabs quota/account errors still apply. Deployments can explicitly opt into separate app budgets with ELEVENLABS_ENFORCE_APP_CHARACTER_CAPS=true. The provider-managed UI does not promise unlimited/free narration. Usage history and duplicate-request protection remain; no quota reset or provider plan change is made.
