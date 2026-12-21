# LIVE-03 persistence and recovery

Status: **complete for the initial three-user test beta** at
`https://reelrahi.com` on the existing free Oracle VM.
The owner chose a fresh production database. Existing CreatorPulse accounts and
content will not be migrated or changed as part of launch. Paid Hetzner hosting
is out of scope for this phase.

## Beta deployment on 12 December 2026

- Oracle returned to Running with the same public IPv4 address. SSH and
  authenticated local Redis responded. The VM has about 500 MB of usable RAM
  and uses swap with the beta services running. Linux dependencies and the
  initial release were built off-host. Systemd starts `reelrahi-web`,
  `reelrahi-api`, `reelrahi-worker`, `reelrahi-redis` and `reelrahi-proxy`
  on boot. The release is under `/opt/reelrahi-beta/current`, the Caddy
  configuration is `/etc/reelrahi/Caddyfile`, and the root-readable runtime
  environment is `/etc/reelrahi/beta.env`.
- Hostinger's apex A record points to Oracle. The existing www alias
  redirects to the apex. Caddy serves the web app and the API's `/v1/` routes
  over HTTPS at the apex, so signup does not depend on the separate API
  hostname propagating. Only the proxy binds to public web ports. Web, API
  and Redis listen on loopback. Oracle and the host firewall permit HTTP and
  HTTPS. The original parking A record was `2.57.91.91`.
- The deployed API connected with the scoped app user to the isolated Atlas
  database and listed 37 collections. The worker connected to Redis and
  completed a queued research job. Groq returned its model list with the
  deployed credential and included the configured writing model.
- The public signup page loads the invite field and its public JavaScript
  uses the same-domain API. The API returned HTTP 403 for an uninvited
  address with the correct code and for an invited address with the wrong
  code. The owner holds the private invite configuration. No tester account
  was created as part of the deployment check.
- The beta supports the core workflow through script generation. Testers
  still need to complete their first signup and script. Video rendering, AI
  narration, Instagram and password reset are disabled for the initial
  beta. The video worker's memory use and a broader production release remain
  separate gates.

When signup timed out later on 12 December, the public HTTPS health endpoint
also timed out when pointed directly at the Oracle address, and SSH failed
before the protocol banner. Oracle initially reported the instance Running
and accepted a graceful reboot. An isolated MongoDB with ReelRahi's database
validators accepted a valid beta invite, created the synthetic account and
allowed sign-in. The host outage needs separate verification after boot. The
captured serial output did not establish an out-of-memory event. Oracle's
capacity report showed no A1 capacity in Hyderabad for the configurations
checked.

On 13 December, the latest graceful reboot completed and Oracle returned to
`RUNNING`. SSH, authenticated Redis, and all five ReelRahi systemd services
responded. The public homepage, signup page and `/v1/health` returned HTTP 200
after the API finished initializing. The host did not retain the previous boot's
kernel journal, so the cause of the freeze remains unconfirmed.

## Staging and local evidence

- Created the separate free Atlas project `reelrahi-staging`, with an M0
  replica set `reelrahi-stage` in AWS Mumbai. Staging application and migration
  users are scoped to `reelrahi_staging`. Credentials are stored separately in
  an ignored, owner-readable local environment file.
- Applied all 18 migrations and the reference seed twice against staging. An
  application-level check verified transaction rollback, idempotent credit
  grants, owner isolation and rejection of access to another database.
- Staging network access is restricted to specific client IPs; a temporary
  test IP expires automatically. The existing CreatorPulse project was not
  modified. Its broad network access entry and disabled backups remain risks.
- On a disposable local replica set, migrations and seeds were rerun and
  transaction, unique-index and credit consistency checks passed. An encrypted
  logical backup was restored to a separate disposable database; all 37
  collection counts, validators and indexes matched in that drill.
- A pending synthetic BullMQ job survived a disposable Redis restart with AOF
  and was processed once by a new worker. This does not test in-flight jobs or
  the deployed application worker.
