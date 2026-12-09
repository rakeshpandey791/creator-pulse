# ReelRahi branding plan

**Status:** Planned on owner request. The public product name is ReelRahi and the intended domain is reelrahi.com. Assign tasks individually using [the tracker](../project/TASK.md#reelrahi-branding).

BRAND-01 source and local configuration inventory is complete; see the [identity and compatibility audit](REELRAHI_BRAND_AUDIT.md). Independent review and external-provider verification remain pending.

ReelRahi serves Indian creators across languages and platforms. Apply the name consistently from the first visit through onboarding, idea discovery, scripting, video creation and Instagram sharing.

## Current findings

The landing page, signup, login, account recovery, onboarding, app navigation and Library currently show CreatorPulse. The existing Instagram integration has been tested against a CreatorPulse-branded Meta app and account. Package names, browser storage keys, authentication signing context, database names, job queues and media storage paths also contain the old identifier. Existing saved sessions, drafts, exports, connected accounts and jobs may depend on those identifiers.

## Public identity

- Display **ReelRahi** consistently in product copy, browser metadata, transactional messages, help, privacy and terms, support contacts, Instagram connection and review materials, and generated download names where applicable.
- Design a wordmark, compact icon/favicon and social preview. Use the existing accessible visual system as a starting point and review how the brand appears in Latin text and alongside Indian scripts. The logo and palette are design decisions to validate with the owner.
- Review references in rendered video templates and captions. Keep historical downloads intact. A creator should not be surprised by a brand watermark or forced attribution.
- Use `https://reelrahi.com` as the proposed canonical web origin. Confirm DNS, hosting, TLS, the API origin and email provider before a production cutover. A domain registration alone does not configure hosting or email.

## Compatibility and transition

Treat internal identifiers separately from visible branding. Inventory package scopes, local storage, authentication, cookie names, queue names, database records, storage namespaces and provider identifiers before changing them. Prefer compatibility where names are internal. Any migration must preserve existing credentials, sessions, creator data, saved ideas, drafts, media, subscriptions and publishing jobs. Keep old reading paths until migration and rollback are verified. Never change token cryptography, storage prefixes or live provider settings merely to match the new display name.

Test the existing Instagram workflow with the rebranded UI. Before changing Meta app details, domains or OAuth redirect URIs, inventory the active configuration and confirm Meta's requirements. Prepare a controlled cutover and rollback that keeps old callbacks valid as needed. Any external account or domain configuration change needs its own documented execution step. No existing Meta approval or account handle is assumed to transfer automatically.

## Delivery and review

1. **BRAND-01** inventories every public brand surface and establishes a compatibility map.
2. **BRAND-02** develops the visual identity, sample applications and brand copy for review.
3. **BRAND-03** applies approved branding to landing, auth, onboarding and the app shell.
4. **BRAND-04** covers creator workflows, video/download surfaces, transactional messages and policies.
5. **BRAND-05** prepares the domain, email and Meta cutover with safe rollback.
6. **BRAND-06** verifies rebranding and existing-user continuity across phone and desktop.

Before public launch, conduct a trademark and social-handle review for ReelRahi and record the result. Domain ownership does not establish trademark rights. Establish actual domain renewal and legal business information from owner-provided records when needed.
