# VID-08 — Storyboard, motion and narration design specification

**Started:** 2026-11-15, owner instruction `VID-08`.  
**Scope:** design specification, Stitch review drafts, isolated renderer motion specimen and provider licensing decision. Production planner/templates/narration integration remain VID-09–VID-11. New screens and motion require product review before those tasks proceed.

## Design and simple flow

Source: [upgrade plan](../product/VIDEO_UPGRADE_PLAN.md), [video design system](../design/vid08/DESIGN.md), existing approved VID-01 screens. Voice choice is a single decision inside step one, not another wizard: **Choose voice → Preview & edit → Download**.

- **My voice:** default for existing projects; retain record/upload, target-duration feedback and explicit upload confirmation. The creator can listen/discard before upload.
- **AI voice:** small locale-compatible shortlist, pre-generated samples and explicit Generate narration. Show approved script and provider-processing disclosure. Show real remaining allowance when configured; a missing provider configuration is unavailable, not “free/unlimited.” Selection alone never synthesizes.
- **Listen and confirm:** approve the generated take before replacing an existing one. A new voice/script/settings combination is a new generation; an unchanged retry resumes the owned request/cache where safe. Preserve edits and recordings until replacement is confirmed.
- **Preview:** actual voice badge (My voice or AI voice), one vertical preview, short scene list, editable caption text/timing and a review checkbox. Changing a relevant caption/scene invalidates prior review. One Export video CTA.
- **Download:** reuse existing allowance, durability, expiry and Library behavior. Voice generation has its own budget, distinct from successful MP4 exports.

State wording: Uploading your recording / Generating narration / Matching captions / Preparing visuals / Rendering video. Use real phases and frame counts, not synthetic progress. Quota error: “AI voice is unavailable. Record your voice instead.” Ambiguous synthesis timeout: “We’re checking whether your narration was created. Please don’t generate it again yet.” Duration error explains measured versus target time and offers pacing/script correction without trimming. Unsupported language offers My voice; never silently translate Bhojpuri into Hindi.

## Storyboard contract for VID-09

This is a specification, not a new runtime schema. Proposed version `storyboard-v2` includes source script ID/hash, planner version, language, source narration revision/hash, measured duration and ordered scenes. Each scene contains:

| Field              | Rule                                                                                      |
| ------------------ | ----------------------------------------------------------------------------------------- |
| `sourceSpan`       | Exact start/end offsets into the approved script; retain original source text             |
| `purpose`          | Hook, explain, process, compare, sequence, action or close                                |
| `template`         | Registry-allowed geometry only; no executable AI output                                   |
| `assetKey`         | Locally bundled/licensed registry illustration, or none for typography fallback           |
| `title` / `labels` | Short grounded phrases; preserve words/graphemes; never add factual claims                |
| `phraseRefs`       | IDs in reviewed narration timing, not invented evenly divided offsets                     |
| `start` / `end`    | Derived from measured phrase timing; positive, monotonic, contiguous whole-video coverage |
| `motionCues`       | Allowed entrance, emphasis, connector and exit primitives referencing actual objects      |
| `provenance`       | Script, planner, style, asset and timing versions for deterministic caching               |

Reject invalid keys, unsupported claims/numbers, impossible timings or overfull labels. Model routing reuses Groq primary/Gemini fallback. If planning fails, preserve the script and use clear semantic text; do not substitute an unrelated “professional” illustration. Replan only on source changes; changing diagrams must not regenerate narration.

Timing sequence: approved source → chosen voice → measured/reviewed phrase alignment → finalized scene cues → preview → immutable export manifest. Storyboard drafts can be prepared concurrently with audio, but final timing waits for actual audio. Caption alignment must match source/normalized text explicitly. Review required for pronunciation and uncertain transcription.

## Motion grammar for VID-10

Keep the current SVG/Sharp/FFmpeg renderer and 720×1280/30fps initial output. Default approximately 4–8 semantic scenes over 30–60 seconds; the short review fixture uses three 10-second illustrative beats and is not the final planner's scene-count acceptance evidence.

- Entrances: translate 16–24px with ease-out cubic, 350–650ms, opacity 0→1; settle before the key phrase.
- Semantic movement: move a phone away when the script says to remove distraction; reveal the selected notebook task when it is mentioned. No continuous idle oscillation.
- Process: connectors and stage emphasis follow phrase boundaries, with at least 1.5 seconds to read a label. Phrase-driven timing takes precedence over a fixed animation cadence.
- Transitions: restrained 150–250ms fades between related scene states; no spinning, bounce or excessive zoom. Label and object move as one unit.
- Layout: margin ≥48px, title y90–270, illustration y300–890, captions y934–1178. Check actual font bounds; shorten visual labels with approved wording instead of shrinking captions below legibility.
- Reduced motion: settle objects immediately and preserve timing/reading order. Preview and export use the same composition/version; static PNGs cannot prove animation quality.

