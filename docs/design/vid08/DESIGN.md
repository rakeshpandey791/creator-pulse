# Design System: CreatorPulse video upgrade

Status: VID-08 review draft, 2026-11-15. Extends the established CreatorPulse design; existing approved video screens remain historical references.

## 1. Atmosphere

Warm editorial studio, daily-app density 5/10, asymmetric variance 6/10, restrained explanatory motion 5/10. Serve Hindi/Hinglish creators and users on smaller phones with one clear next action. Keep language plain and familiar.

## 2. Color palette

Paper Canvas #F7F5F0 for backgrounds; Pure Surface #FFFFFF for active panels; Charcoal Ink #20201E for headings; Graphite #6F6C66 for supporting text; Whisper Border #E5E1D8 for separation; Saffron Signal #C97822 as the sole brand accent for selected states/actions and meaningful visual emphasis. Use existing semantic error/success tokens only for those states.

## 3. Typography

Geist sans headings/body, Geist Mono for timing; licensed Noto Devanagari for video Hindi text. UI scale 14/16/18/24/32/44px, max 65ch body width, comfortable line height, minimum 16px body on mobile. Never split words or combining characters to fit a label. No serif, Inter, pure black or giant display headings.

## 4. Components and states

Three-step navigation: Choose voice, Preview & edit, Download. My voice and AI voice are clear radio choices; existing projects default to My voice. AI choice shows a short language-appropriate voice list with sample playback, approved text and explicit Generate narration. Distinguish sample playback from full generation. Keep usage explanation adjacent to confirmation, with actual account-backed values only. Include provider-processing disclosure before sending text.

No automatic generation when selecting a voice. Preserve existing takes until replacement confirmation. Show uploading/generating/syncing/rendering stages and safe inline errors with a recovery action. Use real phases, indeterminate progress where unknown, no invented percent or speed promises. Clear busy feedback and disabled duplicate CTAs. Caption edits/review precede export. One primary CTA per active state.

Panels 20px radius, controls 10px radius, touch targets at least 44px. Labels above fields, errors below, visible keyboard focus. Elevation only for hierarchy, no glow. UI diagrams are explanatory vectors, no decorative floating icons.

## 5. Layout

Desktop: script and voice choice in an asymmetric pair; preview beside scene/caption edits. Maximum 1400px workspace. Mobile below 768px stacks every section; no desktop sidebar or horizontal overflow. Video keeps a 9:16 ratio; controls follow it in document flow. Never cover captions with navigation or a sticky CTA.

Video composition: 720×1280/30fps. Outer safety margin 48px; title zone y90–270, illustrative zone y300–890, caption zone y934–1178. Keep all related labels with objects; use short visual titles and complete editable spoken captions. Review readability at phone size.

## 6. Motion and interaction

Every animated event must explain a source-script idea. Ease-out entrances 350–650ms, stagger 120–200ms where useful; allow objects/text to settle for reading. Connectors follow the spoken sequence. Use transform/opacity for interactive UI motion, restrained easing and a reduced-motion alternative. Processing indicators animate only while busy. This task deliberately avoids perpetual idle floats: they were a reported quality problem. Preserve preview/export composition parity; PNG preview alone cannot approve temporal motion.

## 7. Anti-patterns

No neon, gradients, emoji decoration, generic document/check icons for every topic, invented metrics, unsupported charts or medical/exercise demonstrations, fake allowances, unlimited-free claims, unrelated stock photos, system IDs, overlapping text, forced three-column layouts or provider model jargon in creator UI. AI voice labels must not imply the creator personally recorded it. Free ElevenLabs testing does not establish commercial rights.
