# ReelRahi logged-out homepage design proposal

Approved by the owner and implemented for desktop and mobile. The production
rollout preserves the existing account, video and API flows.

## 1. Visual theme and atmosphere

A warm, confident editorial introduction to a practical creator product.
The first screen explains the outcome, shows a specific example and makes
the next action clear. Use the existing ReelRahi identity, with balanced
density, a left-aligned headline and an asymmetric product demonstration.
Reduce the current oversized heading and empty vertical space.

## 2. Color palette and roles

- Paper `#F7F5F0` for the page canvas.
- Surface `#FFFFFF` for the video and script examples.
- Ink `#20201E` for headings and body text.
- Graphite `#665F59` for supporting copy.
- Border `#DDD6CC` for quiet dividers.
- Kiln `#9B431D` for the primary action and selected controls.
- Clay `#F5E8DE` for selected example surfaces.

Use one earthy accent throughout. Text needs 4.5 to 1 contrast.
The sample video uses an opaque charcoal caption plate with white text.

## 3. Typography

Use Geist with Noto Sans Devanagari for Hindi and Geist Mono for sample
timecodes. Desktop headline is 52–60px with controlled tracking and a
two-line measure. Mobile headline is 36–40px. Body is 16–18px with generous
line height and a reading measure below 65 characters. Section headings
are 28–32px on desktop and 24–28px on mobile.

## 4. Content and components

### Navigation

Show the ReelRahi wordmark, How it works and Examples anchors on desktop,
and Sign in linking to the existing login page. Mobile keeps the wordmark
and Sign in visible without squeezing the other links.

### First screen

Headline is “Turn your idea into a Reel.”

Supporting copy is “Write a script, add narration, and build a short video
with captions and animated diagrams.”

Show “Hindi, Hinglish and English” once near this explanation.

The main button is “Create your first Reel”, linking to the current signup
flow. Put “Private beta. An invitation code is required.” immediately below
it. Keep the next step consistent with the actual signup requirements.

The hero demonstrates several creator categories at once through an
asymmetric gallery of three captioned reel previews. Show Food, Fitness
and Learning with distinct scene graphics. Keep one reel more prominent
and the adjacent previews smaller, each occupying its own space. Use
readable topic labels outside the frames and one shared Play examples
control. Label the gallery “Ideas like yours, brought to life”.

Below the gallery, show the category choices Food, Fitness, Money,
Learning, Work and Lifestyle. Selecting a category is intended to focus
its corresponding reviewed example while retaining the surrounding
category context. Use captions and purposeful motion to demonstrate the
product's common capability across topics.

The Stitch view contains paused illustrative frames. The implementation uses
self-contained SVG animations with matching captions and an explicit silent
example label. No creator recordings or provider calls are used.

### How it works

Use a continuous three-stage workflow with fine connecting dividers,
short descriptions and small purposeful line diagrams.

- Start with an idea. Choose a topic or explore suggestions.
- Add narration. Record your voice, upload audio, or use an available AI voice.
- Review and export. Edit captions and diagrams, then download your Reel.

Avoid turning these steps into three equal elevated cards.

### Examples

Replace the narrow two-topic section with “Find an example like your idea”.
Show six concise examples in two columns on desktop and a single column
on mobile. Each example combines a small vertical thumbnail, its category,
topic and a short sample narration line.

| Category  | Example                | Visual relationship                           | Sample caption                                     |
| --------- | ---------------------- | --------------------------------------------- | -------------------------------------------------- |
| Food      | Bihar litti chokha     | Fill dough, cook, serve                       | सत्तू भरें। सेंकें। चोखे के साथ परोसें।            |
| Fitness   | A small movement break | Seated figure, standing figure, short walk    | One small break, then back to your day.            |
| Learning  | How rain forms         | Water, vapour, cloud, rain                    | Follow a drop through the water cycle.             |
| Money     | Your month at a glance | Receipts grouped into spending categories     | See where your spending goes.                      |
| Work      | One task at a time     | A busy checklist becomes one highlighted task | Choose one task and give it your attention.        |
| Lifestyle | A moment worth sharing | Chai, a walk, a memory                        | A cup of chai. A short walk. A moment to remember. |

Food uses Hindi, Fitness uses Hinglish and Learning uses English in the
hero gallery. Example copy may be localized to those languages at the
media review stage. Treat all scene graphics as proposed illustrative
outputs. Retain concise, legible captions rather than technical labels.

