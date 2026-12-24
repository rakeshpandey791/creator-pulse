# ReelRahi — End-to-End Technical Guide

**Audience:** Principal engineers, architects, technical leads and engineers onboarding to ReelRahi  
**Snapshot:** Repository records and selected live production checks reviewed on 16 December 2026 (IST).  
**Status:** The live observations and their limits are recorded in section 26. Other deployment details remain historical unless explicitly confirmed there.

ReelRahi was previously called CreatorPulse. Internal workspace and storage identifiers still use `creator-pulse` or `creatorpulse` for compatibility. Public branding is ReelRahi. Do not rename internal identifiers without a migration and rollback plan.

## 1. Product and system overview

ReelRahi helps Indian video creators go from a topic or a recommended idea to an editable script. Additional implemented workflows support creator narration, caption editing, short-video rendering and Instagram Reel publishing, subject to their deployment flags and rollout conditions.

The architecture is a **modular monolith**. One NestJS API owns the business modules. A separately running worker handles queued tasks, while the Next.js application supplies the browser experience. MongoDB is the durable system of record. Redis backs asynchronous queues and operational coordination. AI, source ingestion, email, media storage, narration and Instagram are accessed through integrations or adapters.

The documented 2–3-person beta runs web, API and a script/research worker on a small Oracle Cloud VM. The codebase also contains video and Instagram pipelines, but their presence in source is not proof that they are enabled for a particular beta user. Configuration and feature gates determine the active deployment.

```mermaid
flowchart LR
  Creator[Creator browser] -->|HTTPS| Caddy[Caddy reverse proxy]
  Caddy -->|pages| Web[Next.js / React]
  Caddy -->|/v1| API[NestJS API]
  Web -->|same-origin REST| Caddy
  API --> Mongo[(MongoDB Atlas)]
  API --> Redis[(Redis / BullMQ)]
  Redis --> Worker[Node.js worker]
  Worker -->|internal authenticated execution| API
  API --> LLM[Groq / Gemini adapter]
  Worker --> RSS[Permitted RSS sources]
  Worker -. optional video .-> Video[FFmpeg, SVG, Whisper]
  API -. optional media .-> R2[(Cloudflare R2)]
  Worker -. optional media .-> R2
  API -. email .-> Resend[Resend]
  API -. optional publishing .-> Meta[Instagram / Meta API]
```

The dotted lines represent implemented or configurable integrations whose activation and access depend on the environment. The proxy, API and worker communicate over private or loopback paths in the documented beta.

## 2. Platform and technology inventory

| Technology or platform                | Role                                                                                               | Why it is used                                                                                                                                             | Important trade-off                                                                                                                                       |
| ------------------------------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **TypeScript**                        | Shared language for web, API, worker and packages                                                  | Typed contracts reduce integration mistakes and let modules share domain models.                                                                           | Types do not validate untrusted network input. Runtime validation remains essential.                                                                      |
| **React 19 / Next.js 15**             | Web UI, routes, layouts, builds and rendering                                                      | Supports authenticated creator workflows and public landing/auth pages in one application.                                                                 | Browser API URLs and public flags can be embedded at build time. A configuration change can require a rebuild.                                            |
| **Node.js / NestJS**                  | API and worker runtime                                                                             | A modular service model fits an MVP while keeping business boundaries explicit. Shared language reduces duplication.                                       | API and worker still need clear ownership and concurrency limits to prevent a modular monolith becoming tightly coupled.                                  |
| **MongoDB / Atlas**                   | Persistent users, profiles, content, evidence, operations, credits, video and integration metadata | Document storage accommodates bounded creator preferences, evolving AI metadata and naturally nested data. Atlas provides an isolated managed replica set. | No database-enforced foreign keys. Application services enforce references and ownership. Credit transactions require a transaction-capable deployment.   |
| **Redis**                             | BullMQ queues, scheduling and operational state                                                    | Low-latency coordination for work that cannot finish inside a web request.                                                                                 | Redis persistence and restart behavior matter. It is not the financial ledger or source of truth for creator data.                                        |
| **BullMQ**                            | Queue delivery, worker concurrency and retries                                                     | Moves research, generation, video and integration work out of request handling.                                                                            | Delivery is at least once. Business operations need idempotency and explicit recovery.                                                                    |
| **Groq**                              | Configurable text-generation provider                                                              | Supplies hosted models for idea and script generation under bounded quota.                                                                                 | Availability, rate limits, model behavior, data terms and cost vary by account and configuration.                                                         |
| **Google Gemini**                     | Replaceable text-generation provider/fallback                                                      | Offers an alternative model through the same application routing boundary.                                                                                 | Its key and quota must be configured. Documented beta records say Gemini fallback was absent in the live environment at that point.                       |
| **RSS / permitted sources**           | Research and trend input                                                                           | Source adapters provide provenance, timestamps and a lower-cost initial data path.                                                                         | Coverage is narrow and dependent on source terms, freshness and configuration. A source observation is not a universal trend.                             |
| **Cloudflare R2 / S3-compatible API** | Private object storage for media and backup artifacts in supported configurations                  | Decouples durable media from a single application host and supports signed reads.                                                                          | R2 code and local test-bucket evidence do not by themselves establish production media activation. Retention, egress, access and restore must be managed. |
| **FFmpeg / OpenH264**                 | Video and audio processing and MP4 export                                                          | Mature offline toolchain for deterministic rendering and encoding.                                                                                         | CPU, memory, codec, licensing and hosting capacity require measurement.                                                                                   |
| **Sharp / SVG**                       | Rendered visuals, diagrams and image processing                                                    | Shared visual composition can be used by preview and export without a hosted image-generation call.                                                        | Static asset coverage and text fitting require careful validation across scripts and sizes.                                                               |
| **Whisper.cpp**                       | Optional local narration transcription                                                             | Supports a self-hosted caption path with editable correction.                                                                                              | Accuracy varies by language and audio quality. It is resource-intensive on a small VM.                                                                    |
| **ElevenLabs**                        | Optional AI narration adapter                                                                      | Supports generated narration and timing where enabled and licensed.                                                                                        | Account terms, usage caps, consent and native-speaker quality review determine eligibility.                                                               |
| **Meta Instagram API**                | Connect a professional account and publish a confirmed Reel                                        | Provides the official integration path for a selected Instagram destination.                                                                               | Meta access level, account type, media specs and app review determine availability. Publish outcomes can be ambiguous after a timeout.                    |
| **Resend**                            | Transactional password-recovery email                                                              | A dedicated sender delivers one-time reset links from a verified domain.                                                                                   | Delivery and domain authentication require monitoring. Email failure must not reveal account existence.                                                   |
| **Oracle Cloud VM**                   | Documented initial beta compute host                                                               | A low-cost test environment for the small invited cohort.                                                                                                  | The documented micro VM has about 500 MB usable memory and limited capacity for video. It is a single failure domain.                                     |
| **Hostinger / DNS, Caddy**            | Domain registration/DNS and HTTPS reverse proxy                                                    | Routes the branded domain to the host and terminates TLS.                                                                                                  | DNS, certificate renewal, callback URLs and proxy routing are operational dependencies.                                                                   |
| **Docker / Compose**                  | Reproducible build and alternate deployment configuration                                          | Defines web, API and worker images and isolated local services.                                                                                            | The documented live beta uses systemd. A local container build does not prove live deployment.                                                            |
| **Vitest, Playwright, axe**           | Unit/integration and browser/accessibility testing                                                 | Validate business rules, API boundaries and creator journeys at desktop/mobile viewports.                                                                  | Mocked browsers and synthetic fixtures are not evidence of real provider availability or native-language quality.                                         |
| **GitHub Actions**                    | CI checks and build orchestration                                                                  | Provides repeatable checks before release.                                                                                                                 | A passing workflow must be tied to the exact candidate and appropriate environment.                                                                       |

