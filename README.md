# ReelRahi

**An AI-assisted workspace that helps short-form creators turn an idea into a narrated, animated Reel.**

Built for creators working in Hindi, Hinglish, or English, ReelRahi brings idea discovery, script editing, narration, captions, video export, and Instagram sharing into one workflow. The creator reviews the script, the video, and the destination before publishing.

[Visit the live beta](https://reelrahi.com/) · [Architecture](#architecture) · [Engineering highlights](#engineering-highlights) · [Run locally](#run-locally)

The live beta is invite-only. Video export, AI narration, and direct Instagram publishing have separate eligibility and configuration requirements.

## What a creator can do

1. **Find an idea.** Start with a topic or explore suggestions shaped by audience, niche, language, and available source evidence.
2. **Write a script.** Generate an editable short-form draft with a hook, a spoken script, and a closing call to action. Review the wording before turning it into a video.
3. **Turn narration into motion.** Record or upload a voice track, or generate narration where enabled. Review captions and a preview with animated diagrams drawn from the script.
4. **Export and share.** Download a vertical MP4. Eligible creators can review the Instagram account and post caption, confirm publishing, and track progress through to a receipt.

## Architecture

ReelRahi is a TypeScript monorepo with a Next.js frontend, a modular NestJS API, and a separate Node.js worker. MongoDB stores durable records, while Redis and BullMQ coordinate asynchronous jobs. Keeping the API and worker separate lets video rendering run outside the request path and gives each workload its own resource limits.

```mermaid
flowchart LR
    Creator[Creator] --> Web[Next.js web app]
    Web --> API[NestJS REST API]
    API --> Mongo[(MongoDB)]
    API --> Queue[(Redis / BullMQ)]
    Queue --> Worker[Background worker]
    Worker -->|Run script jobs| API
    Worker -->|Persist job outcomes| Mongo
    API --> Text[Groq / Gemini]
    Worker --> Render[FFmpeg media executor]
    Render -->|Rendered output| Worker
    Worker -->|Save exports| Media[(Private media storage)]
    API -->|Authorized reads| Media
    API -->|Confirmed publish jobs| Instagram[Instagram API]
```

The beta runs behind Caddy on Oracle Cloud, with MongoDB Atlas and private Cloudflare R2 media storage. The worker can delegate CPU-heavy rendering and transcription to a separate Modal executor. Local development supports a local media backend and a fake AI provider. [Technical guide](docs/engineering/REELRAHI_TECHNICAL_GUIDE.md) · [Media deployment and verification](docs/engineering/LIVE-04_MEDIA_WORKER_READINESS.md)

## Engineering highlights

### One scene plan for preview and export

The planner maps a script into narration beats, then asks a text model for structured scene instructions. Validation checks that visual labels come from those beats and that the model used supported layouts and symbols. A deterministic fallback can still produce a diagram when a provider is unavailable. The browser preview and FFmpeg export use the same saved plan and shared scene logic.

For example, a binary-search explanation can move a midpoint marker and fade discarded values as the active range shrinks. A cooking script calls for an ordered sequence of actions. The hard part is showing the relationship or change the viewer hears at that moment. Scene coverage varies with the script, and creators can review the result before exporting. [Storyboard planner](apps/api/src/video/storyboard-planner.ts) · [Visual contracts](packages/contracts/src/visual-plan.ts) · [Motion implementation](packages/video/src/planned-motion.ts) · [Verification examples](docs/engineering/VIDEO_VISUAL_QUALITY.md)

### Recoverable generation and credit accounting

The API saves a generation operation before dispatching it. Idempotency keys handle repeated requests, and an atomic claim prevents the worker and API recovery path from starting the same operation concurrently. The provider adapter validates structured responses and supports a bounded Groq-to-Gemini fallback when configured. Credit settlement tracks successful drafts, and failed operations release their reservation. A separate evidence pilot checks generated claims against a small, reviewed Hindi science corpus. [Generation workflow](docs/engineering/AI_GENERATION.md) · [Provider routing](docs/engineering/AI_PROVIDERS.md) · [Evidence retrieval](docs/research/RAG-02_EVIDENCE_RETRIEVAL.md)

### Private media and safe publishing retries

Video jobs keep durable state so the workspace can show progress after a refresh. Exports are tied to a reviewed project revision, and media access is scoped to the creator. Instagram publishing starts with explicit confirmation. The integration stores the upload and publication state so it can check the original attempt when Meta's response is uncertain. That matters because retrying a public side effect blindly can create a duplicate Reel. [Video jobs](docs/engineering/VID-05.md) · [Media storage](docs/engineering/CLOUDFLARE_R2_PLAN.md) · [Instagram rollout and recovery](docs/engineering/IGP-07_CREATOR_ROLLOUT.md)

## Run locally

### Quick demo without provider keys

Install Node.js 22 and npm 10. From a fresh checkout, run:

```sh
npm ci
npm run typecheck
AI_PROVIDER=fake MONGODB_URI= REDIS_URL= npm run dev
```

Open [http://localhost:3000](http://localhost:3000), create a local account, and complete the creator profile. On **Today**, choose a starter idea and create a script. The [API health endpoint](http://localhost:3001/v1/health) is available on port 3001. This uses temporary in-memory data and deterministic AI responses for the idea and script workflows.

### Persistent development and media QA

Use [Docker Compose](docker-compose.yml) to start the MongoDB replica set and Redis with `docker compose up -d --wait mongodb redis`. Copy [`.env.example`](.env.example) to `.env` and set these values for the default local ports:

```dotenv
MONGODB_URI=mongodb://127.0.0.1:27017/creatorpulse?directConnection=true&replicaSet=rs0
REDIS_URL=redis://127.0.0.1:6379
AI_PROVIDER=fake
```

With `mongosh` installed, run `npm run db:migrate`, `npm run db:seed`, and `npm run dev`. The replica set supports transactional credit updates. Video QA also requires the media toolchain and an explicit video configuration. [Video setup and toolchain](docs/engineering/VID-06.md#local-video-qa-startup) · [Contribution guide](CONTRIBUTING.md)

## Code map and verification

| Path                                                                        | Responsibility                                                                     |
| --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| [`apps/web`](apps/web)                                                      | Next.js creator workspace, script editor, video preview, and publish controls      |
| [`apps/api`](apps/api)                                                      | NestJS modules for identity, discovery, generation, credits, media, and publishing |
| [`apps/worker`](apps/worker)                                                | BullMQ consumers for generation, research ingestion, and video processing          |
| [`packages/ai`](packages/ai) and [`packages/contracts`](packages/contracts) | Provider adapters, prompt guidance, shared types, and runtime validation           |
| [`packages/video`](packages/video)                                          | Scene composition, rendering, media adapters, and durable video jobs               |
| [`database/migrations`](database/migrations)                                | Versioned MongoDB validators and indexes                                           |
| [`tests`](tests) and [`docs`](docs)                                         | Automated tests, architecture decisions, release notes, and verification evidence  |

Vitest covers service, HTTP, and component behavior. Playwright covers desktop and mobile browser flows. The renderer smoke tests exercise actual MP4 generation with the media toolchain. For focused checks, run `npm run test:ai`, `npm run test:vid06`, or `npm run test:igp`. Use `npm run check` for the broader changeset checks. [CI workflow](.github/workflows/ci.yml) · [Product requirements](docs/product/PRD.md)

Some internal packages and database identifiers retain the earlier CreatorPulse name for compatibility.
