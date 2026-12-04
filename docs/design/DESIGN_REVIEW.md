# CreatorPulse Design Review

**Status:** Generated drafts awaiting user review  
**Screens approved:** Six video-flow drafts only, explicitly approved by the owner on 2026-11-14; historical MVP approvals remain as recorded below.

## 1. Review checklist

### Product alignment

- [x] Discovery is the central experience.
- [x] MVP screens exclude direct publishing and connected social accounts.
- [x] Evidence, score explanations, freshness and competition are represented.
- [x] Hooks, scripts and CTAs are part of the idea workflow.
- [x] Credits, usage limits and subscription states are represented.
- [x] Optional feedback is represented.
- [x] Seven launch languages and the approved launch niche set are represented in content/context requirements.

### UX quality to verify in prototypes

- [x] First useful idea is reachable quickly on mobile in the generated Today variant prompt; visual review remains pending.
- [ ] Feed cards communicate value without excessive density.
- [ ] Evidence limitations are understandable.
- [ ] Score dimensions are accessible without color dependence.
- [ ] Script generation progress and failure recovery are clear.
- [ ] Credit cost is visible before generation.
- [ ] Language switching does not cause accidental content loss.
- [x] Desktop and mobile layout intent preserves the same primary action in the generated prompts; visual review remains pending.
- [ ] Empty, loading, partial-data and error states are visually coherent.
- [ ] Typography renders all seven supported languages reliably.
- [ ] Location permission is optional, explicit, coarse-grained and removable.
- [ ] Local trend cards show source, freshness, active location and evidence limitations.
- [ ] Gemini trend interpretation is visibly separated from source observations.
- [ ] The creator can provide a one-sentence brief before full script generation.
- [ ] Weak or unavailable local coverage falls back clearly without fabricated certainty.
- [ ] New-script flow uses one question per step, onboarding defaults and one clear primary action.
- [ ] Hindi/Bhojpuri or the selected regional language is primary in labels and examples.
- [ ] The creator can understand the pipeline without seeing model, retrieval or prompt terminology.
- [ ] Slow-connection, retry and preserved-draft states are clear and non-destructive.
- [ ] The design leaves room for optional voice input without making it a required dependency.

## 2. Stitch artifacts

- Screen inventory: `SCREEN_INVENTORY.md`
- Design system: `DESIGN_SYSTEM.md`
- User flows: `USER_FLOWS.md`
- Decisions: `DESIGN_DECISIONS.md`
- Project: `projects/3503066722097683519`
- Design-system asset: `assets/0b304cabea324f9d96c88372654a3d94`
- Generated screen IDs are listed in `SCREEN_INVENTORY.md`.
- Generated drafts include Authentication, Today, Idea Detail, Script Drafting (desktop and mobile), Onboarding, Library & Usage, Explore/Search and Settings & Creative Context.

## 3. Review blockers

All requested core screens have been generated in Google Stitch. No screen is considered approved based on generation alone; visual review and explicit product-owner approval are still required.

## 4. Approval record

Video-flow approval (2026-11-14): the owner answered “Approve the six video-flow drafts” for Voice → Preview/caption edits → Export/download, desktop and mobile. Exact screen IDs are in `SCREEN_INVENTORY.md`. This is product design approval, not implementation acceptance, browser testing or pixel QA. VID-01 evidence is in `../engineering/VID-01.md`. The general MVP review matrix below is unchanged.

| Review area              | Status  | Reviewer | Date | Notes |
| ------------------------ | ------- | -------- | ---- | ----- |
| Layout                   | Pending | —        | —    | —     |
| Typography               | Pending | —        | —    | —     |
| Colors                   | Pending | —        | —    | —     |
| Components               | Pending | —        | —    | —     |
| Interactions             | Pending | —        | —    | —     |
| User journeys            | Pending | —        | —    | —     |
| Responsive behavior      | Pending | —        | —    | —     |
| Complete design approval | Pending | —        | —    | —     |

## RAG-04 source review

Developer QA on 2026-12-01 used Chrome on desktop and with a mobile viewport. The Explore-to-editor fixture covered source details, a missing link, an edited claim, Escape and focus return, unchanged scroll position, saving and reloading, copying and the video-script request. The failure fixture covered writing and saving an editable draft when checked sources were unavailable. The dialog passed its scoped accessibility scan, and the desktop and mobile screenshots were visually checked. Independent design and device review are pending.

Run the browser fixtures with `RAG04_CHROME=1 npx playwright test tests/e2e/rag04.spec.ts`. The component fixtures also exercise invalid revision hashes, duplicate passages and rejected citation URLs.

## VID-08 review request — 2026-11-15

New Choose voice and Storyboard preview drafts for desktop/mobile plus a 30-second silent actual renderer sample are proposed in [VID-08.md](../engineering/VID-08.md). Review relevance of phone/notebook/sequence illustrations, motion pacing, Hindi caption readability and My voice/AI voice clarity. Product approval and browser/device/interactive QA remain pending. The sample uses authored timings, not ElevenLabs audio or verified speech synchronization. No production behavior changed.

VID-08 follow-up (2026-11-15): owner approved the rendered motion sample and requested VID-09. Motion-direction approval is recorded; new Stitch-screen detail approval and browser/device visual QA remain separate. VID-09 only adds planning/timing behavior and existing-panel busy feedback.

VID-10 developer implementation (2026-11-15): approved motion sample direction implemented through the shared v2 motion renderer/preview. Contact sheet and decoded-frame checks cover registry relevance, distinct food/wallet objects and native text; they do not constitute browser/device QA or independent product quality approval. A secondary explicit upgrade action reuses the existing editor panel. New-screen detail review remains separate; see [VID-10.md](../engineering/VID-10.md).

## Instagram sharing refinement, 2026-12-04

The export screen now presents Instagram sharing in a compact bordered card with 14px supporting text and a concise manual-sharing notice. The optional caption editor includes a prompt and character guidance. Its footer reveals Copy caption when text is available. The publish action follows the caption editor, before the final review. Existing destination confirmation and saved status remain part of the card.

Developer QA passed four desktop/mobile Google Chrome journeys and ten component regressions. Scoped accessibility, keyboard cancellation, caption copying, saved receipt recovery and responsive overflow checks passed. Desktop and mobile card screenshots were visually reviewed. Final owner review of the visual refinement remains pending.
