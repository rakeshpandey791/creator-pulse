# LIVE-03 persistence and recovery

Status: **in progress; not ready for production**. The owner chose a fresh
production database. Existing CreatorPulse accounts and content will not be
migrated or changed as part of launch.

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

## Backup utility and limits

`scripts/live03-backup.mjs` creates an AES-256-GCM encrypted MongoDB logical
archive outside the repository, authenticates its source database name, and
provides a restore drill restricted to an explicitly labelled, empty disposable
local container. It uses a temporary private MongoDB tools configuration file;
credentials must never be logged. The operator must pause writes and attest with
`LIVE03_WRITES_PAUSED=true`. The attestation does not itself stop writes;
without a verified write pause the archive is not a consistent snapshot. The
restore drill deliberately does not provide a production restore command.

This is not yet a scheduled, off-site or tested production backup service. No
recovery guarantee exists until production backup storage, independent key
custody, retention, monitoring and an isolated restore of an actual production
backup have been configured and tested. The legacy REL-02 restore is unsafe for
production.

## Launch gates

1. Provision the Oracle Always Free host and deploy Redis with restricted
   network access, authentication and persistence. Add only the final host IP
   to Atlas. Confirm capacity, host availability and the deployed configuration.
2. Review a production-only reference seed and verify indexes and permissions.
   Do not use the development seed or blindly rerun migration 011. No existing
   creator-data migration is planned.
3. The first offline backup and restore passed, but configure a scheduled,
   monitored backup process, independent key custody, bounded retention and a
   safe production restore procedure. Measure a repeatable recovery time.
   Proposed objectives pending owner acceptance are at most 24 hours of data
   loss and recovery within four hours; neither is proven. The launch operator
   is the proposed restore owner, pending confirmation.
4. Test deployed application and worker recovery during Redis and database
   restarts, including in-flight jobs and credit reconciliation. Record secret
   locations without recording secret values.