### Questions before starting

Use three compact disclosures.

- Do I need an invitation? The current beta requires an invitation code.
- Can I use my own voice? You can record or upload narration. AI voice availability depends on the account.
- Can I publish to Instagram? Eligible connected professional accounts can use direct posting. MP4 download supports manual sharing.

### Footer

Provide Privacy, Beta terms and Support links to the existing pages.

## 5. Layout and responsiveness

Desktop uses a maximum 1200–1280px content width with a 72px navigation
bar and 48–64px section spacing. The hero pairs the text with a 560px-wide gallery of three reel previews
in an asymmetric grid, with a clear gap between text and media. A 900px-high
desktop viewport should expose the start of How it works.

Below 768px, use a single column with 20px gutters. Place heading,
explanation, invitation note and action before the compact video example.
Show one selected 180–210px-wide reel, the visible category selector and
a short row of two smaller category previews on mobile. Stack workflow
steps and example tiles vertically. Keep touch targets at
least 44px. Support full-width captions and avoid horizontal overflow.

## 6. Motion and interaction

Playback starts through an explicit Play examples control. Include pause,
replay and keyboard-accessible seeking across the 12-second demonstration.
The samples are silent, with each scene tied to its corresponding caption.
Use 150–200ms opacity and transform transitions for interface feedback and
respect reduced-motion preferences. The initial page should remain stable
while media loads.

## 7. Content boundaries

Use the established wordmark in mockups, with final branding mapped to the
existing approved brand asset. Keep sample content illustrative until the
owner approves media for the public page. Claims about beta access and
integration availability must match the current product configuration.

Avoid invented testimonials, user counts, growth figures, customer logos,
quality scores, automatic virality claims, universal animation guarantees,
unlimited-free claims and pricing promises. Keep the design focused on
the product workflow and meaningful output.

## Stitch review set

Open the private [homepage review project](https://stitch.withgoogle.com/projects/5768096484957809322) and choose the two screens labelled “creator showcase”.

| View                                | Screen identifier                  |
| ----------------------------------- | ---------------------------------- |
| Homepage — creator showcase desktop | `d0c90158213145ceb9b8130fcc582e2e` |
| Homepage — creator showcase mobile  | `909dc6c0c3c343eb819a39fdd699729c` |

The desktop and mobile screenshots were visually reviewed. The hero shows
Food, Fitness and Learning, with six category choices and a corresponding
six-example gallery. Mobile opens with Food selected and keeps every category
choice visible. Examples span Hindi, Hinglish and English.

The implemented examples show filling, cooking and serving; a movement
break; grouping expenses; the water cycle; choosing a task; and a morning
memory. They are labelled as silent animated examples. One deterministic
scene renderer supplies the main preview, adjacent examples and gallery
thumbnails. Playback runs only after an explicit user action, pauses when
the showcase leaves the viewport or the tab becomes hidden, and stops at
the end. Category changes reset playback.

## Production rollout and validation

The web-only release runs as `reelrahi-homepage-web` on loopback port 3118
from `/opt/reelrahi-beta/release-homepage-20261223`. It uses the existing
Node runtime and dependencies from `release-editor`; retain that directory.
Old static assets were copied into the new release for existing browser
sessions. Caddy was reloaded gracefully after candidate route and asset
checks passed. The API and media worker were left running.

Rollback routing is saved at `/etc/reelrahi/Caddyfile.before-homepage`.
To roll back, start `reelrahi-editor-web`, verify port 3117, restore that
configuration and reload `reelrahi-proxy`.

Local validation passed four desktop/mobile browser journeys covering all
six categories, animated playback and pause, seeking to the final scene,
gallery selection, offscreen pause, FAQ interaction and a static visit with
JavaScript disabled. WCAG A/AA scans passed. Width checks covered 320, 375,
390, 768, 1024 and 1440 pixels. Type checking, lint and the production web
build passed. Desktop and mobile screenshots were visually reviewed.

The same four browser journeys passed against `https://reelrahi.com/`
after the switch, including desktop/mobile accessibility scans. The public
homepage, signup, login, policy pages and API health returned HTTP 200, and
previous web asset URLs remained available. The superseded web process was
stopped after those live checks to release memory; its files are retained
for rollback. No paid services or media storage were added.
