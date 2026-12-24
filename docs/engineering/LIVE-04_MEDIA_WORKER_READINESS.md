# LIVE-04 media and video worker readiness

Started 13 December 2026. The current rollout scope is the two active beta
testers. Video jobs are disabled on the current Oracle VM, which continues
to serve the app and script worker.

## Storage and playback

- The existing STOR-01.6 check wrote synthetic narration and an export to the
  designated private R2 test bucket under a fresh namespace. Narration and
  signed download verified byte for byte. A signed byte-range response
  returned HTTP 206, an unsigned request was denied, and the test objects were
  removed.
- Synthetic 30-, 45- and 60-second exports opened and seeked from the live
  ReelRahi origin in desktop Chrome and mobile Chrome emulation. All objects
  created for this check were removed. Direct cross-origin JavaScript
  range fetches from the live origin failed. The current player uses the
  signed URL as a video element source, and downloads use the authenticated
  API. Keep these behaviors in mind when configuring CORS on the production
  media bucket and check both paths in staging.
- The production backup bucket holds database snapshots. The separate private
  Standard media bucket and scoped credential passed signed delivery and
  lifecycle checks on 16 December. The current database has zero video exports
  and zero media records. See the production bucket evidence below.
- Sixteen existing storage, signed delivery, player retry, Library and
  retention tests passed.

## Rendering and worker recovery

The offline render matrix used synthetic audio and captions. All three
exports have 720 × 1280 H.264 video, AAC audio, and a complete decoded audio
track. Sample frames from each template matched their previews within the
existing tolerance. The measurements are from local macOS with its hardware
encoder. They do not establish Oracle performance or language quality.

| Duration   | Local render and inspection | Peak resident memory |
| ---------- | --------------------------: | -------------------: |
| 30 seconds |                11.1 seconds |              185 MiB |
| 45 seconds |                16.7 seconds |              189 MiB |
| 60 seconds |                20.8 seconds |              199 MiB |

The isolated Linux MongoDB and BullMQ check interrupted a worker, recovered
its 30-second export, handled eight concurrent replays, and charged the
export allowance exactly once. The optional `VID05_LIVE_OUTPUT` path kept
the temporary rendered file outside the repository.

## Host capacity and activation

- The Oracle VM reported 945 MiB total RAM, 394 MiB available RAM, 449 MiB
  swap in use and about 22 GB of free disk while the app, script worker and
  Redis were running. The host lacks FFmpeg, ffprobe and Whisper on its
  executable path.
