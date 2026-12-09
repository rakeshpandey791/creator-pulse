# CreatorPulse Implementation Roadmap

**P0 urgent override (2026-11-13):** Complete AI-05 Groq-primary/Gemini-fallback integration and validation before all other pending work, including VID-01–VID-07. Subtasks and gates are tracked in `TASK.md`; implementation details in `../engineering/AI_PROVIDERS.md`. Existing independent reviews and QA remain required.

**Status:** Draft for engineering-plan approval  
**Scope:** Approved MVP only; no implementation begins from this document  
**Source of truth:** PRD, Engineering Design, Database Design and approved design artifacts

**Foundation decision:** [`CP-01_DECISION.md`](./CP-01_DECISION.md) governs MVP niche scope, responsive ownership, UI chrome language and recovery behavior.

## 1. Delivery approach

CreatorPulse should be delivered as a modular monolith with three deployable runtime units: Next.js web, NestJS API and a NestJS-compatible worker. MongoDB is the system of record; Redis-compatible infrastructure supports queues, short-lived cache, locks and rate limits. AI, embeddings, research sources, email and payment are accessed through replaceable ports.

The implementation sequence is dependency-aware rather than date-based. Dates should be assigned only after the team confirms capacity, provider quotas and the availability of design assets.

## 2. MVP sequence

| Phase                           | Outcome                                                                                         | Main epics                           | Can run in parallel                                         |
| ------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------ | ----------------------------------------------------------- |
| 0. Readiness                    | Initial folders/tooling, scope decisions, design coverage, local toolchain and contracts agreed | Foundation, design clarification     | API contract draft, database migration plan, frontend shell |
| 1. Platform spine               | Running web/API/worker, MongoDB, Redis, CI and configuration                                    | Foundation, infrastructure, database | Auth UI shell, shared UI primitives                         |
| 2. Identity and creator context | Signup, login, sessions, onboarding and editable profile                                        | Auth, onboarding, profile            | Taxonomy seed, frontend shell                               |
| 3. Research and idea supply     | Source adapters, normalization, topics, trend signals, evidence and seeds                       | Trend ingestion, research            | Library UI, feedback UI                                     |
| 4. Discovery and trust          | Search, daily feed, scoring, evidence, explainability and deduplication                         | Discovery, recommendations, scoring  | Generation contracts, billing UI                            |
| 5. Idea execution               | Hooks, scripts, CTAs, regional-language validation and safe async operations                    | AI generation, language, safety      | Library/status implementation                               |
| 6. Commercial controls          | Plans, credits, usage, mock/manual checkout and entitlement handling                            | Subscription, credits, payments      | Observability dashboards                                    |
| 7. Hardening and launch         | E2E journey, multilingual evaluation, security, load, backups and release gates                 | QA, observability, deployment        | Documentation and runbooks                                  |

## 3. Critical path

```mermaid
flowchart LR
  A[Foundation and configuration] --> B[Mongo validators, indexes and seeds]
  A --> C[REST contract and auth foundation]
  B --> D[Creator profile and taxonomy]
  C --> D
  D --> E[Research normalization and source adapters]
  E --> F[Ideas, evidence and score snapshots]
  D --> G[Recommendation candidate and ranking pipeline]
  F --> G
  G --> H[Daily feed and search APIs]
  H --> I[Idea detail and evidence UI]
  F --> J[Generation operation and credit reservation]
  J --> K[Worker, Gemini adapter and asset persistence]
  K --> L[Script workspace UI]
  D --> M[Subscription and entitlement state]
  M --> J
  I --> N[End-to-end validation]
  L --> N
  M --> N
```

The highest-risk path is source acquisition → normalized signals → scoring/ranking → feed usefulness. The second highest-risk path is credit reservation → asynchronous Gemini generation → settlement/refund.

## 4. Parallel workstreams

- Frontend shell, route composition and accessible primitives can proceed against mocked typed API responses after the contract is agreed.
- MongoDB validators, indexes, reference seeds and repository interfaces can proceed before all domain use cases are complete.
- Source adapters and AI provider ports can be built against fakes, provided the adapter contract and safety rules are fixed.
- Library/status, feedback and billing read views can proceed while recommendation quality is being tuned.
- Observability, CI, security scanning and test harnesses should start with the platform spine, not at the end.

## 5. Proofs of concept required before committing to full implementation

1. **Research-source feasibility:** one permitted free source plus manual seeds can produce normalized signals with provenance and freshness without prohibited scraping.
2. **MongoDB retrieval:** normalized search plus the `VectorStore` abstraction meets MVP search quality; pgvector is not added unless measured results justify it.
3. **Gemini free-model budget:** structured hooks/script/CTA generation fits quota, latency and credit assumptions under a bounded concurrency test.
4. **Multilingual quality:** the seven launch languages can pass a small human-reviewed evaluation set for naturalness, language fidelity and unsupported-claim handling.
5. **Credit atomicity:** reservation, settlement, release and refund remain correct under duplicate requests, worker retries and provider failures.

