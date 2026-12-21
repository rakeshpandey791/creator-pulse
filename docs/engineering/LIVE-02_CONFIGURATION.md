# LIVE-02 isolated deployment preparation

The live Compose stack is separate from local development and is not yet deployed. It uses a Caddy HTTPS reverse proxy, separately tagged web/API/worker images, a private Redis queue and a shared video scratch volume. MongoDB and, when video is enabled, R2 remain external. Only the proxy publishes ports. Staging and production must use separate hosts or independently isolated stacks, data stores, credentials, media namespaces and proxy ports; a single host remains a shared failure domain.

## Configuration and image builds

1. Create a private environment file outside the repository based on `docker/live.env.example`. Inject distinct high-entropy `AUTH_SECRET` and `GENERATION_WORKER_SECRET`, MongoDB credentials, an HTTPS reset-mail webhook, exact web CORS origin and a real Groq or Gemini key. The same generation secret must reach API and worker. Do not use actual credentials as Docker build arguments or commit them.
2. Export `LIVE_ENV_FILE` pointing to that file, `LIVE_REDIS_ENV_FILE` pointing to a separate private Redis environment file, a unique immutable-release `LIVE_IMAGE_TAG`, `PUBLIC_WEB_HOST`, `PUBLIC_API_HOST` and `NEXT_PUBLIC_API_URL=https://<PUBLIC_API_HOST>/v1` in the deployment shell. Set a random URL-safe Redis password of at least 32 characters in the Redis file, and use the same password in the application's `REDIS_URL` (see the examples). The Compose Redis service is internal, authenticated, non-root and persistent; its traffic is not TLS-encrypted on the local container network. External Redis connections must use `rediss:`. Hostnames are bare hostnames without paths. Use staging names for staging. These variables are used by `docker compose -f docker-compose.live.yml config --quiet` and `docker compose -f docker-compose.live.yml build`; the web URL is baked into the browser bundle at build time.
3. The build validates the public API URL. API/worker startup validates the critical configuration; the API also checks that its web host, API host, build URL and CORS agree. Enabled video requires an explicit private R2 configuration. Mock checkout and its webhook are disabled in this live stack. Local Compose remains unchanged.
4. The worker uses `http://api:3001` inside the private Compose network and Redis's internal service name. Health checks cover the web and API HTTP endpoints, Redis ping and worker readiness file. The worker marker signals initial startup only; it does not establish ongoing queue or downstream-provider health. Set up separate monitoring and test dependency failures and recovery before release.
5. Caddy obtains public TLS certificates only when valid DNS, reachable ports and the provider's issuance requirements are satisfied. Confirm firewall rules and TLS after deployment. The Compose file and Caddyfile alone do not provision DNS, certificates, cloud resources or external dependencies.

For the 2–3 user ReelRahi beta, export `BETA_INVITES_ENABLED=true` before building the web image and starting Compose. Set `BETA_SIGNUP_EMAILS` to the comma-separated list of invited addresses and `BETA_SIGNUP_CODE` to a randomly generated code of at least 32 characters in the private API environment file. The web signup form asks for the code and the API requires both the code and an invited email address before creating an account. Share the code privately with the testers. The code and email list are runtime configuration and must stay out of build arguments and source control.

The deployed Oracle micro beta uses systemd and a loopback-only API and Redis connection. Set `LIVE_HOST_NETWORK=loopback` only for that topology. The beta can run without a reset-mail webhook, and the invitation build hides the password reset link. The API returns service unavailable for password reset when the mail adapter is absent. See [the beta deployment notes](LIVE-03_PERSISTENCE_RECOVERY.md) for the active deployment.

The proxy serves the homepage and account entry pages with `Cache-Control: no-store` so users reopening them receive the current web build. If an open tab still submits to a previous API hostname after a deployment, reload the page before using the form again.

For rollback, keep the previous verified image digests, environment/config snapshot and data backups. Restore those artifacts and routing only after checking schema compatibility; do not overwrite newer data or revoke working keys. Build tags identify images locally but are not immutable: record content digests and the exact reviewed source commit before deployment.

## Verification and remaining work

On 8 December 2026, local ARM64 web, API and worker images were built with synthetic staging URLs. All run by default as the non-root `creatorpulse` user. The worker's FFmpeg and Whisper commands ran, and the speech model's SHA-256 matched its pinned checksum. The web image contained the HTTPS staging API address without the localhost API fallback in its static bundle, and runtime images exclude development dependencies. The pinned Caddy configuration validated for synthetic hostnames. No public certificate or TLS connection was issued or tested.

The following local image IDs were recorded before documentation-only updates. They are working-tree test artifacts, not approved release images; the repository has uncommitted changes and the tag is mutable:

| Image  | Local image ID                                                            |
| ------ | ------------------------------------------------------------------------- |
| web    | `sha256:2a170835d00a55ac79dbb3947e292edd83ad1ed76f4e7ef77a1ce97c3cbeaeb7` |
| API    | `sha256:ac9f8845af557da35cceb0aefc7f34239a62d5a41ec4791cb8a3398cf95fa9d9` |
| worker | `sha256:304565c82104feb28318060961becd5ef2559a3d853428ad0be7fe91a6c2a7bd` |

An isolated Docker network with disposable MongoDB, Redis and synthetic configuration verified web HTTP, API health, worker readiness and worker-to-API connectivity. The API allowed the configured CORS origin, omitted the allow-origin header for an untrusted origin, and returned 503 for mock checkout. With the test MongoDB stopped, the API failed at startup; after restarting the database and services, web, API and worker checks passed again. The disposable containers and volume were removed. This was a local standalone MongoDB smoke, not a transaction, cloud dependency, queue-loss or real provider test.

After the PostCSS and Next configuration changes, the desktop and mobile Chromium first-visit browser checks passed, as did the targeted billing, live-configuration and controller tests, type checking, lint and secret scan. These use local fixtures and do not establish real-account continuity.

The PostCSS advisory was addressed with an npm override to `8.5.32`, and `npm audit --omit=dev` reported zero advisories after the lockfile update. The complete development dependency tree still reported 17 advisories, including four critical; review and remediate build/test environment exposure separately. The runtime image uses `npm prune --omit=dev`; a container image and operating-system package scan is still needed. Node, Caddy and Redis images are pinned to digests, but Alpine package repositories remain mutable, so builds are not yet fully reproducible.

Oracle A1 capacity, a frozen reviewed source commit, actual staging image digests, real HTTPS and browser checks, cloud Mongo/Redis failure behavior, encrypted secret management and independent review remain open. The real email sender, production R2 settings, backup/restore, provider quotas and public policies are handled in later LIVE tasks. Do not use the illustrative `example.com` addresses or synthetic test credentials for deployment.