- The pinned base Whisper model matched its checksum in the existing Linux
  ARM64 worker image. The first constrained attempt reached the deadline,
  but its generated audio was silent. It only served as a resource probe.
  The repeat used 30 seconds assembled from the [upstream English speech
  fixture](https://github.com/ggml-org/whisper.cpp/blob/v1.9.5/samples/jfk.wav).
  With one CPU and a 768 MiB cap, it produced six segments in 41.9 seconds
  and used about 297 MiB at peak. At a quarter of one CPU and 320 MiB, the
  same input reached the 120-second deadline without captions. These local
  limits model possible staging headroom. The measurements do not establish
  x86 Oracle performance or caption timing for creator recordings.
- Oracle's refreshed Hyderabad capacity report returned
  `OUT_OF_HOST_CAPACITY` for both free A1 shapes checked, at one OCPU with
  either 3 GB or 6 GB RAM. No instance was provisioned. Video remains
  disabled on the Oracle micro VM.
- Before activation, verify the selected Linux worker, private media bucket,
  lifecycle and access controls together in staging. Measure recognition and
  rendering under realistic concurrency and resource limits, and complete
  browser, creator sample, caption quality and existing-export checks.
  Keep the worker at one video job at a time for this beta.

## Two-tester activation

On 16 December, the homepage and API health both returned HTTP 200 with
valid TLS. A read-only query verified the deployed storage validators from
migrations 017 and 018. Production contained one video project and zero
exports or stored media, so there was no existing file to migrate.

### Production media ready

- Created the private `reelrahi-production-media` bucket with Standard storage
  in Asia Pacific. Public access is disabled. The object read/write credential
  is limited to that bucket and held in an ignored, owner-readable local
  environment file for the worker deployment.
- The application retains narration for seven days and final exports for
  30 days. The bucket's `reelrahi-prod/narration/` and `reelrahi-prod/export/`
  lifecycle backstops expire objects after eight and 31 days, respectively.
  Verified both expiration headers on disposable objects.
- CORS permits GET and HEAD with Range from `https://reelrahi.com`. A signed
  range read returned HTTP 206 with the expected origin header. A different
  origin received no allow-origin header and an unsigned request was denied.
- Passed a real upload, render, signed download checksum and range check in
  the dedicated bucket using synthetic media. Removed the render fixtures and
  the separate lifecycle probes. The R2 account showed about 357 MB of storage
  and $0 billable usage before the check. Future usage shares the account-wide
  [R2 Standard free allowance](https://developers.cloudflare.com/r2/pricing/#free-tier).
- Passed 85 focused storage, job, rendering, caption, HTTP and workspace tests.
  Two optional database integration tests were skipped in this pass. Earlier
  isolated database and queue recovery results are recorded above.

### Free compute blocker

Oracle rejected the 1 OCPU, 6 GB Always Free A1 worker in Hyderabad AD-1
with an out-of-capacity error. The Oracle inventory still showed just the
existing production VM. Its available memory varied from 147 to 476 MiB
during the checks, with 471 to 908 MiB of swap in use. Video jobs remain
disabled. The running app, Redis and network configuration were untouched.

A second micro VM was evaluated with a local Linux ARM64 container capped
at a quarter CPU and 768 MiB of RAM. The 60-second English sample hit the
current 120-second transcription deadline without a transcript. Peak memory
was about 494 MiB. This is a constrained local test of the worker and does
not measure Oracle x86 burst performance. It leaves the micro VM option
unverified for the full 30–60-second flow.

When a suitable free host is available, run the Linux worker in staging at
concurrency one and check 30-, 45- and 60-second creator recordings,
caption quality, complete 720p playback and download on desktop and mobile,
and recovery from an interrupted job. Keep the worker-to-Redis path private.
After the checks pass, allow only the two tester IDs and verify one
creator-voice render through the live queue and R2. Leave AI narration and
Instagram publishing disabled for this rollout. To roll back, close video
job admission and preserve the private media and job records.

### Isolated executor

The Modal Starter workspace has a $1 monthly usage limit and $1 of included
compute without a payment method. The executor scales to zero, uses CPU, and
processes one request at a time. Its deployment uses Modal proxy authentication
and a separate ReelRahi request token. It receives recording bytes and the
job's required script or render inputs. The existing coordinator retains job
leases, quotas and R2 persistence. The executor runs the existing FFmpeg
and Whisper pipeline in a separate container with temporary scratch storage.
[Modal usage limits](https://modal.com/docs/guide/budgets)

The isolated HTTP path passed local audio normalization, six English caption
phrases and a 900-frame MP4 export. An unauthenticated health request received
HTTP 401. The remote executor image uses the same checksum-pinned base model
and codec sources as the existing worker.

The coordinator can run separately on a dedicated host or share the existing
research and script worker process. Supply the two eligible creator IDs,
the private R2 credentials and the executor URL and tokens in its service
environment. Keep video admission closed during a production outage. The
video privacy disclosure belongs in the same rollout.

Oracle returned to Running during the 16 December recovery. The public
homepage, sign-in page and API health returned HTTP 200 with trusted TLS.
All five services were active and the script worker logged readiness. The
recovered VM reported 498 MiB of RAM and about 199 MiB available while idle.
Production video admission stayed closed during recovery and isolated staging.

The hosted executor passed a disposable queue-to-R2 run for 30-, 45- and
60-second recordings. The 30- and 60-second English fixtures produced six
and eleven automatic caption phrases. The 45-second fixture returned manual
review for invalid timings and exported after captions were supplied. Signed
download checksums, range reads and idempotent export accounting passed.
The tests removed their temporary media. Both authentication layers rejected
requests that lacked their respective credentials.

The private production canary bound only to loopback and used the two active
tester IDs. Its startup peaked at about 110 MiB, and the existing API
stayed healthy during that check. On 17 December a later public and SSH check
timed out again. Oracle still showed Running. Public video routing had yet
to be enabled. The cause of the recurrence is unconfirmed.

The guest agent accepted a command scoped to stopping the transient video
canary. It had yet to report execution when checked. Automatic approval
review blocked a new graceful reboot pending explicit approval for this
incident.

The owner approved one graceful reboot of the existing Oracle VM during
the 17 December outage. Oracle entered Stopping with Force reboot unchecked.
At 00:00 IST on 18 December, the homepage, sign-in page and API health
returned HTTP 200 with valid TLS. SSH was reachable, all five core services
were active, and the script worker reported ready. The transient video
canary was inactive. The guest retained only the current boot journal, so
the cause of the outage remains unconfirmed. Video job admission is closed.

### Combined worker check

On 18 December IST, the current research and script worker also ran the video
coordinator in a local Linux ARM64 container with a 142 MiB memory limit,
no swap and half a CPU. It used disposable MongoDB, Redis and local media
storage, and the authenticated Modal executor. While the synthetic
60-second English recording was processing, the script queue forwarded a
job to a test HTTP handler in 28 ms. The recording produced 24 automatic
caption segments. The 720 × 1280 H.264/AAC export matched its saved checksum
and consumed one export slot. Peak container memory was 99 MiB with no
out-of-memory events. This check measures the combined worker and script
queue forwarding. The earlier hosted R2 check covers signed delivery. The
production web build containing the video privacy disclosure passed locally.

The Oracle guest has 1 GiB online and 448 MiB reserved for its active crash
capture kernel. Linux reports 498 MiB of usable RAM. This explains the
difference in capacity readings. The earlier outages still have no verified
cause. Keep the reservation intact while the owner decides whether to trade
crash-dump capture during this boot for more capacity. The homepage,
sign-in and API health remained reachable through the isolated test. The
production creator-voice switch is still off.
[Oracle crash dump guidance](https://docs.oracle.com/en-us/iaas/oracle-linux/oci/diagnostics-kdump.htm)

### Production activation

On 18 December IST the owner approved releasing the crash-dump reservation
for the current boot. Usable RAM rose to 946 MiB. The prior reservation and
crash-dump service return on the next reboot. No boot configuration changed.

The release at `/opt/reelrahi-beta/release-live04-video` serves the pilot
through the persistent `reelrahi-live04-api`, `reelrahi-live04-web` and
`reelrahi-live04-worker` units. The API and web use loopback ports 3106 and 3107. The earlier API remains running for script-worker forwarding. The
previous web and worker units are disabled. Caddy's prior configuration is
saved at `/etc/reelrahi/Caddyfile.before-live04`. The pilot configuration
enables video for exactly two creator IDs, uses private R2 and delegates
rendering and transcription to Modal. The live privacy page describes
both processors. The homepage, login, privacy and API health returned 200
with valid TLS, and the combined worker reported ready. A real production
creator-voice upload and export has yet to be verified.

At the next production check on 18 December IST, both public HTTPS endpoints
timed out and SSH timed out during banner exchange. Oracle's instance page
did not load its controls. No creator-voice test was started. The cause of
the outage remains unconfirmed and recovery is pending.

### AI narration production follow-up

Following another graceful reboot, public website and API health returned
HTTP 200. The owner-approved crash-dump reservation was released for this
boot, with crash dumps unavailable until the next reboot. The service
`reelrahi-live04-voice-api` now serves the two-account pilot on port 3108.
Its private environment enables ElevenLabs in non-commercial test mode,
with the same two creator IDs as the video pilot. The previous API route is
saved in `/etc/reelrahi/Caddyfile.before-live04-voice` for rollback.
Minimal x86 FFmpeg 8.0.1 audio binaries were built locally from the pinned
source checksum, tested with a short synthetic ElevenLabs sample, and
installed at `/opt/reelrahi-beta/audio-tools`.

One signed-in tester selected AI voice and generated a ready 33.6-second
take using slower pace. A prior natural-pace take was rejected at 29.7
seconds and may have consumed provider characters. The site and API were
healthy afterwards. A complete production export and the second tester's
browser journey remain unverified. ElevenLabs attribution is required for
these non-commercial test takes.

### Two-tester completion

The owner reported verifying the full production video export and the second
tester's flow. This owner verification completes the two-tester LIVE-04
acceptance. The website and API returned HTTP 200 during follow-up. ElevenLabs
narration remains limited to non-commercial testing with attribution.

A separate credits failure was caused by a cancelled internal entitlement
for the current month. Creating a replacement conflicted with the unique
creator-period index. The credits API now reactivates that free entitlement
and checks the existing ledger before granting. A live credits request
returned HTTP 200 after deployment. The fixed API runs as
`reelrahi-live04-credit-api` on loopback port 3109. Its prior proxy route is
saved at `/etc/reelrahi/Caddyfile.before-credit-fix`. The superseded voice
API is stopped and disabled. The earlier API on port 3001 remains in use by
the script worker.

To roll back, restore the saved Caddy configuration and reload the proxy,
start and enable the earlier web and worker services, then stop and disable
the three LIVE-04 units. Verify public HTTPS and worker readiness. Retain
the R2 objects and database records.

## Monthly export allowance update

The December 2026 beta now permits 60 successful exports per creator per UTC
month and 120 across the two testers. The API and worker both load these
values from `/etc/reelrahi/exports60.env`. Prior completed exports continue
to count toward the allowance. Repeated downloads consume no new slots.

The API runs from `/opt/reelrahi-beta/release-exports60` as
`reelrahi-exports60-api` on loopback port 3116. Both public API routes point
to that port. The existing web service continues on port 3115, and the
background worker uses the same updated release through its
`30-exports60.conf` service override. The previous API is disabled. Caddy's
prior routing is saved at `/etc/reelrahi/Caddyfile.before-exports60`.

Live allowance reads returned 60 remaining slots for one tester and 57 for
the tester with three successful exports. Queue checks preceded the worker
switch, and website and API health checks passed after the traffic switch.
