# LIVE-07 beta activation and monitoring

Started 15 December 2026. The owner approved starting LIVE-07 after the
second tester's production generation check passed. The launch scope is
the two registered, onboarded testers on the existing free beta.
The third signup is deferred for this milestone.

## Live baseline

- The canonical HTTPS homepage, signup, sign-in, recovery, Privacy, Terms,
  Support and API health returned HTTP 200 with a trusted certificate.
  HTTP and the `www` hostname redirected to `https://reelrahi.com/`.
- Production CORS returned the allow-origin header for
  `https://reelrahi.com`. The untrusted test origin received no allow-origin
  header.
- The Oracle web, API, worker, Redis and Caddy services were all active.
  The API returned an internal metrics snapshot containing counters and
  observations. The host reported about 23 hours of uptime, 440 MiB of
  available memory and 430 MiB of swap in use at the checkpoint.
- Invite-based signup, Groq and Resend password recovery are active.
  Video jobs, AI narration and Instagram connection and publishing are
  disabled. Production billing retains the beta checkout guard.
- Migration 019 is verified in production. One tester had an existing
  successful script. The approved second-tester draft completed through
  the production queue and Groq, and its three-credit refund was verified.
  See the [LIVE-06 production evidence](LIVE-06_STAGING_VERIFICATION.md#production-follow-up).

## Release and rollback baseline

The active release is the existing systemd bundle under
`/opt/reelrahi-beta/release-live05-mail-tSpwS2`. Its entry point and build
fingerprints are recorded below.

| File               | SHA-256                                                            |
| ------------------ | ------------------------------------------------------------------ |
| API entry point    | `a9dca5dd84fef70c8ec0c66d6d11c0ea286d5f00bc3154fe41610f34fa2dc4fc` |
| Web build ID file  | `1792b2fc1ac98d3bfb58d539ca5618d0891a1d34ced452eb805e89480c01d74a` |
| Worker entry point | `584b2dd1e37bc8219c01f65993411083166affbaa9539b376c7442e88b0d110d` |

The prior application files are present in
`/opt/reelrahi-beta/release-live05-audit-BEc5R0`, and a private earlier
environment snapshot exists. Roll back only the affected service and its
compatible release settings after verifying that pairing. The previous web
build hides the recovery link. Keep migration 019 in place when reverting
application binaries. Check public HTTPS, sign-in and the worker after an
activation or rollback.

## External monitoring

UptimeRobot Free checks both public endpoints over HTTPS every five minutes.
The checks and email delivery run outside Oracle.

| Monitor                                                                     | Endpoint                             | Verification                               |
| --------------------------------------------------------------------------- | ------------------------------------ | ------------------------------------------ |
| [ReelRahi website](https://dashboard.uptimerobot.com/monitors/805045212)    | `https://reelrahi.com/`              | Up. Simulated DOWN and UP emails received. |
| [ReelRahi API health](https://dashboard.uptimerobot.com/monitors/805045213) | `https://api.reelrahi.com/v1/health` | Up. Simulated DOWN and UP emails received. |

Both monitors email outage and recovery alerts to the ReelRahi support
inbox. Verified delivery in Gmail with UptimeRobot's test notification
action. Both production URLs also returned HTTP 200 with valid TLS during
the check. The temporary setup API key was revoked after configuration.

## Incident response

Rakesh Pandey owns first response through the support inbox. When an alert
arrives, check both monitor histories and retry both public endpoints.
If both time out, check Oracle instance status, SSH reachability and the
HTTPS proxy. If the homepage responds and API health fails, check the API
service and its dependencies. After recovery, confirm both monitors are Up
and check sign-in and the script worker. Record the impact, recovery and
any confirmed cause.

The earlier Oracle freeze cause is still unconfirmed. These checks cover
public HTTP availability. Script generation and queue recovery still need
their own smoke checks during incident recovery. Earlier production
snapshots and the staging restore passed their checks. Scheduled production
backups remain deferred for this cohort. LIVE-07 is complete for the two
registered testers.

During the 17 December incident, public HTTPS and SSH timed out while
Oracle showed the instance as Running. One approved graceful reboot
restored public HTTPS at 00:00 IST on 18 December. The homepage, sign-in
page and API health returned HTTP 200 with valid TLS, and the script
worker reported ready. The available journal covers the current boot only.

During the Instagram rollout check, another graceful reboot restored HTTPS after the website, API and SSH timed out. Persistent journald storage was enabled so the preceding boot can be inspected after a future recovery. Both HTTPS endpoints and SSH timed out again during subsequent work, and both UptimeRobot monitors reported connection timeouts. Oracle requires sign-in before the instance can be checked. The underlying cause remains unconfirmed. Use `journalctl --list-boots` and inspect the preceding boot after host access returns.

On 20 December UTC, a graceful reboot restored both endpoints at 19:23 UTC. The persistent journal recorded a host-wide out-of-memory event that killed `dnf-makecache.service` after it used approximately 670 MiB of resident memory. The cache refresh started again shortly before the latest timeouts. The automatic `dnf-makecache.timer` was disabled and verified inactive to remove this background memory load. Normal package maintenance remains available. The proxy, API, worker, web and Redis services were active after the change. [Oracle timer documentation](https://docs.oracle.com/en/operating-systems/oracle-linux/9/systemd/WorkingWithTimers.html)
