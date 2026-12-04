# CreatorPulse Screen Inventory

**Status:** Design specification draft — screens not approved  
**Release:** MVP unless marked future; video pilot is a separate P1 extension
**Design tool:** Google Stitch via Stitch MCP  
**Stitch project:** `CreatorPulse — MVP UI/UX` (`projects/3503066722097683519`)

## 1. MVP screen inventory

| ID      | Screen                              | Route/concept            | Priority | Primary purpose                                                              |
| ------- | ----------------------------------- | ------------------------ | -------- | ---------------------------------------------------------------------------- |
| AUTH-01 | Sign up                             | `/signup`                | P0       | Create creator account                                                       |
| AUTH-02 | Log in                              | `/login`                 | P0       | Return to the product                                                        |
| AUTH-03 | Forgot password                     | `/forgot-password`       | P0       | Start password recovery                                                      |
| AUTH-04 | Reset password                      | `/reset-password`        | P0       | Complete password recovery                                                   |
| ONB-01  | Welcome/profile setup               | `/onboarding/profile`    | P0       | Establish creator context                                                    |
| ONB-02  | Niche selection                     | `/onboarding/niches`     | P0       | Select one or more niches                                                    |
| ONB-03  | Platform selection                  | `/onboarding/platforms`  | P0       | Select Instagram, YouTube and/or Facebook                                    |
| ONB-04  | Language preferences                | `/onboarding/languages`  | P0       | Select Hindi, Hinglish, Bhojpuri, Punjabi, Haryanvi, Telugu and/or Kannada   |
| ONB-05  | Audience and style                  | `/onboarding/audience`   | P0       | Describe audience, style and creator goal                                    |
| ONB-06  | Onboarding completion               | `/onboarding/complete`   | P0       | Confirm preferences and enter feed                                           |
| APP-01  | Daily dashboard/feed                | `/app`                   | P0       | Answer “what should I create today?”                                         |
| APP-02  | Search results                      | `/app/search`            | P0       | Search topics and ideas                                                      |
| APP-03  | Idea detail                         | `/app/ideas/:id`         | P0       | Inspect idea, evidence and score                                             |
| APP-04  | Score explanation                   | Idea-detail panel/modal  | P0       | Explain relevance, momentum, freshness and competition                       |
| APP-05  | Script workspace                    | `/app/ideas/:id/script`  | P0       | Choose a hook, edit a useful script and CTA, then mark it ready for tomorrow |
| APP-06  | Generation progress/error           | Script workspace state   | P0       | Show meaningful generation phases, cost, safety review and recovery          |
| APP-07  | Saved ideas/library                 | `/app/library`           | P0       | Retrieve and manage saved ideas                                              |
| APP-08  | Idea status view                    | Library filter/state     | P0       | Track saved, planned, scripted, published and dismissed                      |
| APP-09  | Feedback capture                    | Idea/card/detail panel   | P0       | Submit optional rating/reasons/comment                                       |
| APP-10  | Credits and usage                   | `/app/usage`             | P0       | Show monthly credits and operation costs                                     |
| APP-11  | Subscription plans                  | `/app/billing`           | P0       | Compare plans and entitlement status                                         |
| APP-12  | Account/profile settings            | `/app/settings/profile`  | P0       | Edit creator preferences                                                     |
| APP-13  | Language/platform quick preferences | Settings subpanel        | P0       | Change context without repeating onboarding                                  |
| APP-14  | Global error/empty/loading states   | Cross-screen             | P0       | Make failure and unavailable data actionable                                 |
| APP-15  | Tomorrow script planner             | `/app/explore?compose=1` | P0       | Choose a recommendation or start from an own-topic brief                     |
| APP-16  | Generation brief confirmation       | Planner/script state     | P0       | Confirm audience, context, output bundle, duration and credit cost           |
| APP-17  | Local context setup                 | Onboarding/Settings      | P0       | Choose coarse location, consent preference and fallback scope                |
| APP-18  | Local pulse                         | `/app`                   | P0       | Show fresh local signals, source disclosure, freshness and coverage limits   |
| APP-19  | Creator script brief                | Idea detail/script state | P0       | Capture one sentence describing what the creator wants to say                |

## 1.1 Generated Stitch screen references

