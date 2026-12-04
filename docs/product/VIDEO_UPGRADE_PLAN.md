# Video quality and generated narration proposal

**Date:** 2026-11-15  
**Status:** VID-08 design/specimen work authorized on 2026-11-15. Production implementation and provider activation await design/motion review.

## Findings

Code review found that `packages/video/src/planner.ts` divides scripts into short text chunks, groups five per scene and distributes scenes evenly across duration. Default templates are opening/steps/closing regardless of meaning. `templates.ts` supplies generic icons, small floating movements and step-marker reveals. Text is composited separately from moving diagrams. The renderer already produces actual 30 fps frames and shares composition with PNG preview. Improve this architecture before considering a replacement rendering framework. This review does not claim a new rendered-video or browser quality assessment.

## Proposed experience

Keep three steps: **Choose voice → Preview & edit → Download**. Voice options are **My voice** (existing recording/upload) and **AI voice** (a small language-appropriate shortlist). Preserve creator voice as the default for existing projects. Show pre-generated voice samples, then explicitly confirm generation from the approved script. Explain that the script is sent to ElevenLabs. Let the creator listen, approve or deliberately regenerate; do not lose an existing take on selection changes. No voice cloning in this scope.

Both paths join existing caption/scene editing, render jobs, export allowances and Library. Show actual preparing-visuals, generating/uploading-voice, syncing-captions and rendering stages. Quota, timing and processing failures need specific messages and one recovery action beside the relevant CTA.

## Relevant storyboards and professional motion

Add a versioned storyboard containing source-script spans, scene purpose, template, allowlisted illustration/icon, short labels, phrase references and motion cues. Use existing Groq-primary/Gemini-fallback routing for structured planning. Validate its schema and grounding; never execute generated SVG/code, introduce unsupported facts/numbers or use arbitrary external assets. Cache by script/planner/style revision. If semantic planning fails, use a coherent text layout without claiming an unrelated illustration is relevant.

Begin with hook/title, steps/process, comparison, sequence/timeline, supported object/action illustration and closing/CTA. Aim for approximately 4–8 scenes for 30–60 seconds, adapted to speech. Preserve words and ideas instead of dividing text by character count. Full speech belongs in captions; scene labels remain brief. Charts require approved script numbers.

Examples: meal preparation can show ingredients and preparation steps; savings can show income/expense buckets when the script describes them. Mobility content should demonstrate only the movements actually specified; use neutral action cues otherwise.

Retain SVG/Sharp/FFmpeg, 720×1280 and 30 fps initially. Add controlled easing, scene entrances, phrase-synchronized emphasis, progressive connectors and restrained transitions. Move related labels with their objects. Protect reading time, native-script shaping, caption safe areas and reduced-motion behavior. Match preview/export and benchmark additional render cost. Remotion/Lottie or paid video generation are not required by this proposal.

After plan approval, revise Google Stitch voice-choice/preview states and produce a short motion sample from the actual renderer. Approve the motion sample before expanding templates: a static design cannot establish animation quality.

## Generated narration and timing

Introduce a server-side `NarrationSynthesizer` port with an ElevenLabs adapter, separate from text-model routing. Store source, voice/model/settings, script revision, synthesis hash and timing provenance. Keep API credentials server-side. Choose the model and voices through an account-specific Hindi/Hinglish pronunciation trial. Do not promise Bhojpuri support or silently substitute Hindi.

Prefer ElevenLabs' speech-with-timestamps endpoint. Convert character timings into readable phrase captions, validating text correspondence, monotonic times and actual audio duration. Use existing local transcription/manual correction when alignment is invalid or unavailable. Existing creator recordings retain Whisper/manual caption support. Anchor visual events to actual phrase timing instead of evenly dividing the video.

30/45/60 seconds are targets, not guaranteed TTS lengths. Measure the output and fit scenes to acceptable measured speech. When the existing duration policy is exceeded, offer explicit pacing adjustment or script editing before regeneration. Never silently truncate speech, rewrite approved text or regenerate in an unbounded loop. Preserve old projects until explicitly upgraded.

## Free testing and usage limits

