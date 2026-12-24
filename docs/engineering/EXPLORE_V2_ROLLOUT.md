# Explore v2 rollout — 24 December 2026

Status: deployed at <https://reelrahi.com/app/explore> following owner approval
of the desktop/mobile Stitch revision.

## Behavior

- Compact search, suggested prompts, two-column desktop and single-column
  mobile idea gallery. Inline SVG concept illustrations require no uploaded
  media, external image service or additional provider calls.
- Pending desktop filters and the mobile filter dialog use an explicit Apply
  action. Cancel discards dialog changes. Query, applied filters and history
  visibility survive reload/back navigation through the page URL.
- Completed/started work and near-identical covered titles are excluded from
  fresh Explore results per creator, including provider-cache replays, refresh
  and cursor pages. Filtering scans beyond used rows to fill eligible pages.
  Today retains its existing translated starter-family exclusions.
- Show completed is off by default. Opting in shows matching existing work
  separately with View Reel, Open script or Continue editing. Only successful
  exports receive the Reel exported status. All history is considered, rather
  than just the two recent rows used by Today.
- Save/unsave, Dismiss/Undo, loading, empty and retry states remain available.
  New scripts retain the existing 3-credit cost. No export allowances changed.

## Verification

- `npm run check`: passed; 533 tests passed, 6 skipped. Formatting, lint,
  TypeScript, language evaluation, secret scan, architecture, configuration
  and other configured gates passed. The initial restricted test run could
  not open loopback ports; the complete run with local test servers passed.
- `npm run build`: passed for all workspaces. Web rebuilt with the production
  same-origin API URL, invite-beta and password-reset flags.
- Six Playwright checks passed across desktop/mobile: Explore v2, the existing
  search flow and Today regression. Includes accessibility scans, no horizontal
  overflow, filter Apply/Cancel, English selection, history, save/dismiss/Undo,
  query restoration and error recovery.
- Staged and public authenticated API checks passed for the two authorized
  beta accounts. Creator 1 had 7 excluded ideas and creator 2 had 1. Each
  targeted search returned five fresh suggestions and one matching owner
  history row. Existing sessions were used without changing credentials or
  creating scripts, exports or public posts.
- Public homepage, Explore, Today, Library, account/support pages, API health,
  search authentication and old/new browser assets passed. Live desktop/mobile
  browser smoke checks additionally validate the deployed bundle and dialog.

## Deployment and rollback

Built off-host and staged beside the previous release; Caddy switched only
after candidate health, routes/assets and both QA-account checks passed.

- Release: `/opt/reelrahi-beta/release-explore-20261224`.
- Enabled services: `reelrahi-explore-web` on loopback 3122 and
  `reelrahi-explore-api` on loopback 3123.
- Bundle SHA-256:
  `58d1ead3414428dbf60464dc30d80bd961c691d9312db9523fcf2a8f5a47b050`.
- Previous browser assets were copied into the new release. The old web/API
  processes were retired after the successful public checks to release memory.
- Rollback configuration: `/etc/reelrahi/Caddyfile.before-explore-20261224`.
  Start `reelrahi-today-web` and `reelrahi-today-language-api`, verify their
  loopback 3120/3121 health, restore the configuration and reload
  `reelrahi-proxy`. Retain the new services until rollback checks pass.

No migration, reboot, new hosting resource or paid plan was required.
Sampled public website/API checks observed no failed responses during rollout;
sampling does not establish uninterrupted service for every possible request.
