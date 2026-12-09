# ReelRahi identity — owner review draft

**Status:** Proposed, not yet approved for application to the product.  
**Date:** 2026-12-05  
**Review project:** [ReelRahi — Brand identity review](https://stitch.withgoogle.com/projects/17713802359727076260)

The project contains four draft applications: desktop landing, desktop creator workspace, mobile sign-in and mobile video workspace. They are visual concepts, not complete product flows.

## Identity

- **Name:** ReelRahi. Capitalize both Rs; use one word. The intended domain is `reelrahi.com` as provided by the owner; no hosting or DNS claim is made.
- **Positioning:** A creator's companion for turning an idea into a short video in their own voice and language.
- **Short description:** “Make short videos that sound like you.”
- **Hero option:** “Your ideas. Your voice. Your next reel.”
- **Voice:** Clear, warm and practical. Use “Start with an idea,” “Record your voice,” and “Preview your video.” Do not promise virality, accuracy of every AI result or supported languages that have not been validated.
- **Mark:** The [path-and-play icon](mark.svg) combines a continuous route with a forward play point. Use the [wordmark](wordmark.svg) when space allows. Leave at least one-quarter icon width of clear space. At 16px, use only the icon. Do not place the logo as an automatic watermark over creators' videos.
- **Social:** [1200 × 630 proposed preview](social-preview.svg) shows a simple visual teaching example and Hindi text. Its `reelrahi.com` label is illustrative; do not publish until the public domain is configured.

## Colors and typography

The detailed [Stitch design system](DESIGN.md) uses Ink `#20201E`, Paper `#F7F5F0`, Surface `#FFFFFF`, Graphite `#665F59`, Border `#DDD6CC`, Kiln `#9B431D` and Clay Tint `#F5E8DE`. White on Kiln measures **6.53:1**; Ink on Paper **14.98:1**; Graphite on Paper **5.76:1**. Decorative Light Clay `#E8A661` is paired with dark Ink, **7.82:1**. Ratios are calculated using WCAG relative luminance; actual rendered states and focus indicators still need component-level testing.

Use Geist for Latin UI, with appropriate Noto Sans and native system fallbacks for Indian scripts. Do not apply Latin negative tracking to Indian scripts. Geist is a proposed font, not bundled by this task; verify license and distribution before adoption. The repository already has a [Noto Sans Devanagari font and OFL license](../../../packages/video/assets/OFL.txt) for the video renderer. Other language-specific Noto families are recommendations, not bundled assets, and require their own coverage and license checks.

## Visual checks and limitations

- The custom SVG mark was rasterized at 16px and inspected enlarged; the R/path and play shape remain visible. Check again on actual browser tabs and device backgrounds before release.
- The social preview was rasterized and visually inspected at 1200 × 630; its Hindi example rendered in the local environment. Native-script coverage and shaping must be tested on real supported devices, with native-speaker review for wording.
- Stitch screens are conceptual and may depict approximate icon variants; the SVG files in this folder are the precise proposed identity masters. The source SVG wordmark uses a font family reference and may render with a fallback; convert to appropriately licensed outlines or embed an approved font before production delivery.
- The mobile video concept is a visual identity sample and does not show the complete recording/upload sequence. The desktop workspace sample clips its example script and combines controls from different stages. Preserve the existing working flow and complete content when translating the approved style into product screens.
- All paths, diagrams and shapes in the SVG proposals were authored for this task; no third-party photo or stock image was used. This is not a trademark clearance or a guarantee that similar marks do not exist. Screens generated in Stitch remain subject to the provider's applicable terms.

## Trademark and social checks

On 2026-12-05, broad web searches for “ReelRahi” and “ReelRahi instagram” did not establish a verified exact match or an available handle. Search-engine results are incomplete and do not establish rights. The official [IP India trademark search entry point](https://www.ipindia.gov.in/trade-marks-before-you-apply-search-existing-trademarks) was identified; wordmark, phonetic, relevant goods/services classes and logo searches were **not completed**. Instagram, YouTube and other relevant handle availability and ownership are **not verified**. Arrange a proper trademark review and check handles in each service before public use.

## Decision record

The single recommended direction is **Path & Play**. The owner's subsequent instruction to start BRAND-03 was treated as approval to apply this direction. BRAND-03 implements it on first-visit screens and the application shell while retaining internal compatibility identifiers. Independent trademark/handle review and production font/device checks remain pending.

BRAND-03 uses the proposed SVG geometry for the shared shell and favicon, and applies the reviewed clay/ink palette. The implementation preserves legacy session and draft keys. Its landing example is labelled as an example; it is not a live trend claim. Device verification used desktop and mobile Chromium fixtures; real-account continuity and independent review remain pending.
