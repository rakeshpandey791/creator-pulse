# LIVE-06 staging verification

Staging functional checks passed on 14 December 2026. Production recovered
and migration 019 was applied on 15 December 2026. LIVE-06 is complete for
the two registered beta testers. The staging candidate was built from the
working tree based on `42638f4`, including LIVE-05 and migration 019.

| ARM64 image | Local image digest                                                        |
| ----------- | ------------------------------------------------------------------------- |
| Web         | `sha256:f9e829b174f0ed0d0f20927d4caf21b8d4ba6f0ef19efa38efe0bb3261e2acb7` |
| API         | `sha256:6e1192112d61a87748bd7ebb06810b7755c44b96c2451e3bee27f6adb17fd2ee` |
| Worker      | `sha256:b3cd649a14812006ed8e3a6604a990790bf122f99a93940917594aad1454a57d` |

## Deployment

The candidate ran on Docker Desktop with its own MongoDB replica set,
Redis queue, test-only reset mailbox and synthetic accounts. The MongoDB
schema and seed produced 37 collections. The API and browser used the
same temporary HTTPS origin through Caddy and a Cloudflare Quick Tunnel.
A private access header guarded the whole origin. An anonymous API
request received HTTP 401.

The staging run used deterministic writing and a private webhook
mailbox. It incurred no new hosting or AI provider charges. Video jobs,
AI narration, Instagram and RAG access were disabled. Separate production
accounts, databases, queues, and provider credentials were outside the
staging stack.

## Creator journeys and fix

- Desktop Chrome and mobile Chrome emulation completed invite signup,
  onboarding, idea search, queued script generation, save and reload.
  Core journey runs took about 15 seconds on desktop and 12 seconds on
  mobile. The mobile run after the migration reused the profile created
  by the initial signup. Automated WCAG A and AA checks reported no
  violations on the sampled signup and script editor screens.
- The staged second creator initially failed to receive an entitlement.
  MongoDB's compound sparse index included internal subscriptions because
  they have a provider, even when they have no external subscription ID.
  Migration 019 adds a partial unique external ID index and a unique
  creator-period index for internal grants before dropping the legacy
  index. It applies to existing databases without rewriting subscriptions.
- Staging applied migration 019 twice. Three creators received separate
  internal entitlements. Six concurrent credit reads for the third
  creator returned HTTP 200 and created exactly one entitlement and grant.
  A duplicate external provider subscription ID still failed after restore.
  MongoDB schema checks and ten billing and credit tests passed.
- The mobile recovery form wrote to the isolated mailbox. The reset screen
  removed the token fragment, accepted the password change and signed in
  again. A fresh browser session loaded the server-saved draft.
  Production delivery was verified separately in LIVE-05.
- The staged video allowance endpoint returned HTTP 503 and the Instagram
  integration reported disabled. Synthetic Instagram and private-storage
  checks passed, with one Instagram test skipped. The [LIVE-04 evidence](LIVE-04_MEDIA_WORKER_READINESS.md)
  covers prior live private R2 and synthetic rendering. This run did not
  connect an Instagram account or publish media.

## Domain and health

- The staging homepage, sign-in, policy pages, API health and metrics
  returned HTTP 200 through a trusted certificate. The authenticated
  staging origin received the matching CORS header. An unrelated origin
  received no allow-origin header.
- The measured staging TLS requests for those pages and metrics took
  about 0.55–0.85 seconds in this run. This was a smoke check with a single
  client.
- Read-only production requests confirmed the HTTP and `www` redirects
  to the canonical HTTPS homepage. No permanent staging DNS record was
  created.
- The staged worker started and contained FFmpeg and ffprobe 8.0.1. The
  Whisper base model matched its pinned SHA-256 digest.

## Recovery and release recommendation

A staging-only database dump restored to a second database, with matching
document counts, validators and index definitions across 38 collections.
A deliberate API stop returned HTTP 502 and emitted a local test alert. The
same health probe cleared after startup, and a returning creator signed in
and reopened the saved draft. This exercises failure detection without
configuring an external alert destination.

The rebuilt candidate started over the same staging gateway. The temporary
tunnel was closed after verification. The isolated images and data volumes
were retained for a repeat run. To roll back the app during a later release,
restore the previously verified image set and environment while retaining
the corrected index. The app on either side can use migration 019.
Restoring the old sparse index after multiple free entitlements exist would
fail its uniqueness check.

The final production check during the staging run timed out over both HTTPS
and SSH. The production VM, DNS and database were unchanged during that run.
An official staging subdomain, persistent alerting, real staging providers
and independent review remain open for wider release.

## Production follow-up

The graceful reboot restored the existing Oracle VM. HTTPS returned HTTP
200 for the homepage, sign-in and API health. The application database
connection on Oracle applied only migration 019 after a preflight verified
the production database and expected legacy index. The postflight confirmed
both new unique indexes and removal of the legacy sparse index.

Two of the three invited accounts are registered and onboarded. Read-only
evidence showed one existing successful script for the first creator and
no successful script for the second. The third invitation is unused.
The owner deferred the third signup for this release check and approved
one private QA draft for the second creator using a fixed synthetic prompt.
The first QA attempt used a platform name where the app expects an ID.
The operation failed before storing a draft and released its three-credit
reservation. The corrected request used the same synthetic brief and the
platform ID used by the web app. The production worker completed generation
through Groq and stored a script. A three-credit refund for the successful
QA draft was verified in the ledger.

The first creator's existing successful production script and the second
creator's completed QA draft satisfy the two-user beta check. The public
homepage and API returned HTTP 200 on 15 December. [LIVE-07 started](LIVE-07_BETA_ACTIVATION.md).

See [Cloudflare's Quick Tunnel behavior](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/).