- The separate `reelrahi-production` Atlas project now has an active free M0
  cluster in Mumbai. Scoped application and migration users were created, and
  all 18 migrations applied. Transaction rollback passed as the application
  user. A temporary six-hour allowlist entry permits only the setup machine;
  the production host needs its own narrow entry. No public wildcard was added.
- Migration 011 inserted five water-cycle research source records; the five
  exact new records were removed to honor the empty-start decision. The English
  language reference inserted by migration 010 remains. The current development
  seed contains demo content and was not run in production. **Rerunning
  migration 011 inserts its source records again**; review and separate schema
  changes from research seeding before any future production rerun.
- The separate private Standard bucket `reelrahi-production-db-backups` has
  a bucket-scoped object read/write credential. An encrypted backup of the
  offline production database was uploaded, downloaded and checksum-verified,
  then restored to a disposable MongoDB instance. All 37 collection names,
  counts, validators and indexes matched. The backup key is currently held in
  a separate restricted local file, not yet in independent recovery custody.
- Live Compose now runs Redis as a non-root user with password authentication,
  a private network and AOF. A disposable instance rejected unauthenticated
  access and retained a synthetic value after restart. This is local evidence,
  not verification of deployed host recovery or in-flight jobs.
- The production-only reference seed was tested and applied: 19 idempotent
  upserts across languages, niches, platforms and plans, with no demo research
  or creator records. A later encrypted backup including these reference records
  was uploaded to the private R2 bucket and its download checksum verified. The
  earlier pre-seed backup was restored and compared. The latest authenticated
  backup also restored into a disposable database: 37 collections, 19 expected
  reference records, zero users and zero research sources. A full validator
  and index comparison was performed for the earlier backup.
- On 11 December Oracle Instances loaded and showed no instances in the root
  compartment. A VM.Standard.A1.Flex draft (1 OCPU, 6 GB) is Always Free
  eligible in the Hyderabad home region. It has not been created: the cost
  estimator shows $2.76/month before tier discounts, remaining tenancy storage
  allowance has not been verified, and the draft has no public IPv4 address.
  Confirm those details and secure network access before creating the host.
- The owner subsequently approved the displayed $2.76/month estimate. Oracle
  rejected creation of the 1 OCPU/6 GB A1 draft with an out-of-capacity error
  in Hyderabad AD-1. The draft let Oracle choose the fault domain. No VM was
  confirmed as created; verify inventory before retrying. The draft also lacked
  a public IP, which must be resolved before deployment.
- A subsequent retry still returned out-of-capacity; the Hyderabad creation
  form offered only AD 1. Oracle's free-tier documentation says Always Free
  compute is restricted to the home region, and free/trial tenancies are
  limited to one subscribed region. Do not assume a different region will
  remain free or available to this account.
- As an interim persistence host, Oracle provisioned the Always Free-eligible
  `VM.Standard.E2.1.Micro` instance `instance-20261211-0003` in Hyderabad.
  It is running and an ephemeral public IPv4 was attached for SSH. The VM
  reports about 500 MB usable memory despite the advertised 1 GB shape; it is
  not validated to run the application or video workers. The SSH private key
  is held in a restricted ignored local file. Restrict SSH ingress, configure
  Redis and backups, and verify recovery before treating this host as ready.
  An attempted Redis package installation consumed substantial memory and SSH
  stopped responding; a normal (not forced) reboot was requested. Redis
  installation, package-manager integrity and post-reboot health are unverified.
  Do not put production queue traffic on this host until these checks pass.
- Following reboot, SSH recovered. A 1 GB swap file was configured to reduce
  memory pressure. A first retry of the package install was stopped due to swap
  pressure; a retry limited to the Oracle Linux application repository also
  stalled while processing metadata and was stopped. Package-manager health and
  host capacity remain unverified.