Registry begins with hook/title, steps/process, comparison, sequence/timeline, supported object/action and closing. Food scenes depict ingredients/preparation; finance scenes depict supported buckets/comparisons without invented amounts; education scenes use notebook/phone/sequence; exercise scenes require explicitly described movement and suitable reviewed assets. No unsupported anatomy/movement demonstrations.

## Narration commercial/free-test decision

**Decision:** design an optional ElevenLabs adapter; leave live synthesis disabled until account eligibility, limits and licensing are confirmed in VID-11. Eligible free-tier testing is non-commercial and requires attribution. Commercial CreatorPulse/monetized/client output needs an eligible licensed plan/agreement. Offering a free CreatorPulse allowance does not make provider commercial rights free. Do not assume upgrades retroactively license free-generated output. This task creates no provider account, subscription, key or usage.

Use server-side API credentials. Check account-supported models/voices and Hindi/Hinglish pronunciation before choosing defaults. Prefer speech-with-timestamps for captions; validate character-to-source mapping and measured duration, with local transcription/manual fallback. API output formats vary by plan: select an available format then normalize locally. Free requests do not imply enterprise zero retention. Provider disclosure occurs before generation.

Budget policy: account-configured character cap and creator cap, atomic reservation, owned cache, request fencing and no automatic overage. A render retry reuses audio. An ambiguous provider timeout must be reconciled rather than blindly reissued. Voice generation cost and export allowance remain separate ledgers.

Official references checked 2026-11-15: [usage/attribution](https://elevenlabs.io/text-to-speech), [speech with timing and format/retention constraints](https://elevenlabs.io/docs/api-reference/text-to-speech/convert-with-timestamps). No commercial plan purchase was authorized by `VID-08`.

## Review artifacts and validation

`scripts/vid08-sample.ts` produces a 30-second silent motion specimen using the existing renderer's actual text/caption previews, a review-only SVG diagram overlay and the same FFmpeg encoding toolchain. It changes no production templates/routes, records or provider calls. This isolates a proposed visual direction before VID-10. Source is reproducible; output/evidence live under `.ci-artifacts/vid08/`.

Review sample beats: phone moves away from notebook → a single task is highlighted → preparation/work/break objects reveal progressively. Hindi labels/captions use the existing licensed font. Silent, hand-authored timings demonstrate motion/readability only; they are not generated narration, real speech sync or semantic-planner quality evidence.

Validation must inspect actual exported format/duration and representative decoded frames. The expected format is H.264, 720×1280, 30fps, 30 seconds. Retain file hash, frame count and elapsed time. Product approval of the sample and new Stitch states remains pending. No browser/device QA or native-speaker pronunciation approval is claimed. Existing pilot release gates remain open.

### Recorded developer result

- Four canonical Stitch screens are linked in [SCREEN_INVENTORY.md](../design/SCREEN_INVENTORY.md) and attached to the existing project canvas. Additional generated alternatives are not the implementation reference. Editorial corrections were saved into desktop screen HTML; original screenshot thumbnails may retain earlier copy and are not final-copy evidence. Mobile preview inspection identified header density as a remaining design/implementation QA concern. These remain review drafts, not approved pixel specifications.
- Sample `.ci-artifacts/vid08/vid08-motion-review.mp4`: H.264 720×1280, 30fps, 900 frames, 30 seconds; 1,503,610 bytes. SHA-256 `9c0c3f351718b7921b1d4da1dfbeaf659714bb34bf0c064125212d0d807df256`. Frame composition/encoding run 31.87 seconds on this host; not an SLA. Contact sheet and a decoded MP4 frame were inspected for Hindi glyphs, diagram relevance, caption placement and absence of text overlap. Human temporal-motion approval is still pending.
- Evidence retained in [vid08-motion.json](evidence/vid08-motion.json). Reproduce with `npm run vid08:sample`; local hardware encoding may need host access. The script imports the existing shared renderer; it does not modify it. Silent specimen intentionally makes no voice-quality claim.
- Targeted ESLint, worker TypeScript build, formatting and diff checks passed. No broad project suite was repeated for this isolated specification/sample change; no browser tests ran. The application's running API/worker and customer projects were not altered.
- Review requested: four new voice/preview drafts and the motion direction. Stitch also suggested follow-up export-screen review and mobile alignment checks; export redesign is outside VID-08 and remains deferred to integration/design review. No optional playback drawer was added.

Product follow-up (2026-11-15): the owner approved the motion sample (“sample looks good to me”) and requested VID-09. This records motion-direction approval only; it does not assert approval of every Stitch-screen detail or browser/device QA.
