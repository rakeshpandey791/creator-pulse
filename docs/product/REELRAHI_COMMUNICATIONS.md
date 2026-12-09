# ReelRahi creator communications — BRAND-04

**Status:** In-product names and download label updated; mocked video and Instagram browser flows pass on desktop and mobile. External email, legal pages and support details require owner/provider configuration and review in BRAND-05. No external provider was modified.

## Product language

Use **ReelRahi** in creator-facing messages. An idea's **Published manually** status is a creator-set marker, not proof of an Instagram post. The separate Instagram sharing flow reports its actual publishing state. Existing creator captions and historical media are not rewritten, and no brand watermark is added to exports. Future browser downloads default to `reelrahi-video.mp4`; stored objects and existing files retain their identities.

Browser metadata supplies a ReelRahi title and description for standard and social previews. A canonical domain and hosted social image are intentionally not assumed until the domain cutover in BRAND-05.

## Password recovery copy — proposed for the external sender

The current [mailer adapter](../../apps/api/src/identity/password-reset-mailer.ts) forwards a recipient, token and expiry to a configured webhook; it does not define an email subject, sender, HTML template or reset-link origin. Its payload and authentication contract remain unchanged. Until the actual sender and verified domain are confirmed in BRAND-05, this is copy for review, **not an active template**:

> Subject: Reset your ReelRahi password
>
> We received a request to reset your ReelRahi password. Use the secure reset link in this message before it expires. If you didn't request this, you can ignore this email.

The external sender must construct the link from its explicitly configured and verified web origin and the existing reset token, preserve the actual expiry, and avoid logging token-bearing URLs. Do not assume that `reelrahi.com` currently serves this flow.

## Privacy, terms and support review

The repository has an in-app [Help page](../../apps/web/app/help/page.tsx), but this review did not find public privacy or terms routes or a verified support email. Do not invent legal entity details, policy text, a deletion address or an email inbox. The owner must supply or approve actual policy and support destinations; BRAND-05 should verify hosting, sender configuration and the Meta app's privacy/deletion links before publication. Existing [Instagram deauthorization](../../apps/api/src/instagram/instagram.controller.ts) is an API endpoint, not a substitute for a public policy.

Third-party ElevenLabs licensing and attribution notices remain in the voice workflow. Meta app names, Instagram handles, credentials, callback URIs and encrypted connection records are not renamed by this task. Consult the [compatibility audit](REELRAHI_BRAND_AUDIT.md) before any provider or domain transition.

## Verification

The fixture-based video flow passed in desktop and mobile Chromium with upload, caption review, accessibility scan, export, `reelrahi-video.mp4` download and Library resume. `VIDEO_FUNCTIONAL_ONLY=1` omits the separate screenshot-baseline assertion; normal runs still retain it. The Instagram fixture checks passed in desktop and mobile, including connection, export review, saved publish status and download. These tests do not publish a Reel or verify a live account. Native video renderer and component tests also passed; historical exported files were not modified.
