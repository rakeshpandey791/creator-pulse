# ReelRahi caption and scene editor proposal

The owner approved the refined Stitch screens. This document records the design brief and the implemented caption and scene editing behavior.

## 1. Visual theme and atmosphere

A focused, approachable editing desk with balanced information density. Make listening, locating a moment, editing and replaying feel connected. The current form repeats large labels, textareas and timing fields for every caption. Selecting one row should reveal one editor while keeping the surrounding transcript visible. Use the established ReelRahi identity and product shell.

## 2. Color palette and roles

- Paper `#F7F5F0` for the workspace canvas.
- Surface `#FFFFFF` for the transcript and editor.
- Ink `#20201E` for primary text.
- Graphite `#665F59` for metadata and secondary actions.
- Border `#DDD6CC` for structural dividers.
- Kiln `#9B431D` for the primary action, selected tab, playhead and focus.
- Clay `#F5E8DE` for the active transcript row.

Use color together with a selection indicator or icon. Normal text needs at least 4.5 to 1 contrast. Keep captions white on an opaque charcoal plate inside the reel preview.

## 3. Typography

Use Geist for interface text and Geist Mono for timecodes. Use Noto Sans Devanagari for Hindi with a suitable native-script fallback. Body and editable transcript text are 16px with 24px line height. Metadata is 13–14px. Page titles are 24–28px. Establish hierarchy through weight and spacing. Avoid serif interface text and oversized headings.

## 4. Components and editing behavior

### Preview and transport

Desktop preview sits beside the editor and remains visible while the list scrolls. Use a compact 9 by 16 frame with play, previous/next segment, timecode, a seek bar and Replay selection. A caption row or scene thumbnail seeks the preview to that moment. Playback highlights the current segment. The existing saved plan supplies both preview and export.

### Captions

Show Captions with a count and Scenes & diagrams as conventional tabs. Place a compact Saved indicator near them. The transcript is a bounded scroll area of rows with timestamps and readable text. Selecting a row highlights it and opens an editor below the list. Show Text, a compact three-line textarea, and a short toolbar with Replay selection and Split caption. Split uses the existing caption operation. Expand Adjust timing to reveal Start and End fields with clearly stated seconds. Keep timing errors next to the affected field. New edits show Saving, Saved or Retry saving, and a conflict explains the recovery action. Preserve selection and typed text during saves.

### Scenes and diagrams

Show a short scrollable list of scene rows, each with a miniature graphic, title and time span. Selecting one seeks the preview and opens its inspector. Put the associated narration excerpt beside a scene thumbnail so the relationship is visible. Offer the existing Diagram choices, Heading and Labels controls. Show labels as separate compact text inputs, adapting to the current scene's label count. An expandable Motion details area describes the existing planned progression in plain language as read-only information. Design labels must distinguish editable scene copy from the narration excerpt and automatic motion plan. Review the mapping of these controls to modern storyboard fields before implementation.

### Refresh and export

Move Refresh visuals from the large notice above the tabs into a secondary scene action. If refreshing replaces scene edits, preview that consequence before confirming. Keep export in a compact bottom action bar with save feedback and a link to export review. The screenshot's monthly-allowance notice belongs in export review. The editor's main action is Continue to export. Existing review confirmation belongs to that next step.

### Interaction states

Include visible focus, selected and hover states. Use labels above editable controls. Keep errors close to their source. During a save retain editable content and expose the state through an accessible status message. Disable an action only with a nearby reason when the reason affects a decision.

## 5. Layout and responsiveness

Desktop at 1440px uses a 208px navigation column, a 280–320px preview column and a flexible editor at least 560px wide. Keep the complete editor visible within approximately 960px of viewport height. Use 24px outer gutters and 16–24px internal spacing. Apply 12–16px corners to meaningful work areas and divider rows inside them.

Below 768px use one column, a compact application header and a smaller 9 by 16 preview above the tabs. Make caption rows full width. Put the selected editor immediately after its row. Collapse timing fields by default. Maintain 44px touch targets and a bottom export action with safe-area spacing. Keep every control reachable without horizontal page scrolling.

## 6. Motion and interaction

Use 150–200ms opacity and transform transitions for selection feedback. Move the playhead during playback and update the active row from the real media time. Respect reduced-motion preferences. Avoid animation that distracts from listening or text editing.

## 7. Design boundaries

Use the provided emergency-fund reel wording as sample content. Do not introduce invented quality scores, provider settings, asset stores, voice generation or editing of unsupported animation controls. Keep progress tied to actual work. Use thumbnail diagrams from the same scene plan.

The proposed transcript selection, timing disclosure and synchronized highlights require implementation after approval. Stitch screens communicate appearance and intended interaction. They do not execute the production media workflow.

## Review set

Create three views in one private Stitch project. The first shows the desktop Captions tab with the opening caption selected. The second shows the desktop Scenes & diagrams tab with the opening scene selected. The third shows the mobile Captions view with selection and editing visible.

## Stitch review links

The private [Stitch review project](https://stitch.withgoogle.com/projects/7412393963943084297) contains the original concepts and the reviewed set. Use the three screens with “refined” in their titles.

| View                                  | Screen identifier                  |
| ------------------------------------- | ---------------------------------- |
| Caption editor — desktop (refined)    | `e591c7c2eadc43e9a988c843a199415c` |
| Scenes & diagrams — desktop (refined) | `f4231e98815f47dab9de7dd9773e9dae` |
| Caption editor — mobile (refined)     | `74a8078a64084b25a9ef389dd79a841c` |

The refined screens were visually inspected. Their reel diagrams and shortened transcript are illustrative sample content. The mobile mockup shows scrolling content beyond a single phone viewport. Before implementation, map each scene field to the active storyboard representation and verify keyboard, playback and autosave behavior in the browser.

## Implementation and verification

The web editor uses a compact selectable transcript with one active inspector.
Desktop keeps the list scrollable and the inspector below it. Mobile places
the inspector directly after the selected row. Tabs support keyboard
navigation, and timestamps select the corresponding preview moment. Replay
selection stops at the segment boundary. Moving the seek bar restores free
playback across the recording.

Scene thumbnails use the existing shared renderer and saved scene plan.
Heading, diagram and label edits use the existing autosave endpoint and
revision handling. Motion details expose the saved source phrases for
planned visuals. The export allowance and review confirmation appear when
the creator opens Continue to export.

Validation passed with 18 component tests, desktop and mobile Chromium
journeys, accessibility scans on both editor tabs, type checking, lint and a
production web build. Browser journeys use synthetic recording and mocked
API responses to check editing, saving, replay and export/download transport.

The production web release runs as `reelrahi-editor-web` on loopback port
3117 from `/opt/reelrahi-beta/release-editor`. Its rollout verifies the new
login/signup pages and editor asset bytes before switching Caddy. Previous
static assets are retained for existing browser sessions. Rollback routing
is saved at `/etc/reelrahi/Caddyfile.before-editor`.

Production Chrome verification opened the existing emergency-fund project,
selected a caption, and inspected the new scene controls. At a 390px
viewport, the page width remained 390px and exactly one caption editor
appeared inline under its selected row. The browser viewport was restored
after the checks.
