# Design System: ReelRahi Today workspace

Status: approved by the owner, implemented and deployed.

## 1. Visual theme and atmosphere

A warm, practical daily workspace that remembers the creator's progress.
Use balanced density, a compact page heading and a clear sequence:
Continue creating, fresh ideas, recently completed. Keep the existing
ReelRahi identity and navigation. Completed work belongs in Library.

## 2. Color palette and roles

- Paper `#F7F5F0`: page canvas.
- Surface `#FFFFFF`: project and recommendation groups.
- Ink `#20201E`: primary text.
- Graphite `#665F59`: supporting text.
- Border `#DDD6CC`: fine dividers.
- Kiln `#9B431D`: primary action, focus and selected navigation.
- Clay `#F5E8DE`: low-emphasis selected surfaces.

Use one earthy accent. Normal text requires 4.5:1 contrast. Pair status
color with explicit text; do not imply publishing through export status.

## 3. Typography

Geist for Latin text, Noto Sans Devanagari or an appropriate native fallback
for Hindi. No negative tracking on Hindi. Geist Mono only for short Latin
metadata. Desktop heading 36px, mobile 28px; section headings 22–24px,
body 16px with 1.5 line height. Keep descriptions below 65 characters per
line where practical. Use weight and spacing to establish hierarchy.

## 4. Components and content

### Page header

Title: Today. Subtitle: Pick up your work or start with a fresh idea.
Show Fitness · Hindi · Instagram as editable profile context. All projects
and recommendations in these review screens are illustrative sample data.

### Continue creating

Place unfinished projects first, with a See all drafts link to Library.
Use two compact rows with small meaningful vertical preview thumbnails.

- घर में मूवमेंट के लिए छोटा कोना — Editing video. Captions and scenes ready
  to review. Primary action: Continue editing.
- सुबह की वॉक के तीन पल — Script ready. Add your voice to make this video.
  Secondary action: Make video.

Display the actual saved stage rather than an estimated percentage. Resume
must open the existing project rather than initiate another charged draft.

### Fresh ideas for you

Use compact editorial rows without the current empty score column.
Show a Starter idea label, Hindi title, Suggested approach, small relevant
illustration and one outlined Create script action. Display the current
generation cost nearby (3 credits in this proposal), with View details,
Save and a discreet Dismiss action. Generation needs its input/confirmation
step; opening details does not spend credits. Persist saved status and offer
Undo after dismissal.

Proposed fresh topics: पार्क की सैर में तीन छोटे पल; आपके वॉकिंग बैग में
क्या है?; व्यस्त दिन में चलने का समय. These are different from the completed
desk-break example. Provide Bring your own topic near the section heading.

### Recently completed

Show a small Library-oriented row: डेस्क से उठकर एक छोटा ब्रेक — Reel
exported, with View in Library. Explain that completed Reels stay out of
fresh ideas. This is history, not another recommendation. Published is a
separate state that requires confirmed provider success.

## 5. Progress and recommendation behavior

| Event                                   | Proposed Today behavior                               |
| --------------------------------------- | ----------------------------------------------------- |
| Open or save an idea                    | Remain eligible; show persistent Saved status         |
| Script generation succeeds              | Move to Continue creating; offer Make video           |
| Recording/editing succeeds              | Resume existing project with Continue editing         |
| Export succeeds                         | Exclude from fresh recommendations; retain in Library |
| Publish succeeds                        | Reflect Published in Library                          |
| Generation/export fails or is cancelled | Preserve draft and retry; do not mark complete        |

Apply exclusions per creator across fresh and cached responses, starter
fallbacks, pagination and devices. Link idea, script, video project and
export state reliably. Suppress near-identical completed angles without
permanently banning broader subjects. An exported project awaiting a post
can be surfaced separately as Ready to share, never as a fresh idea.

If no drafts exist, omit Continue creating. If no fresh recommendations
remain, show All caught up with Explore ideas, Bring your own topic and a
Library link. Never recycle completed work to fill an empty slot. Service
errors use a retry state and must not masquerade as an empty catalogue.

