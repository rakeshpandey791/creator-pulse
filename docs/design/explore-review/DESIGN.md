# Design System: ReelRahi Explore

Status: revision 2 approved by the owner and implemented for desktop/mobile.
Deployed on 24 December 2026. Sample design content is illustrative; the app
uses actual search results and creator progress. See the
[rollout evidence](../../engineering/EXPLORE_V2_ROLLOUT.md).

## Revision 2 direction — creator idea studio

The first proposal was too close to a form: repeated explanations, tall
controls and long text rows made discovery feel administrative. Revision 2
puts visual ideas first and condenses search and filtering into a short
workspace toolbar. This direction supersedes the layout examples below.

- Desktop: retain the existing 216–224px app rail; use a compact 56px utility
  header, 32px title, one search field and one row of filter chips. The first
  result previews must be visible within the first 400px of a 1440px viewport.
- Search title: Find your next Reel. Supporting sentence: Explore ideas made
  for your audience. A labelled search input contains the submitted query;
  starter prompts are small text chips. Own-topic creation is a quiet link.
- Results use a two-column gallery with short, deliberately composed storyboard
  illustrations above concise Hindi hooks. Illustrations represent the idea;
  they are labelled Idea preview and are not playable or completed videos.
  Avoid decorative stock photography and generic icons in large blank boxes.
- Four illustrative Fitness/Hindi ideas: सुबह की वॉक की तैयारी; डेस्क से छोटा
  मूवमेंट ब्रेक; घर पर शुरुआत के लिए एक कोना; छोटी आदत याद रखने का तरीका.
  Use shoes and a door, a desk and chair, a mat in a room corner, and a calendar
  with a habit cue respectively. Each illustration has three meaningful visual
  steps and minimal typography. Use the single brand accent and neutral tones.
  Use the walking idea, room corner, habit cue and a water-bottle reminder for
  fresh results; the desk-break idea is reserved for completed history.
- Cards show a strong Hindi title, one useful hook sentence, View idea, Save,
  an overflow menu for Dismiss, and Create script with its actual credit cost.
  Do not use duplicate AI badges on every card: label the result group once.
- Keep Focus: Fitness, Language: Hindi and Instagram in compact filter chips.
  More filters opens a sheet. Audience context is inside that sheet.
  Pending selections have Apply and Cancel there; current result labels change
  only once applied. Keep the main screen free from repeated instructions.
- Show completed is off by default beside the results heading. Enabling it
  adds a separate Previously created group with View Reel and an exported
  status, without a second paid creation action. Per-creator exclusion rules
  and translations remain as defined below.
- Mobile: compact branded header, 28px title, full-width search, two wrapped
  suggestion chips, one Filters button with applied summary; one-column
  illustrated cards and existing bottom navigation. No horizontal scrolling.
  Show one complete idea card within approximately the first 850px.
- Keep generous but useful spacing: 24px desktop section gaps, 16px card
  padding, 12–16px corners, body at least 16px, 44px touch targets. No giant
  blank panels, excessive borders, neon, gradients or fabricated popularity.
- Preserve the established palette, fonts, accessible focus, reduced motion,
  actual query and filter state, and distinction between empty and error states.

The approved revision reuses the existing ReelRahi logo and shared navigation.
Idea previews are lightweight concept illustrations, not exported Reel frames.

## 1. Visual theme and atmosphere

A compact, practical discovery workspace consistent with the approved Today
screen. Search, filters and useful results occupy the first screen. A clear
hierarchy replaces the oversized introduction and duplicate search affordance.
Balanced density, left-aligned content, restrained motion and no decorative
metrics. Final implementation reuses the existing approved ReelRahi mark.

## 2. Color palette and roles

- Paper `#F7F5F0`: canvas.
- Surface `#FFFFFF`: editable controls and result groups.
- Ink `#20201E`: primary text.
- Graphite `#665F59`: descriptions and metadata.
- Border `#DDD6CC`: dividers and control outlines.
- Kiln `#9B431D`: primary Search action, selection and focus.
- Clay `#F5E8DE`: selected surfaces.

Use one earthy accent. Normal text needs 4.5:1 contrast; status needs text
alongside color. Do not imply research evidence through decorative badges.

## 3. Typography

Geist for Latin text, Noto Sans Devanagari or an appropriate native fallback
for Hindi, with no negative tracking on Hindi. Geist Mono only for short
metadata. Desktop H1 36px, mobile 28px, section headings 22px, body 16px
with 1.5 line height. Keep reading measures below 65 characters where practical.

## 4. Components and content

### Header and search

Title: Explore ideas. Subtitle: Find a fresh angle for your next Reel.
Place a labelled input immediately below it: What would you like to make a
Reel about? The results-state example query is घर पर फिटनेस की आदतें.
Use one filled Search action. Explain: AI suggestions you can adapt for your
audience. Prompt chips prefill the input; submitting remains explicit.
Offer Beginner mistakes, Everyday routines and Explain a question.

Use a quiet Start with my own topic link for a distinct composition path.
Keep Credits accessible. Remove the duplicate top-bar pseudo-search from
Explore and avoid presenting a nonfunctional EN indicator as a dropdown.

### Filters and audience

Desktop shows Focus area, Reel language and Platform selects, Apply filters
and Reset to profile. The example values are Fitness, Hindi and Instagram.
Selections apply to this search only. Edited filters are pending until Apply;
old results retain their actual applied context. Apply refreshes results.
On mobile, show Filters (3), the applied summary and a dedicated filter view.
That view includes Apply filters, Reset to profile and a way to cancel changes.

