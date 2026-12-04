# AI-03 generation operations

Generation is an asynchronous, creator-scoped operation:

1. `POST /v1/ideas/{ideaId}/generations` validates the idea, language,
   platform, outputs, duration, tone, and required `Idempotency-Key`.
2. Three credits are reserved exactly once for the creator/idempotency pair.
3. The operation is queued. Local development uses an in-process queue; when
   `REDIS_URL` is configured, API enqueueing uses BullMQ `content-generation`.
4. The worker consumes BullMQ jobs and calls the API’s secret-protected internal
   execution endpoint. Without Redis, the API executes the same handler in
   process so the fake provider remains usable in a clean checkout.
5. The handler builds a bounded prompt from the idea and at most five evidence
   excerpts, validates structured output, duration/context, and safety, then
   persists hook/script/CTA assets and consumes the reservation.
6. Provider failure, invalid output, safety review, queue failure, or credit
   settlement failure removes generated assets and releases the reservation.

Poll with `GET /v1/operations/{operationId}`. Responses contain operation
status, safe failure codes/messages, model/prompt-version metadata, and asset
references. Pilot results also carry bounded review metadata. Queued operations can be cancelled with
`POST /v1/operations/{operationId}/cancel`; cancellation releases the
reservation before work starts.

For Redis-backed deployments configure `GENERATION_API_URL` and
`GENERATION_WORKER_SECRET` for the worker, and the same secret on the API.
The routed provider uses Groq first and falls back to Gemini when configured.
`AI_PROVIDER=fake` selects deterministic output for local tests.

## Audience-focused script writing

Standard script generation uses prompt revision `ai-03-v2`. The creator's brief comes first, and the audience profile guides the situation, vocabulary and level of detail. The prompt uses the selected language's native-script guidance. It asks for three distinct hooks, short spoken beats built around a concrete example, a duration-aware word range, and one action the viewer can take. It asks for recognizable local names, a consistent form of address and natural word choices for reading aloud. Groq and Gemini receive the same prompt guidance. Output parsing removes exact repeated paragraphs and adjacent repeated sentences.

The editor and video creation combine the chosen hook, body and closing. When the body already starts or ends with the same words, the composed copy includes that passage once. Saved script text and the checked-draft pilot keep their original wording and citation positions. The pilot carries the existing `ai-03-v1` prompt version.

Algorithm explainers ask for a small input and a concrete trace. Binary-search guidance explicitly associates a smaller target with moving the right bound left and a larger target with moving the left bound right. See [the binary-search walkthrough](VIDEO_VISUAL_QUALITY.md#binary-search-walkthrough--2026-12-01).

## RAG-03 checked drafts

The existing `RAG_PILOT_CREATOR_IDS` allowlist enables checked generation for Hindi education ideas on the reviewed water-cycle topics. The generator retrieves one bounded evidence bundle and uses it to select the angle and supply fact cards to the routed provider. The model chooses an opening and orders the cards. The server checks each source ID, reviewed excerpt, publication date and exact Hindi line. Only matching, current, globally applicable cards become copyable text. The server adds an introduction, a drawing exercise and a call to action.

Owner-scoped operation status and latest-generation responses include optional `pilotGrounding` on success. This contains source snapshots, coverage and limitations, and UTF-16 claim ranges into the saved script. The script asset ID and SHA-256 bind those ranges to the original text. Unsupported candidates can appear as bounded review notes after safety checks.

If a pilot topic is outside the source scope or every claim is unsupported, the operation returns a recoverable error and releases its credit reservation. Source outages and conflicts with zero eligible cards follow the same recovery path. Standard generation continues for other languages, topics and creators. Duplicate queue deliveries use one operation claim and one credit reservation.

## RAG-04 editor source review

The editor verifies the saved asset ID and SHA-256 before applying its UTF-16 claim ranges. A claim stays checked across surrounding edits when its full paragraph matches uniquely in both versions. The Source review section shows missing or expired source states and keeps unresolved statements out of the editable text, clipboard and video handoff. Local saves reference the originating generation so an edited draft can reopen with its original citation metadata. A failed new attempt keeps the current script and any existing source review available.

### Local queue wait repair, 2026-12-04

The reported script remained queued with zero generation workers connected to Redis. Its AI provider calls had not started. Restarting the normal worker resumed the saved requests. Run the repository's root `npm run dev` for web, API and worker together. The script screen now distinguishes queued work from angle selection and activates a generation phase only when the job is running.

# Queued script recovery

The worker normally consumes script jobs from Redis. If an operation is still queued after 30 seconds, an authenticated status poll starts a single recovery attempt per API process. Recovery and the worker use the same atomic operation claim, so only one can generate and settle the reservation. A queued cancellation also uses an atomic conditional update so it cannot refund work already claimed. Recovery requires the API and its configured data and AI services; it does not replace the worker for video or research jobs.
