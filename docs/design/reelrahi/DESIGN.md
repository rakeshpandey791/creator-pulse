# Design System: ReelRahi — proposal for review

## 1. Visual Theme & Atmosphere

ReelRahi is a calm, warm creator's field notebook: practical, encouraging, and shaped around the creator's own voice. The idea of a journey appears as a continuous path and a forward-facing play shape, not as travel clichés. Daily-app balanced density (5/10), offset asymmetric layouts (6/10), restrained fluid motion (3/10). Make work feel approachable for first-time and experienced creators across India. Use real interface content and avoid invented popularity or trend claims.

## 2. Color Palette & Roles

- **Paper** `#F7F5F0` — canvas and warm negative space.
- **Surface** `#FFFFFF` — cards and editable work areas.
- **Ink** `#20201E` — headings and primary text.
- **Graphite** `#665F59` — supporting text, never disabled-only meaning.
- **Border** `#DDD6CC` — quiet one-pixel dividers.
- **Kiln** `#9B431D` — one earthy accent for primary actions, focus and compact mark.
- **Clay tint** `#F5E8DE` — low-emphasis selected surfaces; ink text remains dark.
- **Light clay** `#E8A661` — decorative color on dark backgrounds, never small white text.

White on Kiln is 6.53:1; Ink on Paper is 14.98:1; Graphite on Paper is 5.76:1. Maintain at least 4.5:1 for normal text and 3:1 for large text and meaningful non-text controls. Semantic error/success states use text and icon in addition to color.

## 3. Typography Rules

Use Geist for Latin headlines and body, with `Noto Sans Devanagari`, `Noto Sans Gurmukhi`, `Noto Sans Telugu`, `Noto Sans Kannada`, and appropriate native system fonts before generic sans-serif fallbacks. Confirm script coverage and license before bundling any additional font. Geist Mono is reserved for short labels, durations and metadata, never native-script body copy. Body is 16px minimum with 1.5 line height; headings use weight, not extreme size, with `clamp()` and restrained tracking for Latin only. Do not apply negative tracking to Indian scripts. Limit reading measure to 65 characters where possible.

## 4. Identity and Components

The proposed mark is a rounded square containing one unbroken path that bends forward into a play-point. It suggests a creator's path from idea to reel. It is not an arrow-only generic AI sparkle. Pair the mark with the exact wordmark **ReelRahi**, capital R in each word, no space. The vector in this folder is the review master; typography in mockups is illustrative until production font licensing is confirmed. Leave clear space equal to one quarter of the icon width. At 16px use the simplified icon, never the wordmark.

Primary buttons are flat Kiln with white text, 10px radius and at least 44px touch height; secondary actions are outlined. Inputs have labels above and error copy below, with a visible 2px focus ring. Cards are reserved for meaningful grouping: white surfaces, quiet borders, 16–20px corners. Use list dividers for dense content. Keep creator-facing text direct: “Make a video that sounds like you.”, “Start with an idea”, “Record your voice”.

## 5. Layout Principles

Use a maximum 1400px canvas, CSS Grid and a left-aligned asymmetric hero. The landing hero pairs a compact product statement with a distinct vertical sample video frame in a separate column. Desktop app uses a compact navigation rail and a focused work canvas. Below 768px collapse to one column, use a simple mobile header and navigation, and prevent horizontal scrolling. Show readable content rather than decorative complexity. Use spacing of 4, 8, 12, 16, 24, 40 and 64px.

## 6. Motion & Interaction

Use short, purposeful opacity and transform transitions, 150–220ms with gentle easing. Progress indicators must reflect real state. Loading skeletons match the content shape and do not imply completion. Respect `prefers-reduced-motion`: disable decorative loops and transitions. No mandatory perpetual motion or flashing, and no animations that obscure captions or controls.

## 7. Anti-Patterns

No neon gradients, pure black, generic AI sparkle logos, generic serif dashboard type, Inter, fabricated metrics, fake trend claims, three identical cards, floating labels, extra brand watermarks on creator videos, broken external image links or overlapping text. Do not use cultural motifs as decoration without creator relevance. Use imagery only with clear rights.