| Screen                                           | Stitch screen ID                   | Device  | Status                           |
| ------------------------------------------------ | ---------------------------------- | ------- | -------------------------------- |
| Today Dashboard                                  | `87c7e442dc244c01bdc72bd74f484561` | Desktop | Generated draft — review pending |
| Today Dashboard                                  | `7dae4b1aece44ece954277e99c2474e8` | Mobile  | Generated draft — review pending |
| Idea Detail — 3 Breakfast Mistakes               | `30408e78998f402f94aa8d1ebf92dd45` | Desktop | Generated draft — review pending |
| Idea Detail — 3 Breakfast Mistakes               | `6ff3c0f9b2ab40c8a741905f0a98eb09` | Mobile  | Generated draft — review pending |
| Script Drafting Workspace — 3 Breakfast Mistakes | `abf52b582a2b47e5ab4a98bf71174ae1` | Desktop | Generated draft — review pending |
| Onboarding: Choose Context                       | `6f90d00378f64930978b63969c92a86d` | Mobile  | Generated draft — review pending |
| Library & Usage                                  | `f2a1a370b7d340efba63ed41b97e315f` | Desktop | Generated draft — review pending |
| Explore & Search                                 | `2eb602fc664f48eea25a3dcec79a29e1` | Desktop | Generated draft — review pending |
| Authentication                                   | `86d5843aa74840eaa400171e05c2bdce` | Mobile  | Generated draft — review pending |
| Settings & Creative Context                      | `d1016a8c0806444fbae4835c8c1dc34f` | Desktop | Generated draft — review pending |
| Script Drafting Workspace                        | `76f4168d4a604a80b017bfe0988ef21e` | Mobile  | Generated draft — review pending |

Canonical resource prefix: `projects/3503066722097683519/screens/{screenId}`.

## 2. Deliberately excluded from MVP

- Connected social-account management: direct publishing is P1/V2.
- Trend-alert configuration: P1.
- Content calendar/planner: P1.
- Competitor profile tracking: P2.
- Published-content analytics: P2.
- Direct publishing confirmation/scheduling: P1/V2.
- General-purpose video editing, thumbnails and cinematic generation remain excluded. The bounded P1 diagram-video pilot below is separately planned.

## 2.1 Video pilot — generated review drafts

Scope: `../product/VIDEO_PILOT.md`; VID-01 design deliverable. Generated in the existing Stitch project on 2026-11-13 with design system `assets/0b304cabea324f9d96c88372654a3d94`. The owner explicitly approved these six drafts on 2026-11-14. Implementation and browser/pixel QA are not implied. Routes remain conceptual until VID-02.

| Concept                                                           | Desktop screen ID                  | Mobile screen ID                   | Review                      |
| ----------------------------------------------------------------- | ---------------------------------- | ---------------------------------- | --------------------------- |
| Add your voice — script, record/upload and permission alternative | `1c2c438fa977427c9c77fe4a9cc2ea69` | `5979fa34373c478b9bda2af3df0e0281` | Product-approved 2026-11-14 |
| Preview & edit — vertical diagram preview and phrase captions     | `f2c649959b9a4698a617d4f736207f44` | `f0105f7379ae40bfb7d94d025e2d5a12` | Product-approved 2026-11-14 |
| Export & download — success plus labelled working/error specimens | `bcc7022e344546af863a4dc97fcabe14` | `be72f644a4ef41bd8fc1dbbf48478b82` | Product-approved 2026-11-14 |

Example: 45-second Hindi study-tip explainer, creator’s voice and phone/timer/notebook diagrams. No AI-voice or paid-service control. Export progress specimens illustrate states, not guaranteed runtime. The seven-day download window and video-export allowance are visible. Canonical resource prefix is the same as above. Screenshot/HTML assets are retained by Stitch; direct unauthenticated screenshot downloads returned HTTP 401 in this session, so pixel-level review is pending in Stitch, with no browser testing performed here.

The existing desktop (`abf52b582a2b47e5ab4a98bf71174ae1`) and mobile (`76f4168d4a604a80b017bfe0988ef21e`) Script Drafting Workspace screens were also updated with a secondary Create video action, helper text and a saved-script availability rule. This is a design entry-point annotation, not verified interactive prototype navigation. A follow-up editorial pass corrected sidebar Create script wording, removed invented render-time/file-size/productivity claims, used consistent Hindi beats and distinguished alternative state specimens from simultaneously active states. Historical script-credit labels in the existing source screens remain subject to their original design review; the video-pilot allowance is separate.

