# Professional explanatory video graphics — 2026-11-16

The [December update](#audience-focused-scripts-and-narration-linked-motion) describes the current style. The November sections record the earlier renderer and its verification.

The owner's 49.9-second inbox video had valid narration/captions but five asset-free scenes. A repeated generic panel did not explain the story either. This follow-up to VID-10 replaces that treatment with versioned, source-supported illustrations in the shared renderer, for both creator recordings and AI narration.

## Resulting behavior

New application-created storyboard projects use `saffron-v3`. Existing v1/v2 projects and immutable exports retain their renderer. **Refresh visuals** upgrades an existing storyboard project explicitly and preserves the recording, captions, scene timings and authored edits. Caption review and a new export are required for an updated download. Projects without source-span metadata can create a new video from their approved script. No narration or planning request is made by a visual refresh.

The exact inbox example has six distinct compositions: overloaded laptop inbox; a three-way sorting diagram; sender/subject focus; reply conversation, archive folder or schedule/calendar action; clear inbox; and the source's five-message challenge with a clock. Action emphasis follows the current caption where available, with scene-time progression as a fallback. Entrances, path drawing, message routing and restrained motion communicate changes rather than merely decorating a stationary slide.

The registry also covers food/preparation/cooking, transport/ticket entry, meetings/calendar, phone, notebook, savings and the existing monkey concept. Litti/chokha uses warm food colors, crust details and a separate chokha bowl. Source words select preparation, cooking or serving; unsupported topics receive native-text keyword cards rather than an unrelated object. This finite illustration library does not provide unrestricted generated footage, realistic exercise demonstrations or factual quantitative charts.

## Architecture and compatibility

- Contracts derive quoted labels and choose allowlisted objects using the approved scene source and script context. Provider-selected `none` and `sequence` no longer produce an empty illustration zone where a supported subject exists. Unknown topics receive the neutral concept layout.
- `editorial-inbox.ts`, `editorial-subjects.ts` and `editorial-motion.ts` contain trusted SVG geometry. User/provider text is never inserted as executable SVG; labels/titles/captions remain in the native-text layer, including Devanagari.
- Browser playback and FFmpeg export compose the same geometry and text slots. Reduced-motion previews settle immediately. No per-frame API or model request is introduced.
- New style and planner cache policy have separate identities. Saved v3 projects cannot downgrade to v2. Custom titles and stable source-span identity survive scene reorder and visual refresh.
- Additive, rerunnable migration `008_video_editorial.js` extends both project and nested export validators. It does not rewrite historical export manifests or media.

## Verification

The reference MP4 is rendered locally from its saved manifest and narration. Original AAC packet hashes are compared one by one after remuxing, preserving the approved audio exactly. Original downloaded media and saved historical exports remain intact. Private manifests and user content stay in ignored local artifacts; sanitized render/database evidence is retained under `evidence/`.

Regression coverage includes distinct six-scene storytelling, reply/archive/schedule variants, source-backed food phases, supported-topic and unknown-topic rendering, Hindi, reduced motion, exact native-text/vector frame composition, source identity after reorder, default v3 creation, explicit refresh, downgrade rejection and old export immutability. Actual decoded-frame inspection supplements component/renderer tests; it is not browser/device or native-speaker approval.

The previous VID-12 candidate remains historical evidence. These visual changes require renewed candidate-bound release checks and independent rendered-quality review before public rollout. Existing licensing, native-speaker, operational restore and browser/device release gates remain open. No new paid service, narration generation or account/allowance reset is part of this change.

### Applied verification

- **330 tests passed**, two existing opt-in skips; no failed tests. The first restricted run blocked HTTP listener tests; the permitted localhost run passed. Bounded test concurrency avoids contention with native image rendering.
- Workspace typecheck, full lint, architecture, secret scan, whitespace check and web production build passed. No browser automation ran.
- Actual H.264/AAC output: 720×1280, 30fps, 49.9 seconds; all **781 original AAC packets unchanged**. Eight decoded frames covering every story treatment were inspected. Rendering this local reference took approximately 21 seconds on this host, not a runtime guarantee. Zero AI/narration provider calls. [Render evidence](evidence/video-editorial-render.json).
- Development MongoDB accepted the rerunnable additive migration and legacy/v3 records, rejected invalid styles and v3 downgrade, and retained the reference recording/captions and old exports. [Database evidence](evidence/video-editorial-mongo.json).
- MongoDB and all queues were healthy/idle before reload. The full worker was reloaded before the API. No account, script, media, credit or narration-budget reset occurred. The referenced project was explicitly refreshed to v3; its historical downloaded export stays unchanged.

## Audience-focused scripts and narration-linked motion

2026-12-01

New storyboard projects use `saffron-v4` with shared geometry and text positions for browser playback and MP4 export. Water-cycle scenes animate evaporation, condensation, rainfall, runoff and infiltration in a landscape cross section. Explicit shoulder-roll instructions use directional motion around a seated figure. The existing food, transit, inbox and search illustrations sit in the new stage layout. Other topics use source-quoted comparison or step layouts when the text supports them and a focused title for other passages.

Narration can merge adjacent beats when one caption spans them. The next scene keeps its original source-beat ID and selects its own visual. Caption words focus the related step when the approved scene text supports it. Motion settles for reduced-motion playback.

The fallback planner uses blank lines in the spoken script to keep distinct visual beats together. In the Hindi water-cycle rehearsal, this kept condensation in its own scene and runoff and infiltration visible together where the narration covers both.

Migration `013_video_story_motion.js` adds the new style to project and nested export validators. Run it before deploying the new API and worker to a strict MongoDB environment. The **Refresh visuals** action upgrades a saved storyboard project and retains the recording, captions, timing and authored scene edits. Previous downloads retain their saved files. See [audience-focused generation](AI_GENERATION.md#audience-focused-script-writing).

Developer verification covered 399 passing tests and one opt-in skip, including real Mongo project and export validation. The migration ran twice in disposable MongoDB and was applied to the database used by the local app. The Hindi sample was rendered to a 30.93-second H.264/AAC MP4 at 720×1280 and 30 fps, with six inspected scenes. The sample uses an authored script and macOS Hindi speech. A separate live Litti Chokha draft completed and exposed awkward Hindi wording. The writing prompt was tightened after that run. Broader script quality and creator response still need review.

## Binary-search walkthrough — 2026-12-01

The 58.9-second English export described a sorted array, a target and a midpoint formula without naming binary search. Its long body scene therefore showed generic text cards. The current editorial renderer recognizes that combination and uses a single large row with numbered cells, zero-based indexes, a moving `MID` arrow and a bracket marking the active search range. Caption timings cue the formula, comparison and branch changes even within one long storyboard scene. The illustration derives each bound change and highlight from the sorted values and target. It can show an empty range for a missing target and avoids tweening in reduced-motion playback.

The attached example uses target 4 and a clearly identified illustrative array from 1 to 9. The midpoint values are 5, 2, 3 and 4. The source narration swaps the two bound updates. The renderer shows the correct rules, and script-generation guidance now states those rules for future algorithm explainers. Saved voice tracks and caption text can be edited using the existing workflow. See [VID-14](../project/TASK.md).

The attached export was rerendered from its saved manifest. Its AAC packet hashes match the original. A separate 34-second demo uses corrected local narration with timed captions. Encoded frames showed the midpoint formula, both branch directions and the final match. Both MP4s are 720×1280 at 30 fps. Typecheck, targeted lint and 50 tests passed.

## Reported search-video correction — 2026-11-16

The next reported video was a 55.867-second Hindi explanation of linear versus binary search. It exposed a coverage gap: no algorithm object existed, so generated concept labels such as “क्या / आपने / सोचा” appeared instead of a demonstration. The previous inbox example did not establish coverage for algorithm scripts.

Added a source-supported `search` illustration with two labelled lanes, sequential scanning, binary midpoint probes, eliminated ranges and the found target. The drawing runs a correct search over a **sorted 16-item demonstration array**, targeting 26: 13 linear inspections versus four binary probes (indexes 7, 11, 13, 12). It is explicitly labelled as a demo; it does not claim measured timings or a benchmark over the script's one million items. Caption mentions emphasize the corresponding algorithm lane. Hindi and English use native shaped text.

Scene resolution now requires local evidence or a matching, explicitly related action within a known topic family. It no longer chooses the first object mentioned elsewhere in the script. Generated concept labels are repaired from useful source phrases; unrelated question/connector words are excluded. Authored scene labels/headings remain intact. Migration `009_video_search_diagrams.js` additively permits the new asset for both projects and immutable export manifests. The planner and renderer cache identities change to prevent reuse of outdated compositions.

The exact reported project was refreshed through the existing service with its original script, narration, captions, headings and timings preserved. Existing exported files and quota counts were not rewritten. A local MP4 was rendered with the saved narration and zero provider calls. See `evidence/video-search-relevance.json` for final verification.

Applied validation for the search correction: 333 full-suite tests passed, two opt-in skips; an additional saved-export-at-zero-allowance test passed independently. Typecheck, full lint, production web build, architecture/secret/whitespace checks passed. The exact 55.867-second script rendered locally in approximately 24 seconds with its saved narration and 19 captions unchanged. All four beats now resolve to the search illustration. Native-text contact frames and an actual encoded frame were inspected. Migration 009 ran twice, accepted new/legacy data and rejected an unknown asset. The API and full worker were reloaded after healthy storage and idle-queue checks. The owner's local allowance of 10 is active: three used, seven available; production capacity remains protected at three. No counters, credits, narration budgets or original exports were reset. Browser/device QA and independent visual approval remain pending.