### Frozen rural-first script workstream

The approved refinement extends the idea-execution path without creating a second product flow:

`CRE-02` coarse location consent → `RS-04` local pulse and evidence → `AI-04` grounded angle/script orchestration → `FE-09` five-step new-script experience.

The creator-facing flow remains simple; location scope, source freshness, Gemini grounding, safety checks and retry/idempotency stay behind the interface boundary.

## 6. Scope boundaries

### MVP / P0

Account and onboarding; creator preferences; daily feed; manual search; research evidence; explainable scoring; hooks/scripts/CTAs; seven supported languages; save/status; feedback; credits; configurable plans; mock/manual payment boundary; observability and launch-quality testing.

### Planned after MVP

Trend alerts, behavior-based personalization, advanced platform optimization, script variations, performance feedback loops, calendar/planner and direct publishing where platform APIs permit.

### Not implementation work in this plan

Direct social publishing, connected social accounts, published-content analytics, competitor tracking, thumbnails/general-purpose video editing, AI voice workflows, predictive virality and collaboration features. The bounded creator-recorded video export pilot below is a separately approved planning extension.

### Approved additive video pilot (planning)

2026-11-14 steering: the user explicitly requested VID-01 following the AI-05 fixes. Its offline feasibility evidence is recorded in [`VID-01.md`](../engineering/VID-01.md); individual eligibility and the six video drafts are confirmed/product-approved. Independent review/QA, unresolved AI-05 findings and all later video implementation gates remain in effect.

Scope: [`VIDEO_PILOT.md`](../product/VIDEO_PILOT.md); task catalog E15, VID-01–VID-07. No implementation or release approval is implied by the product direction approval.

Sequence: VID-01 free-toolchain/license benchmark and Stitch design → VID-02 contracts/storage → VID-03 renderer and VID-04 narration/captions in parallel → VID-05 durable jobs/limits → VID-06 integrated creator UI → VID-07 evidence and pilot release. VID-02 implementation and validation are recorded in [`VID-02.md`](../engineering/VID-02.md); its independent review/QA are pending.

VID-05 adds durable Mongo/BullMQ orchestration, success-only video allowances, cancellation, recovery, input caching and seven-day media cleanup; see [`VID-05.md`](../engineering/VID-05.md). Enable only with durable dependencies and a shared absolute media path. VID-06 remains the separate creator-facing UI task; regional caption review remains a release gate.

Initial tools: SVG templates with the VID-03 shared PNG preview/FFmpeg renderer alternative, self-hosted Whisper, existing NestJS/MongoDB/BullMQ and local file storage. Remotion remains an optional individually eligible adapter, not a dependency of this implementation. No paid API or mandatory Gemini scene planning. Target 30–60-second vertical explainers, creator voice and editable phrase captions. VID-03 evidence and actual Mac/Linux renders are recorded in [`VID-03.md`](../engineering/VID-03.md); narration, queue integration and UI remain separate gates. Paid voices, cinematic clips and cloud scaling remain future decisions. Browser QA is deferred in this chat, not waived for release.

## 7. Capacity planning rule

VID-07 developer evidence and the candidate-bound release gate are implemented. The actual 30/45/60 matrix and English local speech export pass; production admission is bounded to ten invited creator IDs. The decision remains **NO-GO** pending independent review, browser/device and regional caption/sync evidence, coordinated restoration and product/engineering approval. See [`VID-07.md`](../engineering/VID-07.md); no pilot rollout or paid activation occurred.

VID-06 implements the reviewed Voice → Preview/edit → Export/download UI, script entry and Library resume/download controls; see [`VID-06.md`](../engineering/VID-06.md). Browser accessibility/responsive/screenshot/device evidence remains deferred under the owner’s no-browser-testing instruction and must be completed before release. Processing remains explicitly opt-in; VID-07 and regional-caption approval remain open.

VID-04 adds the offline narration/caption processing port and a local base model. Its public Hindi benchmark failed script-quality validation and correctly requires manual correction. See [`VID-04.md`](../engineering/VID-04.md); genuine Hinglish/reference recordings and native-speaker quality approval remain open release gates. This does not imply raw-upload/queue or creator-UI integration.

Do not convert the phases into calendar dates until the team records available frontend, backend, AI/data, QA and DevOps capacity. Estimates are expressed as S/M/L complexity in `ENGINEERING_TASKS.md`, not person-days.

### Video upgrade: VID-08–VID-12 (2026-11-15)

VID-08 is the authorized design/specification and motion-sample stage. Its [deliverables](../engineering/VID-08.md) include voice-source choice and scene-aware motion references. After owner design/motion review: VID-09 semantic storyboard/timing → VID-10 motion templates and VID-11 optional narration → VID-12 integrated quality evidence. Existing creator-voice releases remain subject to their prior gates. ElevenLabs commercial activation requires eligible account terms; no subscription or synthesis is enabled by this design task. Update TASK.md and affected documentation for every behavioral change.