## 3. Responsive design coverage

VID-06 implementation (2026-11-14): the approved video screens were retrieved through Stitch MCP before coding; desktop Voice/Preview and mobile Preview screenshots were inspected directly. Production route: `/app/videos/:projectId`, entered from the reviewed script’s Create video action and resumed through Library. Developer component/API/Mongo evidence is in [`VID-06.md`](../engineering/VID-06.md). No browser execution or screenshot baseline approval occurred in this chat; responsive/pixel QA remains pending.

Every P0 screen requires a mobile layout at approximately 360–430px and a desktop layout at 1280px or wider. Tablet behavior should use the desktop information hierarchy with a collapsed navigation rail where necessary.

## 4. Review status

**P1 Instagram publishing:** The ready video export shows Instagram sharing, confirmation, processing and outcome states, a receipt, and manual sharing controls. Library links to the latest and earlier saved exports. The OAuth callback returns to the chosen export. See [user flow](USER_FLOWS.md#9-instagram-reels-publishing-phase-1).

**P1 evidence-backed creation pilot:** APP-05/06 now has a Source review section, a desktop side panel and a mobile bottom drawer. Implemented states include checked sources, limited coverage, edited claims, missing links and the editable fallback. Desktop and mobile Chrome journeys verified the drawer, focus return, saved edits, copy and video handoff using fixture responses. Independent design review is pending. See [flow §4.1](USER_FLOWS.md#41-evidence-backed-creation-pilot) and [RAG-04 verification](DESIGN_REVIEW.md#rag-04-source-review).

No screen is approved by inventory inclusion. The local-pulse proposal additionally requires review of consent, coarse-location display, weak-evidence fallback, source disclosure, Gemini stage separation, creator brief capture, layout, type, color, components, interactions, responsive behavior and the connected user journey.

## VID-08 — video upgrade review drafts (2026-11-15)

Four canonical new drafts are attached to the existing Stitch canvas below prior screens. Existing approved VID-01 screens are preserved. New draft approval is pending.

| Concept                                                                          | Desktop screen ID                  | Mobile screen ID                   | Status                 |
| -------------------------------------------------------------------------------- | ---------------------------------- | ---------------------------------- | ---------------------- |
| Choose voice — My voice / AI voice and conditional generation states             | `ae1ea1007cd4467dbad07e257fc11e2d` | `b99562f1240446199313bd2d01f6e5f3` | Product review pending |
| Storyboard preview — relevant visuals, editable scenes/captions and source badge | `ee6634453a2c4901bfde6f5f61a6ba40` | `a89fb17fcb5d4334b34b0f58a07aac4e` | Product review pending |

Canonical resource prefix: `projects/3503066722097683519/screens/{screenId}`. The desktop editorial DOM corrections were explicitly persisted to screen HTML after generation; screenshot resources still reference the earlier generated thumbnails, so screenshot text is not authoritative for final copy. No browser rendering/visual QA is claimed. Mobile preview and reference desktop screenshots were inspected using Stitch MCP. Mobile header density/overlap and end-to-end focus/responsive behavior require the authorized implementation/QA pass before release. The specification controls unsupported counts, word estimates, invented cohort names and any inherited claims. Static review screens do not represent live generated speech or API allowance.

Motion reference: `.ci-artifacts/vid08/vid08-motion-review.mp4`, 30 seconds, silent, 720×1280/30fps, authored Hindi study-topic beats. [VID-08 specification](../engineering/VID-08.md) and [design system](vid08/DESIGN.md). This is a real renderer/FFmpeg sample with an isolated prototype illustration layer, not a production template release or narration-sync approval.

## VID-10 implementation follow-up (2026-11-15)

The owner-approved VID-08 motion direction is implemented through the shared saffron-v2 geometry/renderer. The existing Preview & edit panel now animates locally against narration time and offers a secondary **Use updated visuals** action for v1 storyboard projects. The action preserves prior exports and makes an explicit new revision. Existing reference screens were checked before changes; this does not record new Stitch-screen pixel approval. Actual renderer contact sheets/decoded-frame evidence and client composition tests are in [VID-10.md](../engineering/VID-10.md). Browser/device responsive and animation-quality review remain pending.
