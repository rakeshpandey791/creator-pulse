# AI-05 — Groq primary, Gemini fallback

**Priority:** P0 highest; precedes all other pending work, including video. Shared `@creator-pulse/ai` transport and typed validation serve the API and worker; existing prompts/domain rules stay in their current modules.

## Configuration

| Setting          | Meaning                                                                                    | Default            |
| ---------------- | ------------------------------------------------------------------------------------------ | ------------------ |
| `AI_PROVIDER`    | `groq` routes Groq → Gemini; `gemini` preserves explicit legacy mode; `fake` stays offline | `groq`             |
| `GROQ_API_KEY`   | Server-only Groq credential                                                                | unset              |
| `GROQ_MODEL`     | Groq JSON object chat model                                                                | `qwen/qwen3.8-27b` |
| `GEMINI_API_KEY` | Server-only fallback credential                                                            | unset              |
| `GEMINI_MODEL`   | Existing Gemini configuration                                                              | `gemini-3.5-flash` |
| `AI_TIMEOUT_MS`  | Per-provider timeout, 1000–60000 ms                                                        | 20000              |

Both keys belong in local `.env` or deployment secrets, never browser configuration. Compose/staging explicitly default to `fake` for offline smoke/CI safety; select `AI_PROVIDER=groq` for live operation. The local `.env` and `.env.example` select Groq. `GEMINI_ENABLED` and `PROVIDER_MODE` remain compatibility flags; `AI_PROVIDER` is authoritative for text/idea routing. Invalid provider/timeout settings fail configuration validation. A missing Groq credential attempts Gemini, never silently a fake.

## Covered features

- Explore initial ideas and searches: Groq → Gemini; five structured starters, existing persistence and database-search fallback if both fail.
- Candidate ranking: Groq → Gemini with existing candidate/DTO boundaries.
- Grounded angle selection: Groq → Gemini with bounded evidence and uncertainty.
- Hooks, script and CTA: Groq → Gemini, preserving language/platform/duration, safety, operation persistence and credit controls.
- Worker text-generation factory and proof-of-concept tool: Groq → Gemini; explicit fake fixtures stay deterministic.
- Research ingestion, deterministic embeddings, language checks and safety rules currently use no remote generative request and are unchanged. No remote embedding model is introduced.

Requests start with one Groq attempt and can invoke Gemini once. Script writing can make one additional Groq attempt after both fail, when Groq supplied a short Retry-After or returned invalid structured output. Groq HTTP errors, rate limits, transport errors, timeouts, truncation, invalid JSON and typed validation failures attempt Gemini. Daily quotas are never retried. If script recovery is eligible, it waits at most eight seconds and caps the recovery request at eight seconds or the configured timeout, whichever is shorter. Business/safety validation remains outside fallback; it cannot be bypassed by changing providers. Each phase independently starts with Groq. Maximum provider wait per phase is approximately twice the configured timeout, plus overhead; a script with source evidence has both angle and writing phases. An idea without source evidence uses its existing topic for the angle locally and makes only the writing request.

Failover stays inside the existing operation reservation, so no second job or credit charge is created. Both-provider failure preserves the existing release/refund path. Actual successful provider/model/token counts are returned; fallback telemetry adds only `fallbackFrom` and a normalized reason. Token counts describe the successful request, not any potentially billed failed-primary usage. Never log raw error bodies, prompts, output or credentials. Daily quota exhaustion is distinguished from temporary rate limits when metadata permits; fallback does not create more Gemini quota.

## Evidence and operation

Library restoration (2026-11-14): `GET /v1/ideas/:ideaId/generations/latest` authenticates and returns `{ operation: <latest owned completed generation with assets> | null }`. This is a read-only request, not regeneration or a credit-consuming action. Script workspace restores from it independently of session storage, while preserving active operations and local edits. Scripted Library cards open `/script`; fallback Library and generation share generated assets. Integration tests cover Library asset visibility, restoration, ownership, no-result and older-success/newer-failure behavior; Mongo lookup filter is tested. No browser testing is performed in this chat.

Search-to-script handoff correction (2026-11-14): development generation now reads ideas/evidence from the same injected discovery catalogue used by search, rather than an unrelated empty map. All API storage factories inject one shared Mongo connection decision, preventing intermittent connection failures from splitting modules between Mongo and memory. New `search-generation-handoff.test.ts` exercises production DI factories with fake AI and no manual idea copying; covers completion, duplicate idempotency, unknown IDs and ownership. Atlas-dependent persistence and restart durability remain separate limitations; no claim that in-memory data survives restart.

