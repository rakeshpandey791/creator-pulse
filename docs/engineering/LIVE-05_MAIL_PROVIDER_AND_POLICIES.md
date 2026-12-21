# LIVE-05 mail, provider controls and policies

Complete for the invite-only ReelRahi beta on 14 December 2026. Password
recovery and the owner-approved policy pages are live.

## Account recovery

The API now supports a Resend adapter as an alternative to the existing
webhook. It builds a one-use link from the configured public web domain.
New links carry the token in the URL fragment, which the browser does not
send in HTTP requests. The reset page strips the token from the address bar
after reading it and still accepts earlier links. Provider outages keep the
same public recovery response for known and unknown addresses. The API records
delivery failures in its audit store.

1. Use the dedicated sending subdomain `mail.reelrahi.com`
   on the [Resend Free plan](https://resend.com/pricing). The published plan
   includes up to 100 messages per day and 3,000 per month. Turn off click and
   open tracking on the sender used for reset emails.
2. Add the DKIM and sending records supplied for the chosen sender
   by the [Resend domain dashboard](https://resend.com/docs/dashboard/domains/introduction).
   Check DMARC alignment on a received message. The apex already has SPF,
   DMARC and a null MX. Use a separate receiving inbox for support.
3. Store a sending key scoped to the verified domain in the private API
   environment. Set `PASSWORD_RESET_MAIL_PROVIDER=resend`,
   `PASSWORD_RESET_FROM=recovery@mail.reelrahi.com` and `RESEND_API_KEY`.
   Use `PUBLIC_WEB_HOST=reelrahi.com` for the reset link.
4. Verify one requested email through a controlled inbox, reset with its
   link, confirm the old credentials and sessions are invalid, and check that
   the used link fails. Verify an expired link too. Then enable the public
   sign-in link with `PASSWORD_RESET_ENABLED=true` for Compose or
   `NEXT_PUBLIC_PASSWORD_RESET_ENABLED=true` when building the systemd web
   release. Restore the previous release and mail settings if delivery fails.

Local checks verified valid configuration, failed delivery without user
enumeration through the response, single use, expiration, and session
revocation. All 17 identity and deployment configuration checks passed.

On 13 December, the signed-in Resend dashboard showed the Transactional
Free plan. Added `mail.reelrahi.com` and published the provider's
`resend._domainkey.mail` TXT and `rsend.mail` and `send.mail` CNAMEs in
Hostinger. The authoritative nameserver returned all three records. The
apex and incoming mail configuration were left unchanged. Resend confirmed
the domain is verified and ready to send. Tracking is off.

Oracle completed a graceful reboot on 13 December. SSH and Redis responded,
and the public API returned HTTP 200.

The owner approved the policy drafts on 13 December. A sending-only key
restricted to `mail.reelrahi.com` was created and transferred directly to
Oracle's private environment. The existing three signup invites were
preserved. The first release used stale compiled API files and rolled back.
The forced rebuild booted the API with the Resend adapter. The VM then
stopped responding over SSH and public HTTPS during deployment verification.

After the next graceful reboot, the public homepage and API returned
HTTP 200. The initial reset test exposed an audit schema error. MongoDB
serialized absent optional fields as null and rejected the audit record
after the mail had been sent. Recovery now omits absent optional fields
and the identity test checks that behavior.

The approved replacement email was accepted by Resend and received in
Gmail. Gmail showed `mail.reelrahi.com` as the signing domain, which
matches the From domain, and `rsend.mail.reelrahi.com` as the return-path
domain. The authoritative nameserver returned the apex DMARC policy. The
raw Gmail DMARC verdict was unavailable in the browser session.

The live API accepted the replacement link and returned HTTP 401 for
reuse, an expired test link, the old password, and the old access and
refresh sessions. Sign-in with the replacement password succeeded. An
unknown address received the generic recovery response. Both disposable
test accounts and their reset records and sessions were removed. The live
sign-in page links to `/recover`, and the reset page sends `Cache-Control:
no-store` and `Referrer-Policy: no-referrer`.

## Live provider posture

- The production credential returned HTTP 200 from Groq's model list and
  included the configured model, `qwen/qwen3.8-27b`. The signed-in
  production organization showed Free ($0) as its current plan, with
  30 requests per minute, 1,000 per day, 8,000 tokens per minute and
  200,000 per day for this model. No plan or billing settings were changed.
  Groq's limits are [shared by the organization](https://console.groq.com/docs/rate-limits).
- Gemini fallback and RAG invitations are absent in the live environment.
  The model client distinguishes daily quota exhaustion from temporary rate
  limits and can do a single bounded Groq repair or recovery attempt for
  script requests.
- Video jobs, ElevenLabs, and Instagram publishing are disabled. The live
  deployment rejects mock checkout. RAG access requires an approved creator
  list and reviewed sources. Keep it disabled until those are in place.

The existing provider routing, quota and failure handling, RAG coverage,
and beta billing fixtures passed 65 checks.

## Published beta policies

### Privacy notice

ReelRahi is an invitation-only beta operated by **Rakesh Pandey**. We use
your email address, name and sign-in records to administer your account.
We store the creator profile, ideas, scripts and edits you save so you can
return to them. The browser keeps session credentials so you can stay
signed in. We record technical and security events to operate the service.

When you request AI ideas or a script, we send the prompt and relevant
context to Groq to produce a draft. Oracle hosts the beta and MongoDB Atlas
stores account and app data. When email recovery is enabled, the mail service
receives your address and the instructions needed to deliver a reset email.
For questions about your data or a deletion request, contact
**rakeshpandey791@gmail.com**.

### Beta terms

Use ReelRahi to test creating and editing short scripts. Keep your account
credentials private and only submit work you own or have permission to use.
Review AI drafts for accuracy and permissions before sharing them.
The beta may have interruptions and usage limits. Send problems or requests
to **rakeshpandey791@gmail.com**. Operator **Rakesh Pandey**.

### Support and account deletion

Email **rakeshpandey791@gmail.com** from the address you use with ReelRahi. For help,
include the page and what happened. For deletion, put “Delete my ReelRahi
account” in the subject. The operator verifies the request, removes eligible
account data and saved drafts, and explains what was removed and which
records must be retained. Keep passwords, reset links and beta codes out of
support requests.

The operator approved the notice, terms and manual support process. The
public routes are `/privacy`, `/terms`, and `/support#account-deletion`.
The production web build passed, and the three public pages returned
HTTP 200. The landing, sign-in and signup pages link to the policies.
The support link uses the confirmed inbox. The deletion link includes
the account deletion subject.

For a deletion request, verify ownership through the account address and
resolve the production account ID before changing data. Identify eligible
data by that ID, revoke the account's sessions and reset links, and remove
eligible saved drafts, creator data and associated media. Check that the
account can no longer sign in and that its deleted content is inaccessible.
Reply with the scope completed and explain any records retained.

The schema expires session records after their configured lifetime and
reset records after their 30-minute expiry. Creator data and operational
audit entries have no general automatic purge in the current beta schema.
The public notice gives no fixed deletion deadline.