ElevenLabs' free plan is for non-commercial use with attribution; it is not a license for commercial CreatorPulse output or monetized/client videos. Separate eligible free-tier testing from public commercial use, which needs an appropriate licensed plan/agreement. CreatorPulse can offer a free user allowance while funding its provider account. Do not assume a later upgrade retroactively licenses free-generated audio.

Use account-verified configurable character budgets, per-creator limits and a hard shared account cap. No automatic overage/upgrade. Narration credits are separate from successful-export allowance: synthesis may consume provider credits even if rendering fails. Diagram edits and downloads reuse audio. Reserve budget, cache identical owned requests and prevent duplicate clicks. Distinguish rejection from an ambiguous timeout that may already have consumed credits; never blindly repeat synthesis. On exhaustion, offer creator voice and preserve work. Explain provider processing accurately; free API use does not imply enterprise zero retention.

## Delivery proposal

| Task   | Scope                                                                                                 | Status/dependencies                                      |
| ------ | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| VID-08 | Storyboard/motion specification, Stitch revisions, motion sample and free/commercial decision         | IMPLEMENTATION_COMPLETE; design/motion review pending    |
| VID-09 | Semantic storyboard planner, Groq/Gemini routing, validation, relevance fallback and phrase alignment | IMPLEMENTATION_COMPLETE; review/QA pending               |
| VID-10 | Professional motion templates, native-script typography and shared preview/export                     | IMPLEMENTATION_COMPLETE; review/QA pending               |
| VID-11 | Voice-source choice, ElevenLabs adapter/timing, usage budgets, caching and recovery                   | IMPLEMENTATION_COMPLETE; non-commercial test; QA pending |
| VID-12 | Integrated visual/audio quality, regression, resilience and release evidence                          | IMPLEMENTATION_COMPLETE; independent QA/release pending  |

Deliver small reviewable increments: motion sample first, one topic with both voice paths second, broader templates/languages after quality review. Update `docs/project/TASK.md` and affected product/design/engineering documents with every behavioral change.

Acceptance: relevant fitness/food/education/finance visuals; actual 30/45/60-second exports for both voice paths; human Hindi/Hinglish pronunciation and caption-sync review; no overflow; preview/export consistency; quota/timeout/duplicate-call failures; old-project and creator-voice compatibility; measured render cost. Retain ownership, retention, recovery and allowance tests. Browser/device QA remains separately authorized; no browser tests in this planning task. Existing public-pilot release gates remain open.

## Sources checked 2026-11-15

- [Free-plan usage and attribution](https://elevenlabs.io/text-to-speech)
- [API pricing and allowances](https://elevenlabs.io/pricing/api)
- [Speech with character timing API](https://elevenlabs.io/docs/api-reference/text-to-speech/convert-with-timestamps)
- [Rights after a subscription ends](https://elevenlabs.io/docs/help-center/account/general/what-happens-to-my-content-after-my-subscription-ends)

VID-09 update (2026-11-15): owner approved the VID-08 motion specimen and requested semantic planning. Implemented source-grounded group/asset selection with locally derived text, provider fallback and narration timing provenance. Details and current live provider limitations are in [VID-09.md](../engineering/VID-09.md). This does not enable VID-10 visuals or ElevenLabs. Four new Stitch drafts retain their own approval gate.

VID-10 update (2026-11-15): the approved motion direction is implemented in the versioned renderer and animated preview, with a compatible explicit upgrade for existing storyboard projects. Previous exported files stay unchanged. Validation and limitations are in [VID-10.md](../engineering/VID-10.md); generated narration is not activated.

VID-11 update (2026-11-15): the owner requested implementation and approved non-commercial local testing. The voice choice, explicit generation/listen/replace flow, timestamp captions, bounded durable budgets and recovery are implemented. Measured 30–60-second AI speech can be explicitly accepted at its actual duration; creator recordings retain their prior policy. See [VID-11.md](../engineering/VID-11.md). Native-speaker Hindi/Hinglish review and commercial licensing remain open; earlier proposal findings/status above are historical.

VID-12 developer validation (2026-11-15): all six synthetic voice-path duration controls, current-renderer replay of retained real Hindi narration and full project check/build passed. 315 tests passed. No new TTS calls or customer-data changes. Actual-speech duration coverage, independent/native-speaker/device reviews, coordinated restore and commercial rights remain required; readiness is no-go. See [VID-12.md](../engineering/VID-12.md).
