# ReelRahi production launch plan

**Status:** Proposed for owner review, 2026-12-06. This plan prepares `reelrahi.com` for the current application. Tasks are tracked in [TASK.md](../project/TASK.md#reelrahi-production-launch) and detailed in [ENGINEERING_TASKS.md](../project/ENGINEERING_TASKS.md#e21--reelrahi-production-launch).

## Intended outcome

A creator visits `https://reelrahi.com`, creates an account, completes onboarding and uses the current Today, Explore, script and Library experiences. Video and Instagram are enabled only for the release cohort and feature states established by the existing video and Meta checks. Show unavailable functionality and account restrictions clearly.

Recommended first release is a limited beta with real creator accounts and monitored usage. This is a proposed rollout choice. Decide whether the landing page and signup are public, invite-only, or publicly visible with a limited waitlist in LIVE-01. A public website does not itself require enabling every optional integration.

## Current state and concrete gaps

| Area              | Evidence                                                                                                                                                            | Work before launch                                                                                                                                                                           |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Release candidate | Current worktree has uncommitted rebrand and discovery changes. BRAND-03/04 are implemented with reviews pending.                                                   | Establish a versioned candidate with the owner’s existing changes preserved. Review and validate it in staging.                                                                              |
| Containers        | `Dockerfile` provides web, API and worker targets. Compose is designed for local development; the staging overlay requires external service URLs.                   | Choose a host and build/publish versioned images. Test CPU, memory, storage, network and worker toolchain under real video load.                                                             |
| Browser/API URL   | The Docker build argument `NEXT_PUBLIC_API_URL` defaults to `http://localhost:3001/v1`. CORS defaults to local origins and API binds to loopback unless configured. | Build the web image with the selected public HTTPS API URL. Configure external proxy, API bind and exact allowed origins. Verify real-browser requests.                                      |
| Data and queue    | API and worker use MongoDB and Redis. Credit settlement requires a transaction-capable MongoDB deployment.                                                          | Select isolated production MongoDB replica set/service and durable Redis/queue configuration. Test transactions, migrations, backup, queue recovery and network isolation.                   |
| Media             | Local development cutover to private R2 is recorded; live test-bucket exercises passed. Physical-device QA and Library/Instagram checks after cutover remain open.  | Select a private production storage arrangement, verify capacity, CORS, lifecycle, retention, signed playback and backups. Do not repurpose or erase existing local or test data.            |
| Authentication    | Production startup requires a reset-mail webhook. Brand communications notes that sender, template and reset-link origin are not yet verified.                      | Configure and verify a transactional email sender, HTTPS reset links, domain authentication and session/security settings. Test delivery and recovery.                                       |
| AI and sources    | Local configuration exposes Groq/Gemini and fake options, while staging defaults to fake. Research sources and the Hindi RAG pilot have limited reviewed coverage.  | Select licensed provider configurations, rate/cost limits and permitted research sources. Verify live paths and disclose source limitations. Avoid exposing fake responses as live research. |
| Billing           | The API currently wires a mock/manual payment adapter.                                                                                                              | Choose free beta with paid checkout disabled or separately implement a real payment provider. Never expose a mock successful checkout as a real purchase.                                    |
| Video             | Video jobs are disabled by default and production has a creator allowlist. VID-07/12 record outstanding real-speech, device, restore and review evidence.           | Complete the relevant checks for the intended cohort, or keep video disabled with clear copy. Preserve the existing rendering, resource and consent safeguards.                              |
| Instagram         | Managed-account test evidence exists. IGP-06/07 record Meta review and external activation as pending.                                                              | Keep external publication gated until current Meta permissions, review and eligible account status are verified. Retain download/manual sharing.                                             |
| Policies/support  | BRAND-04 records missing verified public privacy, terms and support destinations.                                                                                   | Publish owner-approved accurate documents and deletion/support routes. Verify provider review links.                                                                                         |
| Release evidence  | REL-03 records a no-go for its earlier candidate and pending approvals. No current candidate-specific production readiness is established here.                     | Refresh checks against the actual candidate. Explicitly record beta scope, unresolved blockers, owners, risks and go/no-go.                                                                  |

## Proposed deployment topology

```mermaid
flowchart LR
  U[Creator browser] -->|HTTPS| EDGE[DNS, TLS and reverse proxy]
  EDGE --> WEB[Next.js web container]
  WEB -->|public HTTPS API| EDGE
  EDGE --> API[NestJS API]
  API --> DB[(Private MongoDB replica set)]
  API --> REDIS[(Private Redis)]
  REDIS --> WORKER[Worker with FFmpeg and Whisper]
  API --> MEDIA[(Private media storage)]
  WORKER --> MEDIA
  API --> AI[Configured AI, research and email]
  WORKER --> AI
```

Proposed origin split is `https://reelrahi.com` for web and `https://api.reelrahi.com/v1` for API. Verify registrar control, host support, TLS, cookie/CORS and OAuth needs in LIVE-01 before choosing it. A same-origin proxy is also viable. Web build-time URL, worker-to-API URL, callback and media delivery endpoints must agree. Restrict admin, database and queue access. Set secure reverse-proxy headers and request limits.

Host, storage, mail, AI and backup selection remain decisions, not completed purchases. Compare an affordable single-host Docker deployment with managed containers and data services. A single host can simplify shared local media but needs off-host backup and restore; managed containers need a tested shared private media store and may have ephemeral disks. Estimate recurring compute, data, email, storage, egress and AI cost under a specified beta workload, including quotas and paid overages. Confirm provider terms and budget before activation.

## Sequential implementation

| Task    | Outcome                                                   | Depends on                       |
| ------- | --------------------------------------------------------- | -------------------------------- |
| LIVE-01 | Readiness audit, launch cohort and hosting/cost decision  | Existing candidate, owner inputs |
| LIVE-02 | Production configuration, secrets and container hardening | LIVE-01                          |
| LIVE-03 | Isolated production data, migrations, backup and restore  | LIVE-02                          |
| LIVE-04 | Private media and worker readiness                        | LIVE-03                          |
| LIVE-05 | Mail, privacy/support and real-provider controls          | LIVE-03                          |
| LIVE-06 | Staging deployment, DNS/TLS and browser validation        | LIVE-02–05                       |
| LIVE-07 | Production launch and monitored verification              | LIVE-06 and release decision     |

The engineering task list contains acceptance criteria, test requirements and handoff conditions. Work one task at a time, with independent review and QA. LIVE-07 is the explicit production activation task. Approval of this plan does not itself change DNS, purchase infrastructure, migrate data or activate external posting.

## Release review

Before activation, record candidate commit/image digests, target cohort, feature flags, provider limits, cost ceiling, support owner and failure thresholds. Run full regression and clean builds, security review, health/alert checks, browser QA at mobile/desktop sizes, backup restore, queue restart, quota and AI failure tests. Validate signup → onboarding → idea → script → save; add video/export and Instagram only when their respective access and quality requirements are satisfied. Verify password reset by receiving a real message at a controlled test inbox.

Use reversible DNS and deployment settings with a documented previous record and rollback. Confirm TLS and the canonical domain after propagation. A production smoke test should avoid publishing an Instagram post unless the owner has approved the exact destination and content. Confirm existing accounts and artifacts against a representative, authorized test path. Track metrics and errors during the beta and provide a support contact and incident owner.