## 6. Layout and responsiveness

Desktop uses a compact 224px navigation rail and a workspace capped at
1120px, with 32px padding. Use list dividers rather than three equal cards.
Below 768px, use one column with 20px gutters, a small header and the app's
four-item bottom navigation. Give fixed navigation safe-area clearance and
keep primary actions visible without horizontal scrolling. Controls need
44px touch targets. Thumbnails support recognition rather than dominate.

## 7. Motion and anti-patterns

Use 150–200ms opacity/transform feedback and visible keyboard focus. Honor
reduced motion. Loading skeletons match row geometry. No perpetual
decorative motion, giant headings, neon, gradients, fake research scores,
fake progress percentages, generic AI sparkle icons, empty decorative
columns, overlapping elements, serif dashboard fonts or fabricated trends.

## Review scope

This proposal illustrates the intended screen and state transitions.
Implementation, automated tests and production changes follow owner approval.

The mark in Stitch is illustrative. Implementation should reuse the existing
approved ReelRahi brand asset, not introduce a new logo. The desktop and
mobile views must use the same project examples, recommendation titles,
status labels and stage-specific actions. Mobile keeps the existing app's
Today / Explore / Library / Settings navigation.

Private review project:
[ReelRahi — Today workspace review](https://stitch.withgoogle.com/projects/9001487835487181657).

Review these two screens:

| View                   | Screen identifier                  |
| ---------------------- | ---------------------------------- |
| Today — desktop review | `257f2985915249df91084fcac7251bd9` |
| Today — mobile refined | `419dee6917da4936a4a342a9172ae355` |

Both screenshots were visually reviewed for hierarchy, content consistency,
Hindi readability, stage-specific actions and separation of completed work
from fresh recommendations. The initial mobile draft is superseded by
Today — mobile refined. These are visual proposals; actual exclusion,
resumption, caching and accessibility behavior need implementation tests
after approval.

## Implementation and production verification

Today now reads successful script assets, video projects and successful
exports for the authenticated creator. Fresh, cached, paginated and starter
recommendation paths exclude used ideas and near-identical titles. Starter
angles are also excluded across their translated language variants. Saved
ideas remain eligible until creation succeeds. Failed exports remain
resumable and are not labelled completed. Intentionally created new versions
remain resumable. Existing data is used without a migration.

The screen shows up to four recent unfinished items and two completed items.
Library includes unbookmarked generated script drafts through the authenticated
workspace endpoint. Dismiss supports Undo, including restoration of previously
saved state. Refreshes on return to the tab recheck server progress.

Validation passed 41 focused service/regression tests, desktop and mobile
browser journeys, WCAG A/AA scans, lint, type checking, and production web/API
builds. The actual production data checks passed for both testers. One had
seven used ideas, three unfinished projects and five successful exports;
the second had one saved script and no successful exports. Completed work
was excluded from both feeds. The signed-in Chrome check confirmed that
the completed Hindi desk-break topic and its English starter variant were
absent from fresh ideas, and Continue editing reopened the existing editor.

The active web service is `reelrahi-today-web`, port 3120, from
`/opt/reelrahi-beta/release-today-20261223`. The active API is
`reelrahi-today-language-api`, port 3121, from
`/opt/reelrahi-beta/release-today-language-fix`. Dependencies and runtime
are linked to earlier releases; retain those directories. Previous static
assets are retained for existing browser sessions. No paid services or media
generation were added.

The first switch briefly returned an API 502 because an earlier environment
file overrode the candidate port. Routing was rolled back, a final port
override file was added, and strict candidate health checks preceded the
successful switch. Website and API health passed after deployment.
Rollback to the previous full release is available through
`/etc/reelrahi/Caddyfile.before-today`; start `reelrahi-homepage-web` and
`reelrahi-exports60-api`, verify their private ports, then restore that
configuration and gracefully reload `reelrahi-proxy`.