Package versions above are ranges in workspace manifests, not proof of the exact version deployed. The lockfile and the release artifact define exact resolved versions. The R2 adapter uses the AWS S3-compatible SDK; that does not imply the media is stored in Amazon S3.

## 3. Repository and runtime boundaries

| Path                                                 | Responsibility                                                                                                                                           |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web`                                           | Next.js routes, creator UI, client-side session handling and API client.                                                                                 |
| `apps/api`                                           | NestJS controllers, application services, business rules, repositories and provider adapters.                                                            |
| `apps/worker`                                        | BullMQ consumers, scheduled research ingestion, generation dispatch and optional video runtime.                                                          |
| `packages/contracts`                                 | Shared domain/transport types, language metadata, video and integration contracts.                                                                       |
| `packages/ai`                                        | AI routing, provider abstractions and shared prompt guidance.                                                                                            |
| `packages/video`                                     | Video models, scenes, render pipeline, storage adapters, queue/ledger utilities.                                                                         |
| `database/migrations` and `docs/database/SCHEMA.sql` | Versioned MongoDB migrations, validators and indexes. The historical filename `SCHEMA.sql` contains MongoDB shell-style definitions, not PostgreSQL SQL. |
| `scripts` and `tests`                                | Migrations, operational verification, fixtures, automated suites and diagnostics.                                                                        |
| `docs/project/TASK.md`                               | Workstream status and references. Individual operational evidence documents record narrower results.                                                     |

NestJS controllers expose HTTP transport and delegate to services. Services coordinate domain rules, storage and providers. Repositories and adapter ports keep provider-specific operations outside the business contract. The API and worker are separate operating-system processes, not separate microservices with independent databases.

## 4. Documented beta deployment

The 12–14 December deployment records describe:

1. Hostinger DNS routes `reelrahi.com` to an Oracle Cloud VM. Caddy terminates HTTPS and sends page requests to Next.js and `/v1/` to the API.
2. Systemd runs the web application, API, script/research worker, Redis and proxy. Redis, web and API listen on loopback behind the proxy.
3. MongoDB Atlas has a separate `reelrahi-production` project and a scoped application database user. A distinct staging project and migration user exist.
4. The beta is invitation-based. The API checks both an allowed email and a server-side access code. The invitation secret must never be shipped in the browser bundle.
5. Resend password recovery and owner-approved policy pages are documented as live on 14 December. Groq was tested with the configured beta model. Deployment configuration, account quotas and availability can change.
6. The initial beta record limits the creator journey through script generation. Video, AI narration and Instagram must be confirmed against current flags and release records before describing them as enabled.

The VM experienced a host-level timeout and reboot during beta setup. The cause was not established in the recorded evidence. An off-host encrypted database backup was restored in an isolated drill, while automated backup scheduling and independent recovery-key custody were deferred for the free test beta. Those facts do not establish production-grade disaster recovery.

See [LIVE-03 persistence and recovery](LIVE-03_PERSISTENCE_RECOVERY.md), [LIVE-05 email and policies](LIVE-05_MAIL_PROVIDER_AND_POLICIES.md), and [the task tracker](../project/TASK.md). Do not put secret values, connection strings, private keys or invite codes into this guide.

## 5. Browser and frontend architecture

The Next.js application contains public entry routes and authenticated creator routes under `/app`. The client API wrapper sends REST requests to the configured API base, attaches the bearer token and maps failures to UI messages.

Important creator surfaces:

- **Today** presents profile-matched recommendations and clearly labelled starter ideas when evidence is unavailable.
- **Explore** lets a creator search or bring a topic.
- **Idea detail** shows context, available evidence and score explanations.
- **Script workspace** collects the creator brief and requests an editable hook, spoken script and CTA.
- **Library and settings** expose saved work, status, preferences and account-related actions.
- **Video workspace and Instagram sharing** are implemented feature paths with separate availability and readiness constraints.

The browser stores access/refresh tokens under legacy `creatorpulse.*` local-storage keys. This preserves existing sessions but makes XSS prevention and token handling particularly important. Do not treat a client-side balance, score or entitlement as authoritative. The server enforces these rules. Check the exact current implementation before claiming stronger session guarantees.

State-changing workflows preserve drafts where implemented, display asynchronous status, and expose actionable retry or recovery. The frontend should not expose internal prompts, provider credentials, storage keys or other users’ data.

## 6. API design and business modules

The API uses the `/v1` prefix, JSON and bearer authentication. The source of truth for actual routes is the NestJS controller code.

| Module                  | Main responsibility                                                   | Representative routes                                                                                       |
| ----------------------- | --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Identity                | Signup, login, rotating sessions, recovery and current user           | `/auth/signup`, `/auth/login`, `/auth/refresh`, `/auth/password/forgot`, `/auth/password/reset`, `/auth/me` |
| Creator                 | Creator context and preference updates                                | `/creator/profile`                                                                                          |
| Discovery / Ideas       | Feed, search, idea detail, status, saving and library                 | `/feed/daily`, `/ideas/search`, `/ideas/:ideaId`, `/library`                                                |
| Research / Scoring      | Source metadata, signals, evidence and score snapshots                | Local Pulse exposes a separate research endpoint.                                                           |
| Generation              | Start, inspect and cancel async generation                            | `POST /ideas/:ideaId/generations`, `GET /operations/:operationId`                                           |
| Credits / Subscriptions | Usage, entitlements, reservation and settlement                       | `/credits`, `/plans`, `/subscriptions/*`                                                                    |
| Video                   | Approved scripts, projects, narration, previews, export and downloads | `/video/projects/*` and related export/job routes                                                           |
| Instagram               | Connection, authorization, media handoff, publishing and status       | `/integrations/instagram/*`, `/instagram-publishes/:jobId`                                                  |
| Safety / Feedback       | Content safety decisions and optional creator reports                 | Controllers in `apps/api/src/safety` and `apps/api/src/feedback`.                                           |

The implementation uses route conventions that differ in places from the earlier engineering design. For example, current identity routes are under `/auth`, and idea status has a POST endpoint in the controller. Consult controllers and DTOs before integrating; do not generate a client from historical route tables alone.

## 7. Account creation and authentication

```mermaid
sequenceDiagram
  actor C as Creator
  participant W as Web
  participant A as Identity API
  participant M as MongoDB
  C->>W: Sign up with email, password and beta code
  W->>A: POST /v1/auth/signup
  A->>A: Validate invitation and credentials
  A->>M: Create user and session
  A-->>W: Access and refresh tokens
  W->>A: Authenticated profile setup
  A->>M: Save preferences and profile version
```

The implementation hashes passwords with **scrypt** and uses HMAC-SHA256-signed tokens. Refresh-token session records contain a hash and support rotation and revocation. The beta gate normalizes an email and checks it against the configured list as well as the supplied access code. The gate is optional in configuration, so the deployed setting must be verified rather than inferred from the UI.

Password recovery creates a one-use, expiring token and dispatches it through a mailer interface. The Resend implementation forms a link on the configured web origin; new links carry the token in a URL fragment, which is not sent with the initial HTTP request. The reset page removes it from the displayed address after reading it. A successful reset invalidates existing sessions. Public responses are designed to avoid account enumeration.

Security-sensitive material belongs in the runtime environment or a secret manager with restricted access. Encryption of third-party Instagram tokens uses a distinct configured key. Authentication and reset endpoints require abuse controls; review whether those controls remain effective across multiple API replicas before scaling horizontally.

## 8. Creator profile and personalization

A profile includes bounded lists of niche, platform and language IDs and an audience description. Optional style, goal, experience and coarse location provide additional context. Profile edits increment a version used by recommendation materialization. The recommendation layer must scope results by creator and current profile version.

Today obtains a profile, queries candidates that match its niche/language/platform, retrieves available scores, ranks and deduplicates them, and materializes a per-creator daily feed. The fallback can provide a localized evergreen starter when evidence is sparse. Starter ideas are labelled, contain no invented research and are saved with stable IDs so they can flow through the existing detail and script interfaces.

Explore supports creator-entered topics. Its current behavior and ongoing QLT work should be assessed against the working-tree implementation, since search generation, onboarding context and deduplication have changed over time. The selected idea's stable identity is important for subsequent script generation and Library access.

The scoring domain uses relevance, trend momentum, freshness and competition with an explanation and coverage note. Scores are directional estimates. A ranking score is not a prediction or a statement that every platform has been monitored.

## 9. Research ingestion and evidence

```mermaid
flowchart LR
  S[Permitted RSS or manual seed] --> A[Source adapter]
  A --> N[Normalize URL, date, title and excerpt]
  N --> D[Deduplicate and persist source]
  D --> T[Topic and trend signal]
  T --> I[Content idea and evidence]
  I --> R[Versioned scoring and recommendations]
  R --> U[Idea detail with limitations]
```

The worker can schedule research ingestion through BullMQ. The configured RSS adapter enforces an explicit permitted-use configuration and returns normalized records. The data model separates reusable topics, source documents, observed signals, creator-facing ideas, evidence and score snapshots. This makes provenance inspectable and lets a source be corrected or marked stale without rewriting every idea as an opaque prompt.

The code treats source text as untrusted data. Source coverage can be empty, delayed, stale or limited to a geographic scope. Local Pulse derives a response from creator-authorized coarse location and source records, applying broader-scope fallback where available. It should expose actual scope and limitations; a local-looking label alone does not prove a particular idea or script used a source.

The current worker can be configured with an RSS URL. An empty adapter configuration does not provide live data. Source terms, data acquisition, observed freshness and the particular language/niche coverage must be verified for each deployment.

## 10. Retrieval-augmented generation

RAG means retrieving relevant material and supplying it to a model or deterministic generation step as context. ReelRahi has two related paths:

1. **General generation** loads the selected idea and up to five attached evidence entries. It selects a grounded angle when evidence is available, then sends bounded context to the configured text provider. Without evidence, the prompt explicitly avoids inventing a trend.
2. **Checked-source pilot** is a narrow, allowlisted path for supported Hindi education/water-cycle cases. It retrieves reviewed evidence and fact cards. The provider selects and orders candidate material, while server-side checks require matching source IDs, excerpts, dates and exact reviewed Hindi lines before claims become copyable script text.

```mermaid
sequenceDiagram
  participant C as Creator
  participant A as API
  participant R as Research
  participant M as Model adapter
  participant DB as MongoDB
  C->>A: Generate script for idea
  A->>DB: Load idea and selected evidence
  A->>R: Resolve eligible reviewed facts (pilot)
  A->>M: Bounded idea, brief and evidence
  M-->>A: Structured candidate script or claims
  A->>A: Validate structure, language, safety and applicable claims
  A->>DB: Save assets and claim/source metadata
  A-->>C: Script, sources and separate review notes
```

Checked-source metadata is bound to an asset ID and script hash. The editor shows source review and marks changed passages for recheck. Unsupported candidates are separated from copyable text and the video handoff. If the pilot cannot find eligible facts, its operation can fail recoverably rather than present a fabricated verified claim. The presence of a source ID or a citation alone is not semantic proof; reviewed facts and applicability checks are what give the pilot its stricter behavior.

The database design retains a `VectorStore` boundary and mentions embeddings, but the existence of that boundary does not establish that a vector database or semantic index is active in the beta. MongoDB search and curated pilot retrieval should be described according to the actual path used. pgvector is a future option, not a required active database. Wider RAG creator studies and regional expansion have separate pending decisions.

## 11. AI providers and generation

Provider integration is separated from application orchestration. The routing layer supports the configured Groq and Gemini adapters plus deterministic fakes for testing. Prompt versions, output schemas, language and platform selection, timeouts, quota errors and telemetry belong to this boundary.

The generation pipeline follows this sequence:

1. Authenticate the creator, resolve the idea, validate language/platform/duration and check entitlement.
2. Require an idempotency key and reserve the configured credit cost before queueing.
3. Persist an operation and enqueue a generation job. The worker receives the job and invokes the API's secret-protected internal execution endpoint.
4. The API atomically claims the operation, retrieves context/evidence, selects an angle and requests structured output.
5. Validate output, run language/safety checks, persist creator-scoped assets, then settle credits. Failure paths release or reconcile the reservation according to the operation result.
6. The browser polls the operation and presents progress, assets or a safe failure. Queue recovery uses the same operation claim to prevent worker and recovery paths from both settling.

```mermaid
sequenceDiagram
  actor C as Creator
  participant A as API
  participant DB as MongoDB
  participant Q as Redis / BullMQ
  participant W as Worker
  participant P as LLM provider
  C->>A: Generate with Idempotency-Key
  A->>DB: Validate, reserve credits, persist operation
  A->>Q: Enqueue operation ID
  A-->>C: 202 and operation ID
  Q->>W: Deliver job
  W->>A: Authenticated internal execution
  A->>DB: Claim operation and load context
  A->>P: Bounded structured request
  P-->>A: Structured result or classified error
  A->>DB: Save assets and settle, or release reservation
  C->>A: Poll operation
  A-->>C: Progress, result or recoverable error
```

Do not assume a metadata duration equals actual spoken duration. The code also supplies short-form pacing guidance, but QLT work tracks human read-aloud quality and duration evaluation. When reviewing cost, include retries, fallback attempts, prompt tokens, research calls and provider-wide quotas, not just the credit price shown to a creator.

## 12. MongoDB data model and consistency

### Core data

| Group                  | Key collections                                                                                                            | Ownership and purpose                                                                            |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Identity               | `users`, `auth_sessions` and password-reset records                                                                        | One user and their sessions/recovery state.                                                      |
| Creator context        | `creator_profiles`, `niches`, `languages`, `platforms`                                                                     | Profile is user-scoped. Taxonomies are shared reference data.                                    |
| Research               | `content_topics`, `source_documents`, `trend_signals`, `idea_evidence`                                                     | Shared normalized research with provenance and timestamps.                                       |
| Discovery              | `content_ideas`, `idea_scores`, `idea_recommendations`                                                                     | Ideas/scores may be shared. Recommendations are creator-scoped and versioned.                    |
| Creator output         | `idea_assets`, `saved_ideas`, `idea_status_events`, `creator_feedback`                                                     | Assets, saved states and feedback are creator-owned.                                             |
| Operations and billing | `ai_operations`, `subscription_plans`, `creator_subscriptions`, `credit_ledger`, `credit_balances`, `payment_transactions` | Ledger is the audit trail. Balance is a maintained spendable projection.                         |
| Integrations / video   | Instagram connections, handoff grants and publish jobs; video project, media and export/job collections                    | Owner-scoped state, references and lifecycle records. Large media bytes stay in private storage. |
| Security               | `audit_logs` and related records                                                                                           | Sensitive actions, without passwords or raw tokens.                                              |

Use the current validators, migrations and [database design](../database/DATABASE_DESIGN.md) for field-level definitions. Dates are UTC. External IDs commonly use UUID strings. MongoDB does not enforce relational foreign keys, so services verify referenced IDs, ownership and lifecycle on writes. Unique/partial indexes protect invariants such as active saves or idempotency keys. Append-only event and ledger records support audit; selected creator records use soft deletion where applicable.

### Credits and concurrency

The credit ledger records grant, reservation, consumption, release, refund and related movements. The spendable balance is a projection maintained alongside the ledger. The credit service uses transactional or conditional guards and idempotency keys so concurrent requests cannot overspend or settle the same reservation twice. A previous stale-balance incident is documented in [CREDIT_BALANCE_SYNC.md](CREDIT_BALANCE_SYNC.md). Monitor and reconcile stuck operations rather than manually editing ledger history.

### Query patterns

- Daily feed queries materialized recommendations by creator, feed date, surface, profile version and rank.
- Idea detail loads a bounded set of evidence and the current score.
- Library queries creator-owned saved records and status.
- Operation polling scopes the operation to its owner.
- Index changes should follow measured query patterns and ship through versioned migrations.

The production setup record notes that migration 011 can insert five research seed records again. Review migration side effects before running it on an existing database. Schema migrations, reference seeds and creator data are distinct concerns.

## 13. Media, storage and video pipeline

The video workflow starts with an approved script revision. A video project binds script, scene plan, editable captions and narration metadata. The creator can record/upload a voice track and review the timeline. An immutable export manifest identifies the exact inputs to render.

```mermaid
flowchart LR
  Script[Approved script revision] --> Plan[Scene and storyboard plan]
  Voice[Creator narration / eligible AI voice] --> ASR[Normalize and transcribe or manual correction]
  Plan --> Preview[Preview and edit]
  ASR --> Preview
  Preview --> Manifest[Immutable export manifest]
  Manifest --> Queue[BullMQ export job]
  Queue --> Render[SVG composition, FFmpeg, H.264/AAC]
  Render --> Store[Private media storage]
  Store --> Library[Authorized playback and download]
  Library -. eligible account .-> IG[Instagram publishing]
```

Storyboard generation selects source-supported asset keys and scene groupings. The rendering layer derives visual labels from source text and supports versioned visual styles. Preview and export share composition logic so a reviewed scene has a traceable export counterpart. Actual parity must still be tested on rendered MP4 frames and devices.

The worker toolchain includes FFmpeg/OpenH264 and a local Whisper model in the container build. Local Whisper quality and CPU/memory requirements vary. Human caption corrections remain part of the workflow. Optional ElevenLabs synthesis has separate consent, quota, license and voice-quality rules; the feature is not generally enabled simply because the adapter exists.

Media storage is abstracted behind local and private R2-compatible implementations. The R2 adapter uses S3 APIs, owner-scoped object paths, signed access and bounded retention. Operational records describe test-bucket validation and a local development cutover; verify actual beta flags, physical-device playback and retention before assuming that the public deployment uses R2 for creator video. Historical exports are immutable, and migrations preserve the old copy until verified cutover.

## 14. Instagram publishing

The implemented Instagram path connects a professional account with Meta authorization, stores provider credentials encrypted on the server and presents a final review of destination, exact export and caption. A creator explicitly confirms publication. A durable job owns the provider container and publication receipt.

```mermaid
sequenceDiagram
  actor C as Creator
  participant W as Web
  participant A as Publishing API
  participant Q as Worker / queue
  participant M as Meta
  C->>W: Confirm destination, video and caption
  W->>A: Create publish intent with idempotency key
  A->>A: Verify owner, export and connected account
  A->>Q: Queue durable publish job
  Q->>M: Create container and upload/offer video
  Q->>M: Check container readiness
  Q->>M: Submit publication once
  M-->>Q: Media ID or ambiguous outcome
  Q->>M: Reconcile existing container when needed
  W->>A: Poll job
  A-->>W: Status and confirmed receipt
```

The code and operational evidence include both temporary media handoff and a direct resumable upload path. A managed-account test eventually verified a full Reel using direct MP4 upload. Host availability, app configuration and account permissions determine which path is usable. A timeout after submission requires reconciliation before retrying, because posting again may create a duplicate. Never treat a manual Library status as a verified Instagram receipt.

The documented external-creator rollout remains gated on Meta access/review and the video release conditions. The Instagram app/account name, OAuth callback origins and token encryption settings are operational dependencies during the ReelRahi rebrand.

## 15. Credits, subscriptions and payment boundaries

Plans and credit allowances are server-owned. Generation reserves credits for an operation and settles or releases them when the result is known. The UI displays a cost and balance, but cannot authorize spending.

The source contains a mock/manual payment adapter. The live beta configuration blocks mock checkout and its webhook, and the web build hides paid checkout. A production payment service would need a real adapter, webhook authentication, idempotency, transaction reconciliation and legal/commercial review. No deployed paid-payment capability should be inferred from the subscription models alone.

## 16. Security and privacy

- **Authentication:** scrypt password hashes, signed access tokens and hashed rotating refresh sessions. Password reset tokens are single-use and expire.
- **Authorization:** Creator-owned project, asset, operation, credit, Instagram and media queries must carry the authenticated owner scope. Shared ideas and shared research must not embed private creator briefs.
- **External content:** Treat RSS excerpts, creator inputs and model responses as untrusted. Validate output and bound context. Limit SSRF exposure from external URLs.
- **Secrets:** Keep provider keys, MongoDB/Redis credentials, OAuth encryption keys and invite codes in restricted runtime configuration. Never commit them, return them from APIs or put them in logs, browser bundles or queue payloads.
- **Media:** Store private files outside public static directories. Validate ownership and use short-lived scoped delivery grants or signed access for authorized playback. Public Meta handoff URLs are bearer capabilities during their valid window.
- **Abuse:** Rate-limit signup/login, generation, recovery and costly processing. Budget and bound provider concurrency and jobs. Review process-local limiters before adding API replicas.
- **Privacy and lifecycle:** Minimize creator and source data. Apply deletion and retention rules to documents, media, tokens, caches and backups. Policy documents and external provider terms must describe actual practice.

The database application password was disclosed in this conversation at the owner’s request. Treat it as exposed to the conversation history and rotate it through a coordinated Atlas and deployed-configuration update when the owner chooses, preserving application availability.

## 17. Operational behavior and observability

The API emits structured logs with request IDs, operation IDs and classified outcomes. Metrics cover selected API requests, queues, provider results and other subsystems. The worker writes a readiness marker at startup. That marker does not prove ongoing Redis, database, provider or render health.

Key operational signals:

- Public HTTPS and `/v1/health` reachability, plus proxy and systemd service state.
- MongoDB connectivity, transaction errors, connection usage and replica-set availability.
- Redis authentication, queue backlog, age, stalled jobs, retries and recovery.
- Script generation latency, structured-output failures, quota exhaustion and credit reservations awaiting settlement.
- Source ingestion freshness and source availability.
- R2/object storage usage, signed-link errors, retention cleanup, backup success and restore drills when those paths are enabled.
- Video job throughput, render duration, worker memory/disk usage and export failure rates.
- Instagram container status, ambiguous outcomes and duplicate/unintended publish incidents when enabled.

Correlate browser request → API request ID → operation/job → worker attempt. Logs should contain safe identifiers and failure classifications, not full creator prompts, source payloads, passwords or tokens.

The beta VM is a single host. Process health, memory, swap and disk pressure should be considered together with public reachability. A restart can restore a process without proving that in-flight queue state, provider calls or external publication are reconciled. The recorded VM freeze has no confirmed root cause.

## 18. Deployment, migrations and recovery

The repository includes Docker build targets and a separate live Compose configuration. The documented beta uses systemd on Oracle. In either mode, the following invariants matter:

1. The web client must target the correct externally reachable HTTPS API. Public Next.js environment variables can be compiled into the web build.
2. API and worker must use consistent MongoDB/Redis endpoints, data namespace and internal generation secret.
3. The backend must have a transaction-capable MongoDB topology for credit operations. Queue and media backends must have persistence appropriate to the selected rollout.
4. A migration is versioned, tested on an isolated copy and reviewed for side effects before applying it to real creator data.
5. Image or release rollback must account for schema compatibility and jobs already submitted to external services. Do not overwrite newer creator data or re-submit uncertain Instagram publishes.
6. Backups need independent key custody, retention, monitoring and periodic isolated restores to establish recoverability.

The current free beta records explicitly defer some backup and capacity work. A successful isolated restore and a private R2 backup are useful evidence, but do not establish automated backups or a coordinated MongoDB/Redis/media disaster-recovery drill.

## 19. Testing and evidence

| Layer             | Examples in the repository                                            | What it proves                                                                                          |
| ----------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Unit              | ranking, identity, safety, credit, language and provider tests        | Rules and boundary cases with controlled inputs.                                                        |
| Integration       | Mongo repositories, queue/ledger tests, HTTP tests and provider fakes | Cooperation across selected modules and infrastructure. Some Mongo tests require an opt-in environment. |
| Contract          | API and adapter tests                                                 | Expected transport and provider behavior for tested versions.                                           |
| Browser           | Playwright desktop/mobile-emulated journeys and axe scans             | UI flows and accessibility issues in tested fixtures and browsers.                                      |
| Video             | Render matrices, MP4 decode, frame comparison and storage checks      | Technical output behavior for named fixtures and environments.                                          |
| AI / multilingual | Golden fixtures, safety checks and native-speaker review protocols    | Structured and human-assessed quality in the reviewed cases.                                            |
| Live smoke        | Isolated Atlas, R2, Groq, Resend and Meta evidence                    | The named real integration worked at the recorded time and scope.                                       |

Distinguish **implementation complete**, **automated tests passed**, **independent QA**, **native-language review** and **release approved**. They are different statuses. Consult [TASK.md](../project/TASK.md), [REL-03](REL-03.md), [VID-12](VID-12.md) and the corresponding evidence for current decisions.

## 20. Architecture trade-offs and growth

**Modular monolith.** A single API simplifies deployment and transactions for the current team. The cost is shared release coupling and the need for enforced module boundaries. Scale workers and queue concurrency independently before extracting services.

**MongoDB-first.** Flexible documents suit the profile, evidence and generation domains. Explicit validators, scoped repositories and migrations compensate for weaker relational constraints. Use measured query plans and transaction behavior as data volume grows.

**Queue-based processing.** Jobs keep expensive calls and rendering out of a browser request. At-least-once delivery adds duplicate, cancellation, crash and settlement complexity. Model each external effect with a durable state and a reconciliation strategy.

**Free-first services.** The beta can validate the workflow with limited spend. Free-tier capacity, model quotas, provider terms and a small VM constrain concurrency and availability. Test budget enforcement and surface delays rather than implying unlimited capacity.

**Regional quality.** Language metadata and localized prompts are necessary foundations. They do not establish native fluency. Collect consented creator examples and native-speaker reviews by language and niche before claiming quality parity.

**RAG and trust.** Source retrieval can reduce research effort, but source coverage and applicability determine value. Broader evidence-backed Explore and regional style retrieval remain separate validation work. Do not treat generic AI text or the existence of a source link as verified fact.

**Release scope.** The core beta, RAG pilot, video upgrade, AI narration and Instagram publishing have different activation and review states. Maintain a deployment-specific feature matrix when the environment changes.

## 21. Recommended reading and code entry points

- [Current task and release status](../project/TASK.md)
- [Original engineering design](ENGINEERING_DESIGN.md)
- [MongoDB database design](../database/DATABASE_DESIGN.md) and [indexes](../database/INDEX_STRATEGY.md)
- [API module wiring](../../apps/api/src/app.module.ts), [API bootstrap](../../apps/api/src/main.ts), and [worker bootstrap](../../apps/worker/src/main.ts)
- [Discovery and recommendations](../../apps/api/src/discovery/discovery.service.ts)
- [Generation operations](../../apps/api/src/generation/generation.service.ts) and [AI generation notes](AI_GENERATION.md)
- [RAG source audit](../research/RAG-01_SOURCE_AUDIT.md) and [pilot retrieval evidence](../research/RAG-02_EVIDENCE_RETRIEVAL.md)
- [Video quality and readiness](VID-12.md), [storage plan](CLOUDFLARE_R2_PLAN.md), and [Instagram design](INSTAGRAM_REELS_PHASE1.md)
- [Beta infrastructure and recovery](LIVE-03_PERSISTENCE_RECOVERY.md) and [email/provider posture](LIVE-05_MAIL_PROVIDER_AND_POLICIES.md)

## 22. Oracle Cloud services and responsibilities

Oracle Cloud Infrastructure (OCI) provides the compute host and the network path for the initial ReelRahi beta. The live console identifies an E2 micro instance in India South (Hyderabad), not an Ampere A1 instance. The console showed a Free Tier account in a free trial; confirm actual resource eligibility, trial dates and charges before making a cost commitment. See section 26 for observed specifications.

| OCI resource or capability         | Its role in ReelRahi                                                                                                                                       | Operational responsibility                                                                                                                                                                        |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Compute instance                   | A Linux VM executes the Next.js web server, NestJS API, script/research worker, Redis and Caddy. Systemd starts and supervises these as separate services. | Monitor availability, CPU, RAM, swap, disk, service restarts and the operating system. A running VM does not prove every application dependency is healthy.                                       |
| Boot storage                       | Stores the operating system and installed application/runtime files for this VM.                                                                           | Monitor disk usage, protect and back up required host configuration, and understand the account's storage allowance. The records do not establish a separate production application block volume. |
| Public IPv4 and virtual network    | Makes the proxy reachable from the internet and lets the VM make outbound connections to Atlas, Groq, Resend and other enabled services.                   | Keep the address and DNS mapping coordinated. Restrict ingress at OCI network controls and the host firewall. Protect SSH access.                                                                 |
| OCI console and instance lifecycle | Lets the operator inspect the instance and perform actions such as a graceful reboot.                                                                      | Check instance state and capacity before operations. Keep an incident record when the host becomes unresponsive.                                                                                  |
| Identity and access management     | Governs access to the OCI tenancy and its resources.                                                                                                       | Review account access and MFA. The repository does not establish a comprehensive production IAM audit.                                                                                            |

MongoDB Atlas, Redis, Caddy, Groq, Resend and Cloudflare R2 are separate technologies or services. Redis and Caddy run on the Oracle VM in the recorded beta. MongoDB Atlas is hosted by MongoDB, with the production M0 cluster recorded in Mumbai. Cloudflare R2 is used for private backup or tested media paths according to environment. These are not OCI-managed database, queue or email services.

### Services running on the VM

The deployment record names `reelrahi-web`, `reelrahi-api`, `reelrahi-worker`, `reelrahi-redis` and `reelrahi-proxy` as systemd services. They share one VM's compute and failure domain. The proxy accepts public web traffic. Web, API and Redis use loopback interfaces in the recorded topology. The runtime environment is stored in a root-readable file at `/etc/reelrahi/beta.env`. It contains secrets and must never be copied into tickets, source control, browser code or this guide.

The beta record reports roughly 500 MB usable memory for the micro host. A separate later measurement reports about 945 MiB total RAM and swap activity; measurements and host state differ by time and method. Both point to tight capacity, not an agreed video-processing budget. The LIVE-04 record says the host did not have FFmpeg, ffprobe and Whisper on its executable path and video jobs remained disabled. Check current configuration and measurements before relying on that status.

An OCI host freeze made both SSH and HTTPS unresponsive during setup. A graceful reboot restored service in the recorded incidents. The retained logs did not establish the cause. Document the incident and monitor memory, swap, CPU, disk, network and application dependencies before attributing it to any single factor.

## 23. Hostinger DNS, Oracle and browser routing

Hostinger manages the registered domain and its DNS records in the documented setup. Oracle hosts the application. The DNS relationship lets a browser find the Oracle VM; application-level routing then directs requests to the appropriate local process.

```mermaid
sequenceDiagram
  actor U as Creator browser
  participant H as Hostinger DNS
  participant V as Oracle VM
  participant C as Caddy proxy
  participant W as Next.js web
  participant A as NestJS API
  U->>H: Resolve reelrahi.com
  H-->>U: Return configured VM address
  U->>V: HTTPS request to reelrahi.com
  V->>C: Deliver traffic to proxy
  C->>W: Route page requests
  C->>A: Route requests under /v1
  A-->>U: Return authenticated API response
```

The apex DNS **A record** points `reelrahi.com` to the Oracle public IPv4 address. The `www` DNS CNAME points to the apex; Caddy responds to HTTPS requests for `www` with an HTTP 301 redirect to the apex. See section 26 for the live inspection and time-sensitive values. A historical staging follow-up also recorded an HTTP redirect; that specific route was not retested in the live verification.

DNS resolution and an HTTP redirect are different operations. DNS returns routing information so the browser can reach an address. An HTTP redirect is a response from a web server that asks the browser to use a different URL. Hostinger does not host the documented ReelRahi application runtime merely because it manages the name or DNS records.

Once the browser reaches the VM, Caddy handles the HTTPS connection and forwards web pages to Next.js and API calls under `/v1/` to NestJS. The beta uses the same public domain for both paths. The exact Caddyfile is at `/etc/reelrahi/Caddyfile` in the recorded deployment. Certificate issuance and renewal depend on correct DNS, reachable ports and Caddy configuration. Avoid storing a fixed public IP in application source; a VM address change needs a deliberate DNS and network-access update.

Hostinger also hosts DNS records for the verified `mail.reelrahi.com` sending domain. Resend sends password-recovery email. Its DKIM and sending records prove domain authorization for mail, while they do not change where the website runs. The recorded tests confirmed the signing domain on a received message; the raw DMARC verdict was unavailable at that time.

## 24. MongoDB Atlas in ReelRahi

### Deployment and access

MongoDB Atlas is the managed database platform. ReelRahi's records identify a separate `reelrahi-production` project with a free M0 cluster in Mumbai and a separate `reelrahi-staging` project and cluster. These are separate from the earlier CreatorPulse development database. The owner chose a fresh production database, so the deployment did not automatically migrate the old CreatorPulse accounts or content.

The application connects through an environment-supplied MongoDB URI. The URI contains credentials and connection details. The API uses a scoped application database user, and schema operations use a separate migration user. The configured URI and secrets are not part of the source code or this guide. Atlas network access must permit the deploying host's current address under the configured access policy. TLS certificate validation remains enabled. Keep staging and production credentials and network rules separate.

```mermaid
sequenceDiagram
  participant B as Creator browser
  participant A as NestJS API
  participant R as Repository
  participant M as Atlas production cluster
  participant Q as Redis queue
  participant W as Script worker
  B->>A: Save profile or request script
  A->>R: Validate owner and business rules
  R->>M: Read or write scoped documents
  A->>Q: Enqueue asynchronous work
  Q->>W: Deliver job
  W->>A: Request authenticated execution
  A->>M: Save operation, assets and credit result
  A-->>B: Return current status and owned data
```

The browser does not connect to Atlas with database credentials. Its requests go through the authenticated API, which applies ownership checks and uses repositories to access MongoDB. The research worker also has a MongoDB connection for ingestion. Redis stores queue/coordination state; it does not replace MongoDB as the durable record for creator content and credits.

### What data is stored and how writes remain safe

Atlas stores identity and session records, creator profiles and reference taxonomies, ideas and source evidence, recommendation snapshots, generated scripts, credits and subscriptions, video metadata, and enabled integration records. Large video and audio files live in the configured private media storage, with references and lifecycle metadata in MongoDB. The collection list and core query patterns are described in section 12 and in the [database design](../database/DATABASE_DESIGN.md).

The application applies document validators and indexes with versioned migrations. Stable IDs and owner fields support lookups and isolation. Shared ideas and source records are separated from creator-owned saved items, assets, operations and feedback. MongoDB does not automatically enforce relational foreign keys, so application code validates references and ownership.

Credit grants, reservations, consumption and release need transaction-capable MongoDB semantics and idempotency. The original Atlas setup verified a transaction rollback with the scoped application user. The credit ledger records movements and the maintained balance supports spend checks. Both must remain consistent through retry and concurrent operations.

### Migration, backup and recovery evidence

The setup initially applied 18 migrations to the isolated production cluster. A later follow-up applied only migration 019 after preflight and verified the replacement indexes. These are historical operations, not instructions to rerun migrations blindly. In particular, the setup record warns that rerunning migration 011 can reinsert five research records. Review the current migration scripts, target database and backup state before a future schema change.

The team created encrypted off-site MongoDB backups in a separate private Cloudflare R2 backup bucket and verified an isolated restore, including collection counts, validators and indexes in the recorded drill. The free beta explicitly deferred automated scheduling and independent recovery-key custody. The backup evidence is not proof of a coordinated restoration of MongoDB, Redis and media. Establish backup cadence, ownership, retention, recovery objectives and regular restore drills before scaling beyond the accepted test posture.

## 25. Production deployments and change control

### When deployments happen

A deployment is an intentional release of a reviewed application change, configuration change or migration. The records describe owner-directed beta setup and subsequent fixes; they do not establish an automatic deployment to production whenever code is pushed. GitHub Actions and local checks provide validation, and Docker/Compose define a reproducible deployment option. The documented beta deployment uses systemd and releases under `/opt/reelrahi-beta/current`.

Typical reasons to deploy include an approved bug fix, a new feature, a security patch or an explicitly reviewed operational change. A DNS, secret, database migration or Meta setting can also change live behavior even when no application code is released. Record those changes with the same care as an application release.

### Recommended deployment sequence

1. **Select the exact candidate.** Identify the commit or reviewed source snapshot, uncommitted changes if any, dependency lockfile, build inputs and intended feature flags. A mutable tag or a local working tree is not a durable release identifier.
2. **Build and test.** Run appropriate unit, integration, browser, security and build checks. Verify the web build uses `https://reelrahi.com/v1` for the documented same-origin beta. Match public feature flags to the intended release.
3. **Validate staging.** Test a separate data and provider environment through HTTPS. Check signup/onboarding, discovery, scripting, saved drafts, password recovery and failures. Exercise video or Instagram only where the respective release path is enabled and authorized.
4. **Review data changes.** Identify migrations, seed side effects, compatibility and backup requirements. Verify the target and permissions. Test migration and rollback or forward-recovery on an isolated database.
5. **Prepare release and rollback.** Preserve the previous verified release artifact, configuration and backup references. Coordinate web, API and worker versions and any shared contracts. Protect secrets and preserve current invites, creator data and queued jobs.
6. **Activate the reviewed release.** The authorized operator installs the prepared artifact and updates the documented release pointer and services using the applicable runbook. Apply only approved configuration and schema changes. Avoid making unrelated account, DNS or provider changes in the same step.
7. **Verify and monitor.** Check public HTTPS, canonical redirect, API health, service status, logs, Atlas/Redis connectivity and the specific changed journey. Confirm real email only with an authorized controlled inbox. Check provider quotas and operational alerts. Publishing an Instagram Reel requires separately approved destination and content.
8. **Roll back safely if needed.** Restore the prior compatible application and routing, or use a documented forward fix. Do not restore an old database over newer creator data or replay an Instagram publish with an ambiguous outcome. Record the incident and recovery decision.

```mermaid
flowchart LR
  Change[Reviewed change] --> Build[Build and automated checks]
  Build --> Stage[Staging journey and failure tests]
  Stage --> Data[Migration and backup review]
  Data --> Decision[Release decision]
  Decision --> Deploy[Deploy selected artifact]
  Deploy --> Verify[HTTPS and service smoke checks]
  Verify --> Monitor[Monitor and support]
  Monitor -. failure .-> Rollback[Compatible rollback or forward fix]
```

### Deployment evidence and operational gaps

The LIVE-05 record describes an initial release that used stale compiled API files and was rolled back, followed by a forced rebuild and additional recovery verification. Record the built artifact and verify that the running service uses it. LIVE-06 verified script generation for both registered testers, including a production QA draft for the second tester and its three-credit refund. See [LIVE-06 production verification](LIVE-06_STAGING_VERIFICATION.md#production-follow-up).

LIVE-07 is complete for the two registered testers. UptimeRobot Free checks the public homepage and API health every five minutes and emails outages and recoveries to the support inbox. Test delivery passed for both monitors. Scheduled production backups are deferred for this cohort. See the [LIVE-07 rollout evidence and incident runbook](LIVE-07_BETA_ACTIVATION.md).

### Operational questions to keep current

- Who can access the OCI tenancy, Hostinger DNS, Atlas project, R2 buckets, Resend sender, Groq organization and Meta app? Keep named owners and recovery methods outside public documentation.
- Which version and feature flags are running? Record the release identity and deployment time without exposing secrets.
- Who responds to an expired TLS certificate, provider quota exhaustion, queue backlog or host outage? Track alerts and escalation paths.
- What are the accepted backup frequency and recovery objectives? Verify restoration with a separately held encryption key.
- How are database credentials and signing keys rotated without downtime? The previously disclosed database password requires a coordinated rotation plan.
- What limits apply to beta signup, AI generation, video processing and Instagram publication? Limits and provider eligibility must reflect the actual account at the time.

**Primary operational references:** [LIVE-03 persistence and recovery](LIVE-03_PERSISTENCE_RECOVERY.md), [LIVE-04 media readiness](LIVE-04_MEDIA_WORKER_READINESS.md), [LIVE-05 mail and provider controls](LIVE-05_MAIL_PROVIDER_AND_POLICIES.md), [LIVE-06 staging verification](LIVE-06_STAGING_VERIFICATION.md), [LIVE-02 deployment configuration](LIVE-02_CONFIGURATION.md), and [project tracker](../project/TASK.md).

## 26. Live production verification — 16 December 2026

This section separates direct observations from historical documentation. The checks were read-only, made around 00:18–00:21 IST on 16 December 2026. They did not inspect secret values, change settings, perform a deployment, access creator records, or test a database restore. Console state and metrics are point-in-time observations, not ongoing guarantees.

### Oracle Cloud and the live host

- OCI Compute showed `instance-20261211-0003` running in India South (Hyderabad), region `ap-hyderabad-1`, availability domain AD-1, fault domain FD-2. Its public IPv4 was `129.225.68.47` and the VCN was `vcn-20261211-0008`.
- The displayed shape was `VM.Standard.E2.1.Micro`, with 1 OCPU and 1 GB configured memory. The image was Oracle Linux 9 (`Oracle-Linux-9.8-2026.11.20-0`). Instance metadata service was configured for version 2 only.
- OCI showed one attached 47 GB boot volume with in-transit encryption enabled and no additional attached block volumes. Full Stack Disaster Recovery was not enabled. The root compartment dashboard showed no OCI alarms; this is not a tenancy-wide alarm audit.
- Read-only SSH inspection found `reelrahi-web`, `reelrahi-api`, `reelrahi-worker`, `reelrahi-proxy` and `reelrahi-redis` active and running under systemd. The public site also returned HTTP 200, with `Via: Caddy` and Next.js headers; `/v1/health` returned HTTP 200 with service status `ok`. This health response alone does not prove database, queue, AI or full creator journeys are healthy.
- The host reported 945 MiB total RAM, 366 MiB available, 1.5 GiB swap with 426 MiB in use, and a 30 GB root filesystem with 22 GB available. These are samples, not capacity guarantees. The boot volume size and root filesystem size describe different layers.

### Domain and public request path

Hostinger's DNS console showed `@` and `api` A records pointing to `129.225.68.47`, and `www` as a CNAME to `reelrahi.com`, each with TTL 300 seconds. The authoritative nameservers shown were `byte.dns-parking.com` and `pixel.dns-parking.com`; a public DNS lookup independently returned the apex address. At inspection, HTTPS `www.reelrahi.com` returned a Caddy HTTP 301 to `https://reelrahi.com/`. These checks do not establish the configuration of every API subdomain route or prove that certificates will renew successfully in future. Hostinger also showed Resend-related mail DNS records; the DNS records alone do not prove current email delivery.

### MongoDB Atlas and recovery

- Atlas project `reelrahi-production` showed `Cluster0`, a free MongoDB 8.0.40 three-node replica set in AWS Mumbai (`ap-south-1`). The dashboard showed 2.54 MB of 512 MB and 6 of 500 connections at the time of inspection; usage changes over time.
- The database access screen showed a SCRAM application identity with `readWrite` on `reelrahi_production`, and a separate SCRAM migration identity with `readWrite` and `dbAdmin` on that database. The production network access list showed the VM address `129.225.68.47/32` active. Its console comment describes the IP as ephemeral; confirm the actual address reservation in OCI before depending on it remaining unchanged. No passwords or connection strings were recorded here.
- The cluster dashboard explicitly displayed **Backups Inactive**. The Cloudflare R2 bucket `reelrahi-production-db-backups` showed public access disabled and two objects under `snapshots/`, last modified 9 and 11 December 2026 IST. The 11 December object was the most recent visible in that folder. Object presence does not prove recoverability, coverage of all data, encryption key availability, or that no other backup exists.
- The accessible host's current user's crontab and listed systemd timers did not show a ReelRahi backup or deployment timer. This is not an exhaustive review of root cron, other hosts, external schedulers, CI/CD providers or manual operations. The recorded restore drill remains historical; no restore was performed during this inspection. Agree an explicit backup schedule, retention, off-host recovery-key custody and restore test before relying on recovery.

### Deployment and monitoring

`/opt/reelrahi-beta/current` was a symbolic link to `/opt/reelrahi-beta/release-live05-mail-tSpwS2`, with several other release directories present. Web, API and worker systemd units resolve their working directories through `current`. The service start timestamps were 14 December 2026 at 18:48 GMT, which indicate service activation, not necessarily the time the release was built, approved or deployed. No source commit was established from the inspected release directory. Record the source revision and artifact checksum for future releases.

The release-pointer layout is consistent with an operator activating a prepared release, but it does not establish who initiated it or whether an external CI/CD system can deploy automatically. Neither a push-triggered production deployment nor a complete deployment schedule was verified. Section 25 is a recommended process, not a claim that all its steps are automated or currently enforced.

The UptimeRobot dashboard showed two HTTP monitors, `ReelRahi website` and `ReelRahi API health`, both Up with five-minute intervals. It displayed 100% overall uptime for its last 24-hour view at inspection. This does not establish historical availability beyond that window, validate alert delivery now, or cover database restore, background jobs, video and publishing. Historical alert-delivery tests are recorded in LIVE-07.

### Follow-up checks

Confirm the current deployed feature flags, exact artifact provenance, externally configured deployment triggers, root and external backup schedules, alert delivery, production mail, video and publishing integrations, certificate renewal, and a current recovery drill with the responsible owners. Check whether the previously disclosed database credential has been rotated without recording its value in documentation.
