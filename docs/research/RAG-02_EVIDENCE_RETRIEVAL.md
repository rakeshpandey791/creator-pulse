# RAG-02 pilot evidence retrieval

The initial corpus covers Hindi education explainers on evaporation, condensation and precipitation, infiltration, surface runoff, and groundwater flow. It contains five independently written USGS fact summaries. The [RAG-01 audit](RAG-01_SOURCE_AUDIT.md) records the specific facts and accompanying claims to withhold.

## API contract

Authenticated `GET /v1/ideas/{ideaId}` includes the optional `pilotEvidence` object for creators listed in `RAG_PILOT_CREATOR_IDS`. The default empty list keeps the pilot off. Existing idea-evidence records retain their usual shape. The shared TypeScript contract is `PilotEvidenceBundle`.

- `coverage` is `supported`, `limited` or `unavailable`.
- `sources` contains at most three distinct reviewed sources. Each has a canonical link, title, publisher, summary, publication date, review date, observation date and geographic scope. Time-bound facts can include an effective window.
- `limitations` records why evidence was downgraded or withheld, including unsupported scope, no match, stale evidence, unresolved conflicts, broader scope or source outage.

This contract describes source coverage. Claim-level verification and editor integration have separate backlog tasks. Current weather, local water-level measurements, drinking-water advice and exam deadlines are outside the first corpus.

## Selection and operational limits

The service checks bounded idea text and canonical topic aliases against the reviewed terms. MongoDB uses the existing topic ID, ranked idea-evidence and source ID indexes. Reads target at most 20 registered IDs and return at most three sources. Ranked attachments count only for a matching, admitted source. A source requires a matching server-owned ID, canonical URL and publication date, and an active, unexpired record.

Newer explicit corrections apply only within the same fact and geographic scope and only after they take effect. A stale correction does not restore the old fact. Unresolved disagreements within the most applicable scope withhold that fact. Evergreen facts are eligible regardless of publication age while their reviewed records remain active. Source lookup uses a consenting creator's country and, when available, region. Returned scope belongs to the source. City, creator profile fields, topic text and drafts stay out of lookup telemetry.

Migration 011 adds the reviewed provenance records in `source_documents`. Reruns preserve existing retrieval status. It also replaces the topic index that combined the language and niche arrays with separate indexes, allowing new topics to be written. The checked-in source register supplies the reviewed text and admission rules. The service uses no crawler, external provider or additional creator credits. MongoDB reads have bounded time limits. Outages leave the legacy detail usable and mark pilot evidence unavailable.

Apply migrations 011 and 012 before enabling the pilot in a target environment. The checked generation path reuses this source bundle and the registered Hindi lines. To disable the pilot, clear `RAG_PILOT_CREATOR_IDS` and reload the API. See [RAG-03 checked drafts](../engineering/AI_GENERATION.md#rag-03-checked-drafts).

## Verification

On 1 December 2026, migration 011 ran twice against disposable MongoDB 7 with the legacy topic index present. It retained five source records, removed the incompatible index, and allowed an idea and topic to be stored. The compiled HTTP API returned two expected sources for the approved fixture creator, omitted the bundle for the nonmember, and returned 401 without authentication. MongoDB used indexes for both bounded source and attached-evidence queries. The fixture query plans examined five source records and one attachment. This is indexed-read evidence, and real pilot latency remains to be measured.

All 373 automated tests passed, with two skipped. Typecheck, targeted lint and architecture checks passed.