Audience context starts collapsed: Personalized for beginners at home, with
Audience details. Expanded content uses the actual saved profile. These
controls do not silently update the creator profile.

### Results

Show the submitted query and actual count when available. The illustrative
results contain three AI suggestions in a divided white list with compact
Hindi titles, Suggested approach, View details, Save and a discreet Dismiss
menu. New script creation uses an outlined Create script action and the
current configured cost nearby (3 credits in this proposal). Reading details
and resuming existing work do not start another charged script operation.

Suggested sample topics:

- सुबह की वॉक के लिए तैयारी — वॉक पर निकलने से पहले की तीन छोटी तैयारियाँ दिखाएँ।
- घर पर फिटनेस की शुरुआत — घर में अपनी गतिविधि के लिए एक छोटा कोना तैयार करने का तरीका साझा करें।
- छोटी आदत, रोज़ की निरंतरता — अपनी एक छोटी आदत को रोज़ याद रखने का तरीका दिखाएँ।

Label generated suggestions as AI suggestion. Reserve source-backed labels
for items with actual supporting sources. Do not fabricate scores, source
counts, popularity, performance, virality or automatic quality guarantees.

### Completed and existing work

Include previously created is unchecked by default; show Completed Reels
hidden near the results controls. Default results exclude completed ideas,
near-identical angles and translated versions of the same starter family for
the current creator, across fresh, cached, refreshed and paginated results.
Do not ban the broader subject permanently.

When the creator opts in, show history separately under Previously created.
Example: डेस्क से उठकर एक छोटा ब्रेक — Reel exported, with View Reel and
Open Library. Completed cards do not offer Create script as their default
action. Script-ready items open the saved script; unfinished videos resume
editing. Published requires confirmed publishing success, not an export.

## 5. Layout and responsiveness

Desktop: compact 224px navigation rail, workspace capped at 1120px, 32px
padding. The rail uses Today, Explore selected, Library, Usage, Settings
and Help. Use list dividers rather than three equal elevated cards.

Below 768px: single column, 20px gutters, compact brand header and Credits,
44px touch targets, full-width primary search action, dedicated filter view.
Use the app's Today / Explore / Library / Settings bottom navigation with
safe-area clearance. No horizontal carousels, overflow or overlapping text.

## 6. State and interaction behavior

- Enter and Search perform the same submission.
- Preserve query and applied filters when returning from details.
- Stale requests must not replace newer submitted results.
- Saved state persists; Dismiss offers Undo.
- Loading skeletons appear in the result region while the query remains visible.
- Empty state: No new ideas for this search, with broader-topic suggestions,
  Reset to profile and Start with my own topic. Optional history stays opt-in.
- Failure state: Couldn’t find ideas right now, with Retry preserving input.
  Do not present a service failure as an empty catalogue.
- Find new angles is an explicit action; do not refresh automatically.
- Do not promise free or unlimited provider usage.

## 7. Motion and anti-patterns

Use purposeful 150–200ms opacity/transform transitions, visible keyboard
focus and reduced-motion support. No neon, gradients, generic AI sparkles,
serif dashboard typography, giant headings, fake durations, stock-photo
placeholders, decorative score columns or mandatory looping animation.

## Review scope

Desktop/mobile results, mobile filters, opt-in history and an empty-state
proposal illustrate intended behavior. The owner approved revision 2;
implementation and production verification are recorded in the rollout document.

## Revision 2 Stitch review set

[Open the revised Explore project](https://stitch.withgoogle.com/projects/15009488269986699455).
These three screens supersede the first proposal and intermediate v2 variants.

| Review screen                      | Screen ID                          |
| ---------------------------------- | ---------------------------------- |
| Explore v2 — Desktop review        | `b2606bb41e7d4d67906900b7a46bf8e1` |
| Explore v2 — Mobile visual gallery | `ad6d99459efc43229ace026a2625979b` |
| Explore v2 — Filters review        | `7ecc1c960d4949bba714b70b860ddc73` |

Reviewed desktop and mobile gallery renders and the mobile filter sheet.
Desktop uses the same inline SVG scenes as mobile; all four previews render.
The filter sheet has a single chevron per select and shows audience, history
visibility and footer actions without overlap. These were static design checks
before implementation. Application and production checks followed owner approval.

## Superseded first proposal

[Open the Explore design project](https://stitch.withgoogle.com/projects/15009488269986699455).
Review these five screens; earlier variants in the project are superseded.

| Review screen                    | Screen ID                          |
| -------------------------------- | ---------------------------------- |
| Explore — desktop results        | `a7f8965a35d14e5c84bac1705aa75364` |
| Explore — mobile results         | `2a14d3f1cc6341958fafe49f316ff68f` |
| Explore — mobile filters refined | `d9e5951249e74fa5895a9648cd678eb8` |
| Explore — history refined        | `fbf5d49e786b48f0bb7372026932e4a4` |
| Explore — empty results refined  | `349871e7f5464f8497f85cea65018955` |

Visual review checked search placement, Hindi text, result actions, mobile
layout, unapplied-filter messaging and separate completed-work actions.
These are static proposals, not functional test evidence. During implementation,
reuse the existing brand mark and shared navigation, render one chevron per
select, and retain the main results layout in supporting states. Some generated
mockups vary these small details. Use the configured credit cost and real
creator progress rather than the illustrative values in the designs.
