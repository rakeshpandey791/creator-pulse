# ReelRahi domain, email and Meta transition

BRAND-05 preparation, observed 6 December 2026. This is a staging and cutover runbook, not an authorization to publish the app or change a provider account. Recheck provider settings and take a fresh DNS export immediately before any change.

## Current state

| Area                | Observed state                                                                                                                                                                                                                                   | Consequence                                                                                                                                                             |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Domain              | `reelrahi.com` is present in the signed-in Hostinger account. Public nameservers are `pixel.dns-parking.com` and `byte.dns-parking.com`. The apex and `www` serve a Hostinger parked page over HTTPS; `www` returned 200 rather than a redirect. | This certificate and response do not establish that ReelRahi is deployed. Decide the canonical URL and configure its redirect with the eventual host.                   |
| Staging             | `staging.reelrahi.com` returned NXDOMAIN. Hostinger's Websites page led to a hosting purchase screen.                                                                                                                                            | No working public staging host was found; select an appropriate hosting target before adding records.                                                                   |
| Email               | Apex MX is `0 .` (null MX), SPF is `v=spf1 -all`, and DMARC is `v=DMARC1; p=reject`. The app's reset-mail webhook is not configured locally.                                                                                                     | The current DNS declares no inbound mail service or authorized sender for the apex. Neither a real sender nor delivery has been verified.                               |
| Meta                | The existing app is displayed as CreatorPulse and marked Unpublished in the dashboard. Its privacy and terms inputs were empty when inspected. The local API configuration uses `https://127.0.0.1:3443/instagram/callback`.                     | Retain existing callback and integration while separately testing the new origin. A name or URL change and app-review implications need checking in Meta before launch. |
| Identity and assets | Existing data and compatibility identifiers retain legacy names; local configuration uses R2 and the existing Mongo database.                                                                                                                    | Do not rename buckets, object prefixes, database, authentication secrets or Instagram encryption keys as part of a domain rename.                                       |

These are observations, not proof of complete account settings. Never paste credentials, OAuth codes, tokens or DNS export secrets into this document.

## Staging design and prerequisites

1. Choose and provision a host capable of running the web, API and workers and handling video jobs. No existing paid hosting entitlement was found in the Hostinger Websites view. See [launch plan](REELRAHI_LAUNCH_PLAN.md); confirm capacity, costs, backups and ownership before provisioning.
2. Proposed names, **not yet configured**, are `staging.reelrahi.com` for web and `api-staging.reelrahi.com` for API. Point staging DNS at the selected host using its actual instructions; issue trusted certificates for each hostname. Leave apex, `www`, nameservers and mail records alone.
3. Deploy an isolated staging stack with synthetic accounts, dedicated MongoDB/Redis and separate R2 bucket or namespace and credentials. Validate the actual runtime settings for every service. The existing `.env.staging.example` and `docker-compose.staging.yml` are starting points, not a complete video, R2, Instagram or TLS deployment; audit the merged Compose configuration and explicitly pass any additional required variables before use. Do not point test cleanup at existing assets.
4. Set the web build's `NEXT_PUBLIC_API_URL` to `https://api-staging.reelrahi.com/v1` and API `CORS_ORIGINS` to the exact web origin. Serve HTTPS and restrict ingress. Verify CORS preflight, authenticated requests, cookie/session behavior, and signed asset access in a browser. Set only the required R2 browser CORS origins and methods, and verify existing local playback still works.
5. Use a dedicated staging Meta test app and permitted test account if the current Meta setup supports them. Register the exact staged callback, use the same exact `INSTAGRAM_REDIRECT_URI` for authorization and token exchange, and configure a separate encryption key for synthetic staging data. Verify state, expiry, denied/failed callbacks and connection/disconnection. Do not alter the existing production/development app or existing connection records to make a test pass. Staging callbacks and account permissions depend on Meta's current app configuration and review rules.

## Transactional email and policies

The application sends a reset webhook with recipient, token and expiry; it does not itself send mail or construct the email. Configure a provider or private adapter that protects the webhook, builds a reset link on the verified staging origin, respects expiry and never logs reset tokens. Initially use a provider sandbox or synthetic local mailbox; send real messages only when explicitly authorized. Confirm the complete request-to-reset journey, including generic responses for unknown accounts and no reset-token leakage.

For a chosen sender, obtain its exact SPF and DKIM records. Prefer a dedicated staging sending domain and begin with a monitored staging DMARC policy. Preserve the existing apex null MX, SPF and reject policy until an explicitly planned production email change; maintain only one SPF record per hostname. Verify DNS propagation, authenticated delivery and any required provider verification before relying on mail. Provider credentials belong in a secret manager or ignored environment file, not the repository.

Before public launch, create accurate public privacy, terms, support and data-deletion destinations, including instructions or a working callback as Meta requires. The proposed URLs are not live: confirm ownership, content and availability before entering them into Meta or the application. Meta permissions, test-user limitations and app review must be checked against the actual intended release and current dashboard; a staging test does not grant public access.

## Verification and cutover

Record date, build/commit, sanitized environment, tester and actual results for each item:

| Check                          | Required evidence                                                                        | Status                                                   |
| ------------------------------ | ---------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Staging TLS and canonical URLs | Trusted certificate, hostname match, HTTPS and intended redirect for web and API         | Pending host and DNS                                     |
| Account continuity             | Synthetic sign-in, existing account fixture, API CORS, drafts, credits and R2 downloads  | Local tests only; public staging pending                 |
| Reset email                    | Sandbox/provider delivery, SPF/DKIM/DMARC and usable expiring link                       | Pending sender and staging                               |
| Meta                           | Test app OAuth return, connection, reconnect and disconnect without exposing credentials | Local tests only; public staging and Meta review pending |
| Policies                       | Privacy, terms, support and deletion URLs publicly reachable and accurate                | Pending                                                  |
| Rollback                       | Restore rehearsal and documented DNS/config snapshots                                    | Pending                                                  |

Browser storage is origin-bound. A new domain does not inherit existing browser sessions or unsynced local-only drafts; require secure sign-in on the new origin and explicitly account for any local-only data before switching. Preserve the existing `AUTH_SECRET`, refresh-token hashing compatibility, Instagram app identity and encryption key whenever sharing existing production accounts and connections. Do not place tokens in redirect URLs to move sessions. Validate continuity with an authorized existing test account, not just synthetic fixtures.

Only after staging checks pass: export and independently verify DNS and application/provider configuration, record TTLs and rollback owners, prepare backups and restore evidence, then schedule the cutover. Point apex to the selected host and configure `www` to the chosen canonical HTTPS URL; configure web API/CORS and Meta settings against verified origins. Keep the old endpoint and callbacks operational for the agreed transition period. Confirm HTTPS, sign-in, saved work, video delivery, email and Instagram with an authorized account. Track provider review separately; do not claim readiness from DNS alone.

For rollback, restore the captured DNS records and TTLs, prior host/configuration and exact Meta callback/app settings; allow for DNS caching. Retain original secrets, data stores, old media and browser access throughout. Verify sign-in, saved work, R2 playback and Instagram again. Do not delete or overwrite newer user data when restoring a configuration snapshot.

## References

- [Email authentication and DNS records](https://developers.cloudflare.com/dmarc-management/security-records/)
- [Null MX specification](https://www.rfc-editor.org/rfc/rfc7505)
- [Meta app review guidance](https://developers.facebook.com/docs/resp-plat-initiatives/appreview/tutorial/rejection-guide/)