- Redis 7.4.12 was subsequently installed using the x86-64 binaries and musl
  runtime extracted from the pinned official Redis image
  `redis:7-alpine@sha256:7f7d30b7fdd09467bac58198a1f166dd69789d348d4fe859cccb20e0cf287fbe`;
  the transfer checksum was verified. SELinux labels were restored without
  disabling SELinux. `reelrahi-redis` runs as a dedicated non-root systemd user,
  binds only to loopback, requires a private password, uses AOF and a 64 MB
  no-eviction limit, and starts at boot. A synthetic BullMQ job survived an
  actual Redis restart and was processed once, then its test queue was removed.
  This host-only Redis cannot be reached by an application on another host;
  the final private connection topology and deployed application recovery test
  remain open. The pinned image and copied runtime need a security-update
  process; they will not be updated by the OS package manager.
- SSH password and keyboard-interactive authentication are disabled. SSH ingress
  is still open under the default firewall service and needs a reviewed access
  policy. The locally saved host key, SSH key, Redis credential, backup key and
  R2 credentials are ignored files, not independent disaster-recovery custody.
- Atlas now allowlists only the persistence VM's current ephemeral public IP
  (`129.225.68.47/32`); TLS certificate verification from that VM to an Atlas
  shard passed. If the ephemeral IP changes, update the allowlist. Application
  hosts need their own restricted access; do not add a wildcard.
- On the current 2–3 user test-beta pass, TCP port 22 is reachable but the
  server does not return an SSH protocol banner before timeout. Current VM
  capacity and Redis health therefore need rechecking before any test
  deployment. No host changes were made.
- On 12 December, the Oracle instance controls loaded. The console and a
  read-only OCI CLI query both returned `STOPPING` for the existing micro VM.
  Wait for `STOPPED` before starting it, then verify SSH and Redis. The public
  HTTPS homepage still serves Hostinger's parked page.

## Backup utility and limits

`scripts/live03-backup.mjs` creates an AES-256-GCM encrypted MongoDB logical
archive outside the repository, authenticates its source database name, and
provides a restore drill restricted to an explicitly labelled, empty disposable
local container. It uses a temporary private MongoDB tools configuration file;
credentials must never be logged. The operator must pause writes and attest with
`LIVE03_WRITES_PAUSED=true`. The attestation does not itself stop writes;
without a verified write pause the archive is not a consistent snapshot. The
restore drill deliberately does not provide a production restore command.

`scripts/live03-publish-backup.mjs` authenticates an existing encrypted backup
before uploading to the dedicated production R2 bucket, refuses to overwrite
an existing object, downloads it to verify its SHA-256 checksum, and enforces a
configurable per-file size limit (64 MiB by default). Backup output directories
are checked against the repository root derived from the script location, even
when an operator runs the command from a different working directory. A private
R2 upload, checksum check, and duplicate-object rejection were tested; the test
object was removed. It does not schedule backups, pause writes, enforce total
storage cost, or provide immutable retention. The write pause still must be
coordinated with the deployed application and every writer.

One encrypted production snapshot already exists off-site and was restored in
an isolated drill. At the owner's direction, further backup setup, scheduling,
retention work and recovery-key custody are deferred until the product has
meaningful traffic. Treat the 2–3 user phase as a test beta with possible data
loss; this deferral does not provide production recovery guarantees. The legacy
REL-02 restore remains unsafe for production.

## Gates for expanding beyond the test beta

1. Verify that the existing Oracle Always Free micro VM and its current network
   access are suitable for this small test cohort. Keep Redis authenticated and
   persistent, and restrict access to the minimum needed. Do not provision paid
   Hetzner infrastructure for this phase. If the Oracle VM cannot support the
   chosen test features, reduce the test deployment or reassess free options.
2. Verify production indexes and permissions. Use the reviewed production-only
   reference seed, not the development seed; do not blindly rerun migration 011.
   No existing creator-data migration is planned.
3. Backup automation and recovery objectives are deferred until meaningful
   traffic, by owner decision. Keep the existing encrypted snapshot intact and
   disclose that test-beta data can be lost.
4. Test deployed application and worker recovery during Redis and database
   restarts, including in-flight jobs and credit reconciliation. Record secret
   locations without recording secret values.