Search regression fix (2026-11-14): AI generation no longer requires a seeded reference idea. Saved creator language/platform/niche supply cold-store context; missing preferences return actionable 400, and no-results after failed AI/database fallback returns 503 instead of a false successful empty match. Generated ideas receive real persisted topic records; Mongo adapter uses the returned topic identity. Context-specific canonical keys isolate language/platform/niche. Five regression tests added; full check passes 208 tests. Isolated HTTP initial browse and `fitness` search both returned five results. Follow-on live script validation encountered provider quota exhaustion; do not claim universal live availability. API restart/temporary-state reset was explicitly approved by the user; Atlas connectivity remains unresolved.

Runtime handoff limitation (2026-11-14): the rebuilt API was restarted with Groq configuration and `/v1/health` returned 200. Startup reported MongoDB unavailable, using the existing development in-memory fallback. A separate read-only Atlas ping failed with `MongoServerSelectionError`, `ReplicaSetNoPrimary` and TLS alert 80. No Mongo credentials, validators, data or TLS settings were changed. Persisted-user end-to-end readiness is not claimed until Atlas connectivity is restored; this is separate from the successful isolated live Groq verification. Do not bypass TLS validation to work around it.

Validated 2026-11-14: all 203 tests across 40 files and full production workspace build passed. A live minimal Groq JSON request succeeded in 225 ms. Live five-idea generation, two-candidate ranking and Hindi angle-to-script generation succeeded on `qwen/qwen3.8-27b`; the complete angle/script operation took 2.737 seconds and saved five assets using isolated test credits. A model-not-found Groq response exercised successful live Gemini fallback. The initial Llama candidate was unavailable to this account; model discovery informed the final configured/default Qwen model. No secrets or raw generated output are retained as evidence.

`tests/ai-routing.test.ts` covers transport ordering, bounded calls, missing key, 429/5xx, timeout abort, parsing, every API capability, worker parity and settlement/release. Existing AI/discovery/language/safety suites remain mandatory. Live checks use a single bounded real Groq request; failures are tested with mocked HTTP instead of exhausting live quotas. Keys remain outside evidence.

Build contracts/shared AI before direct runtime imports (`npm run typecheck` builds project references). Docker includes the AI workspace manifest before dependency install. Restart API and worker after changing environment configuration. Roll back explicitly with `AI_PROVIDER=gemini`, or use `fake` for offline smoke tests. Production evidence still needs independent review/QA; browser tests are not run in this chat.

References: [Groq JSON mode](https://console.groq.com/docs/structured-outputs), [Groq chat API](https://console.groq.com/docs/api-reference).

Script quota recovery (2026-11-29): seven recent failed jobs recorded provider quota exhaustion. A live diagnostic confirmed Gemini's configured free project/model reached its 20-request daily allowance. Groq accepted a small diagnostic request. For ideas without evidence, generation reuses the local creator-topic angle and sends one remote script request. Evidence-backed drafts keep AI angle selection. The API sets a 1,024-token maximum for angle JSON and a 2,048-token maximum for script JSON. The latter leaves headroom over the 596-token maximum in 30 sampled successful scripts. Quota, short-term rate limits, unavailability and timeout have distinct user messages. Credit settlement remains tied to successful drafts.

Live recovery verification used a synthetic 60-second Hindi brief and an isolated in-memory store. Groq completed generation in one request using 533 output tokens and saved five assets. A read-only development ledger check confirmed seven reservations and seven releases for the seven recent quota failures, with zero consumes.

Recurring quota follow-up (2026-11-29): the latest jobs reached script writing using the correct one-call path. The previous failure record kept only Gemini's terminal code. Generation logs now record normalized primary, fallback and recovery codes. Script writing can recover after Gemini fails with one bounded Groq attempt for valid short Retry-After guidance or malformed/partial JSON. Both attempts use the same schema and safety gates. A fallback daily quota no longer masks the primary error. Saved drafts, account credits, provider order and existing non-script request behavior are preserved.

A recovery smoke simulated a short Groq rate limit and Gemini daily exhaustion, then used live Groq for the single recovery attempt. A synthetic 45-second Hindi draft with the Instagram platform ID completed and persisted five assets in memory. Full regression passed 347 tests with two skips. The saved creator brief was excluded from replay pending consent.
