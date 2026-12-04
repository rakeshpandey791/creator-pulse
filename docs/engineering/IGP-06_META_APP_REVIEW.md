# CreatorPulse Instagram App Review packet

**Status on 2026-12-04** · Draft assembled for internal review. The follow-up managed publication passed full playback through direct byte upload. Submission and Advanced Access remain pending.

## Managed test

| Item              | Approved test value                                                                                                        |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Destination       | `@creatorpulse_official`, the connected professional test account                                                          |
| Video             | CreatorPulse synthetic binary-search explainer, `reel-candidate.mp4`, 34.16 seconds, 720 × 1280                            |
| SHA-256           | `6d859a14bd5653b74657d86cf61dab2288e8b1897aae0e2dfb44a91387e27793`                                                         |
| Instagram caption | CreatorPulse test Reel: Binary search finds a target in a sorted list by checking the middle and halving the search range. |
| Placement         | Public Reel, with profile-feed sharing off                                                                                 |
| Delivery          | Temporary HTTPS delivery scoped to this exact export and attempt                                                           |
| Publication       | One explicit confirmation, with a repeat of the same request checked for reuse of the original job                         |

The owner approved this exact post and temporary link. The local MP4 passed Instagram export inspection and matches the bytes Meta previously processed to a ready container. The ready-container proof and live disconnect and revocation were separate tests. [Container evidence](evidence/igp01-live-container.json) · [Connection evidence](evidence/igp02-live-connection.json) · [Delivery evidence](evidence/igp03-media-handoff.json)

On 2026-12-03, Meta blocked token inspection and quota reads with Graph code `200`, subcode `5258005`. The owner completed account verification. Meta initially showed the confirmation as pending, then lifted the block. The saved connection's assignment and publishing quota checks passed. The first temporary delivery attempts stopped during HTTPS preflight before sending upload or publish requests.

