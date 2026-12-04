# Instagram Chrome flow verification

**Verified on 2026-12-04**

The signed-in local Chrome session opened Library and followed Instagram sharing to the selected saved export. The existing video loaded with 45.9 seconds of playback and no visible errors. The normal authenticated integration endpoint returned the connected @creatorpulse_official account. Publishing was disabled in the environment and the public media origin was unset.

Installed Google Chrome passed both desktop and mobile versions of the automated Library-to-Instagram flow. These tests use fixture OAuth and Meta responses. They cover the exact export across reconnect when a newer export exists, confirmation cancellation by keyboard, caption editing and copying, feed placement, uncertain status, Library reopen, reload, receipt link, accessibility and MP4 download.

## Fixes

The worker now downloads the complete issued public media URL before creating a Meta upload container. It requires HTTP 200, video/mp4, bounded size, a complete body and a matching SHA-256. Redirects fail verification and the request has a 60-second timeout. This check runs while the grant is bound to the creating job. Account access and lease ownership are checked again afterward. Verification failure marks the attempt unavailable and revokes its grant before Meta receives it.

This verifies the bytes reachable at preflight time. A delivery outage during Meta's later fetch can still fail the upload. A previously errored upload remains terminal before publication. Passing the public checksum is required before any approved live verification.

The sharing screen now explains when Instagram publishing is unavailable. A temporary 503 status-read error is displayed with a retry action so that a service outage cannot silently appear as normal manual-sharing mode.

## Verification

The Instagram suite passed 63 tests, with the opt-in database/queue case skipped. New regressions cover complete streamed downloads, truncation, changed content, partial responses, an HTML response, public verification failure before container creation and the 503 retry state. Typecheck and scoped lint passed.

The owner approved one new public test using the existing synthetic binary-search MP4 and exact caption. Both attempts stopped at full public media verification, with zero Meta upload or publish calls. A 60-second retry also failed verification. The temporary tunnel was stopped after cleanup. The final external link check returned 502. This demonstrates the new safeguard, while a complete live Reel remains unverified. The earlier truncated Reel remains online at the owner's request.

Local publishing has no configured media origin and remains disabled. A stable HTTPS origin serving the API's exact media route and complete verified MP4 bytes is required to complete live posting. The live test's MongoDB, Redis and temporary media tunnels were isolated from the running application's data. See the [IGP-06 packet](IGP-06_META_APP_REVIEW.md) for the prior post and remaining acceptance work.

## Successful direct upload follow-up

On 2026-12-04 the approved new Reel passed Meta's resumable byte-upload flow with one create, upload and publication. Chrome verified 34.176 seconds of 720×1280 playback, and Graph verified the exact caption and account. The downloaded rendition decoded successfully with the expected diagrams and captions. Local publishing is now enabled in resumable mode. The public-host dependency described above applies to URL mode. The normal local video page shows Publish to Instagram, opens the official account review and cancels without submitting. See [direct-upload evidence](evidence/igp06-direct-upload.json).