VID-09 implementation (2026-11-15): following owner approval of the motion specimen, semantic grouping/asset selection, strict source validation, owner-scoped cache, safe provider fallback and source-to-audio phrase alignment are implemented. Optional storyboard metadata is additive for new projects; production motion remains VID-10. See [VID-09.md](../engineering/VID-09.md). Review/QA and provider quota validation remain recorded separately from implementation.

VID-10 implementation (2026-11-15): new projects use versioned semantic motion and a genuinely animated local preview using the same geometry/native-text composition as export. Existing storyboard projects can explicitly upgrade a new revision; prior exports retain their style. Actual 30/45/60 renderer evidence and non-browser regression checks pass. See [VID-10.md](../engineering/VID-10.md). Browser/device/native-speaker quality and public release gates remain open; AI voice is still VID-11.

VID-11–VID-12 update (2026-11-15): optional narration is implemented for owner-approved, capped non-commercial local testing. Integrated technical controls/current real-Hindi replay and full check/build pass; public/commercial release remains no-go until real-speech, independent quality, native-speaker/device and operational/license evidence is approved. See [VID-11.md](../engineering/VID-11.md) and [VID-12.md](../engineering/VID-12.md).

## Cloud media storage — STOR-01 (planned 2026-11-26)

P1 video MVP infrastructure. Implement in sequence: compatible storage-location contracts → R2 adapter/worker integration and byte reservations → private delivery → retention/expiry UX → resumable migration/rollback → isolated live smoke and review/QA. Keep rendering scratch local and project metadata in MongoDB. Start within current application capacity limits; account-wide R2 free usage is bounded, not a guaranteed zero-dollar cap. Proposed 30-day final-video/seven-day narration retention is not active yet. Test local and R2 together before any cutover; preserve original files and usage history. See [plan and acceptance criteria](../engineering/CLOUDFLARE_R2_PLAN.md) and [task tracker](TASK.md). No cloud deployment or runtime changes are authorized by this planning entry.

STOR-01 roadmap update (2026-11-27): DEFERRED at the owner’s request. Local media storage remains the current approach. R2 planning is retained for a future explicit resume.

## Evidence-backed creation pilot

P1 additive workstream. The [RAG-01 audit](../research/RAG-01_SOURCE_AUDIT.md) selects Hindi water-cycle explainers and documents the USGS fact register. The owner authorized technical work from RAG-02 after the source audit on 2026-12-01. The consented baseline is still required for RAG-05. Build the first vertical slice through retrieval (RAG-02), claim-aware script generation (RAG-03) and source review in the editor (RAG-04). The editor can use approved mock contracts while backend work is in progress. RAG-05 compares the current and pilot flows with real creators after integration, review and QA. Advance only if the source coverage, creator outcomes and operating budget support it.

RAG-06 (evidence-backed Explore angles) and RAG-07 (regional phrasing examples) can proceed in parallel after the first-pilot decision. Each has an independent quality and value gate. Cohort size, first source configuration and variety selection are recorded during planning and validation. No dates are assigned.

See [PRD §20](../product/PRD.md#20-evidence-backed-creation-pilot-p1), [dependencies](DEPENDENCY_MAP.md#5-evidence-backed-creation-pilot) and [tracker](TASK.md#evidence-backed-creation-pilot).

## Instagram Reels publishing Phase 1

P1 additive release. Assign IGP-01 first to verify Meta access, renderer compatibility and temporary delivery. On go, assign IGP-02 through IGP-06 one at a time with independent review and task-appropriate QA. IGP-07 opens external creator access after platform approval and video release readiness. The managed-account test comes first. The RAG creator study can run independently. [Phase 1 design](../engineering/INSTAGRAM_REELS_PHASE1.md) · [tracker](TASK.md#instagram-reels-publishing-phase-1).

## Creator experience quality

Prioritize Today recovery and Explore relevance. Then benchmark and improve scripts before prototyping visuals against a stable approved script and narration. Use the reviewed prototype to guide renderer work. Validate the integrated journey at the end. Each task gets independent review and task-appropriate QA. [Quality plan](../engineering/CREATOR_EXPERIENCE_QUALITY.md) · [tracker](TASK.md#creator-experience-quality).

## ReelRahi branding

The owner selected ReelRahi and reelrahi.com and requested branding first. Audit the existing public surfaces and compatibility boundaries, then create the visual identity, update the product, prepare the domain/provider transition and validate existing-user continuity. Assign BRAND-01 first. [Plan](../product/REELRAHI_REBRAND_PLAN.md) · [tracker](TASK.md#reelrahi-branding).

## ReelRahi production launch

Plan reviewed before implementation. LIVE-01 decides cohort, hosting and budget, followed by production configuration, data and restore, media, mail/providers, staging and a separate production activation. Existing branding, storage and release evidence are inputs. [Launch plan](../engineering/REELRAHI_LAUNCH_PLAN.md) · [tracker](TASK.md#reelrahi-production-launch).