On 2026-12-04, two identical confirmations returned the same saved job. The temporary media-only HTTPS route passed HEAD and byte-range checks, and Meta fetched it twice. The same container initially reported `ERROR`. It later returned `FINISHED` on two read-only checks. I manually resumed the isolated job after those checks, and the worker issued one publish request for that container. The old media link returned 404. Meta verified the exact caption, destination and Reel permalink. The published rendition measured 0.57 seconds against the 34.16-second approved source, and Chrome playback was also under one second. The owner asked to leave the single test Reel online for inspection. [Test Reel](https://www.instagram.com/reel/DgfyTq1sGOg/) · [Redacted live evidence](evidence/igp06-live-publish.json)

The first managed test failed playback acceptance. A successful HEAD, byte range and late `FINISHED` were insufficient to verify complete media. For the next approved test, verify the full HTTPS download against the source SHA-256 before creating the container, and keep a previously errored container terminal before submission. When Meta reports `ERROR` after a publish request, the worker now keeps the job in read-only reconciliation on that same container. The next test requires a reliable media-only origin and approval for a new public post.

All 54 Instagram tests passed on 2026-12-04, including queue recovery with disposable MongoDB and Redis and the two regressions for contradictory Meta container status. Negative-path tests cover cancelled confirmation, reconnect to the exact export, inaccessible and expired downloads, owner isolation, provider rejection and quota, lost responses, and a replay that stays on the original container. The local MP4 decoded successfully and sampled frames showed the midpoint pointer, range updates and corresponding captions. Desktop and mobile Chromium tests cover the confirmation and receipt journey with fixture responses. [Publishing job tests and creator flow](INSTAGRAM_REELS_PHASE1.md#igp-04-publishing-jobs-and-receipts)

A follow-up Chrome repair on 2026-12-04 adds a complete public-file checksum verification before Meta container creation. The owner approved a new test. Both delivery attempts failed that preflight, so zero additional Meta upload or publish requests were sent. See the [Chrome verification record](INSTAGRAM_CHROME_QA.md).

## Successful direct upload follow-up

On 2026-12-04, the owner-approved exact Reel was uploaded through Meta's supported resumable local-file endpoint. One container and one byte upload led to one publication, and repeated confirmations reused the original job. The downloaded Instagram rendition contains 34.17 seconds of 720×1280 video and 34.49 seconds of audio. Complete decode and sampled diagram/caption frames passed. The local app is now configured for direct uploading, and Chrome shows its normal publish-review control. [Verified Reel](https://www.instagram.com/reel/Dgg2Ey7TnBm/) · [Redacted evidence](evidence/igp06-direct-upload.json)

## Permission justification

| Permission                  | How CreatorPulse uses it                                                                                         | What the recording should show                                                                                                                            |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `instagram_basic`           | Identify the assigned professional account and show its handle for confirmation.                                 | Connect Instagram, grant profile access, select the professional account, and see the same handle on the confirmation screen.                             |
| `instagram_content_publish` | Upload and publish the exact completed video when the creator confirms the destination, caption and feed choice. | Review the export, click Publish Reel, observe status, and open the resulting Reel.                                                                       |
| `instagram_manage_messages` | Required by the tested Unified Login configuration. CreatorPulse has no messaging feature.                       | Show the actual consent prompt. Ask Meta to confirm the correct review or configuration route for the required scope before requesting any access for it. |

The Unified Login setup has additional required configuration inputs. The requested publishing use case covers the two scopes used by CreatorPulse. Keep reviewer instructions aligned to the exact configured consent screen. Exclude ads and comments from the publishing request. [Meta Unified Login setup](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/get-started) · [Meta App Review](https://developers.facebook.com/docs/resp-plat-initiatives/app-review/introduction/)

## Reviewer instructions

1. Open the reviewer-accessible CreatorPulse staging URL and sign in with the dedicated CreatorPulse reviewer credentials supplied through Meta’s review form.
2. Open **Settings → Profile → Instagram**. Choose **Connect Instagram**. Complete the Meta consent flow with the professional account assigned for testing. Back in CreatorPulse, confirm that the assigned account appears as connected.
3. Open **Library → Your videos → Instagram sharing** for the prepared synthetic export. Play the exact saved MP4. Verify the destination matches the account connected in step 2.
4. Enter the approved test caption, leave **Also share to the profile feed** unchecked and choose **Publish Reel** once. Wait for **Published to Instagram** and choose **View Reel on Instagram**. Confirm the correct account, caption, video, audio and captions.
5. Reopen the export from Library. Confirm the saved status and receipt are still present. Download the MP4 and use **Copy caption** to demonstrate manual sharing. Return to Settings and use **Disconnect Instagram** if the reviewer is finished and no operation is still pending.

Capture the signed-out start, the CreatorPulse sign-in, Meta consent and account selection, confirmation, successful receipt, and the published Reel. Use an English interface and redact login details, session material and temporary video links. Supply access through the approved reviewer channel. Unified Login uses a professional Instagram account for testing. [Meta screen-recording requirements](https://developers.facebook.com/docs/app-review/submission-guide/screen-recordings/) · [Unified Login test accounts](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/get-started)

## Privacy and deletion materials

**Draft integration disclosure for the privacy notice.** When you connect Instagram, CreatorPulse stores the selected professional account handle and provider identifiers, connection state, and an encrypted authorization credential. When you confirm a Reel, CreatorPulse sends Meta the selected MP4, post caption and placement choice. CreatorPulse saves the publication status and receipt so you can reopen them from Library. The temporary media link is limited to that export and expires within eight minutes or sooner if the export expires. Local export downloads are normally available for seven days. The tested Unified Login may display a messaging permission. CreatorPulse’s publishing workflow does not read, store or reply to direct messages.

**Draft deletion instructions for the public support page.** In CreatorPulse, open **Settings → Profile → Instagram → Disconnect Instagram** to revoke the connection. If a removal is pending, use **Finish disconnecting**. To request deletion of CreatorPulse account data or saved Instagram publishing history, contact CreatorPulse through the privacy contact displayed on the published support page. Include the email associated with your CreatorPulse account and the connected Instagram handle if available. CreatorPulse should verify ownership, acknowledge the request and report completion after processing it. To remove a Reel already published to Instagram, use Instagram’s own post controls.

Disconnect removes the integration’s access. Account and history deletion require a separate deletion path. The existing signed deauthorization handler handles revocation events. It does not implement the Meta data deletion callback and status response. Publish a working deletion-instructions page with an owned contact and verified handling, or implement and test the dedicated callback before configuring it in Meta. Add the final privacy URL and deletion URL to the review form only after both are reachable. [Meta data deletion instructions and callback](https://developers.facebook.com/documentation/development/create-an-app/app-dashboard/data-deletion-callback)

## Before submission

- Verify a complete Reel from a reliable HTTPS media origin and capture the live receipt and redacted screencast.
- Supply a reachable HTTPS staging app, stable OAuth callback, reviewer credentials and professional test account access. Verify these independently of the local developer browser.
- Review and publish the privacy and deletion pages with a verified contact and deletion request handler.
- Confirm the final scope list, messaging-scope treatment and any required business verification in the app dashboard.
- Record internal acceptance, the actual submission status and the access level returned by Meta before opening a creator cohort.
