import { readFileSync } from "node:fs";
import { getLanguage } from "@creator-pulse/contracts";
import type {
  PilotEvidenceBundle,
  PilotEvidenceScope,
  PilotEvidenceSource,
} from "@creator-pulse/contracts";
import type { Db } from "mongodb";
import type { CreatorProfileService } from "../creator/creator-profile.service.js";
import type { CreatorProfile } from "../infrastructure/persistence/repository-ports.js";
import { apiMetrics } from "../observability/observability.js";
import type {
  ContentIdea,
  ContentTopic,
  IdeaEvidence,
  IdeaSourceDocument,
} from "./idea-creation.service.js";

type EvidenceStudyIdea = Pick<
  ContentIdea,
  "_id" | "topicId" | "title" | "summary" | "languageId" | "nicheId"
> & {
  creatorId?: string;
};
type RegisteredSource = Pick<
  PilotEvidenceSource,
  "id" | "url" | "title" | "summary" | "scriptLine" | "publishedAt" | "scope"
> & {
  topicTerms: string[];
  factKey: string;
  factVersion: string;
  effectiveFrom?: string;
  effectiveUntil?: string;
  supersedes?: string;
};
type SourceRegister = { reviewedAt: string; sources: RegisteredSource[] };
type StoredSource = IdeaSourceDocument & { expiresAt?: Date | null };
type Location = NonNullable<CreatorProfile["location"]>;
type Limitation = PilotEvidenceBundle["limitations"][number];

const PUBLISHER = "U.S. Geological Survey";
const EDUCATION_ID = "5f4e5c8b-3f7b-4f2a-9b31-000000000004";
const MAX_REGISTERED_SOURCES = 20;
const MAX_RESULTS = 3;
const TOPIC_LIMIT = 500;
const MONGO_TIMEOUT_MS = 750;

export interface PilotEvidenceStore {
  topic(
    id: string,
  ): Promise<Pick<ContentTopic, "canonicalTitle" | "aliases"> | null>;
  attached(ideaId: string, sourceIds: string[]): Promise<string[]>;
  sources(ids: string[]): Promise<StoredSource[]>;
}

export class MongoPilotEvidenceStore implements PilotEvidenceStore {
  constructor(private readonly db: Db) {}

  topic(id: string) {
    return this.db.collection<ContentTopic>("content_topics").findOne(
      { _id: id },
      {
        projection: { canonicalTitle: 1, aliases: 1 },
        maxTimeMS: MONGO_TIMEOUT_MS,
      },
    );
  }

  async attached(ideaId: string, sourceIds: string[]) {
    const rows = await this.db
      .collection<IdeaEvidence>("idea_evidence")
      .find({ ideaId, sourceDocumentId: { $in: sourceIds } })
      .sort({ rank: 1, observedAt: -1 })
      .limit(MAX_REGISTERED_SOURCES)
      .maxTimeMS(MONGO_TIMEOUT_MS)
      .project<Pick<IdeaEvidence, "sourceDocumentId">>({
        _id: 0,
        sourceDocumentId: 1,
      })
      .toArray();
    return rows.map((row) => row.sourceDocumentId);
  }

  sources(ids: string[]) {
    return this.db
      .collection<StoredSource>("source_documents")
      .find({ _id: { $in: ids } })
      .limit(MAX_REGISTERED_SOURCES)
      .maxTimeMS(MONGO_TIMEOUT_MS)
      .project<StoredSource>({
        _id: 1,
        canonicalUrl: 1,
        retrievalStatus: 1,
        publishedAt: 1,
        observedAt: 1,
        expiresAt: 1,
      })
      .toArray();
  }
}

export class PilotEvidenceService {
  private readonly sources: SourceRegister["sources"];
  private readonly sourceIds: string[];

  constructor(
    private readonly creatorIds: ReadonlySet<string>,
    private readonly profiles: Pick<CreatorProfileService, "get">,
    private readonly store: PilotEvidenceStore | null,
    private readonly register = readWaterCycleRegister(),
  ) {
    this.sources = register.sources.slice(0, MAX_REGISTERED_SOURCES);
    this.sourceIds = this.sources.map(({ id }) => id);
  }

  async forIdea(
    creatorId: string,
    idea: EvidenceStudyIdea,
    now = new Date(),
  ): Promise<PilotEvidenceBundle | undefined> {
    if (
      !this.creatorIds.has(creatorId) ||
      (idea.creatorId && idea.creatorId !== creatorId)
    )
      return;
    if (
      getLanguage(idea.languageId)?.code !== "hi" ||
      ![EDUCATION_ID, "education"].includes(idea.nicheId)
    )
      return unavailable("outside_pilot");
    const directTopic = normalizeTopic(
      `${idea.title.slice(0, TOPIC_LIMIT)} ${idea.summary.slice(0, TOPIC_LIMIT)}`,
    );
    if (!this.store)
      return unavailable(
        this.sources.some((source) => matchesTopic(source, directTopic))
          ? "source_outage"
          : "outside_pilot",
      );
    const startedAt = performance.now();
    let bundle: PilotEvidenceBundle;
    try {
      bundle = await this.retrieve(
        this.store,
        creatorId,
        idea,
        directTopic,
        now,
      );
    } catch {
      bundle = unavailable("source_outage");
    }
    apiMetrics.increment("pilot_evidence_requests_total", {
      coverage: bundle.coverage,
    });
    apiMetrics.observe(
      "pilot_evidence_latency_ms",
      performance.now() - startedAt,
      { coverage: bundle.coverage },
    );
    return bundle;
  }

  private async retrieve(
    store: PilotEvidenceStore,
    creatorId: string,
    idea: EvidenceStudyIdea,
    directTopic: string,
    now: Date,
  ): Promise<PilotEvidenceBundle> {
    const topic = await store.topic(idea.topicId);
    const topicText = normalizeTopic(
      [topic?.canonicalTitle ?? "", ...(topic?.aliases ?? []).slice(0, 6)]
        .map((part) => part.slice(0, TOPIC_LIMIT))
        .join(" "),
    );
    const matchingFacts = new Set(
      this.sources
        .filter(
          (source) =>
            matchesTopic(source, directTopic) ||
            matchesTopic(source, topicText),
        )
        .map(({ factKey }) => factKey),
    );
    if (!matchingFacts.size) return unavailable("outside_pilot");
    if (outsideTopic(directTopic) || outsideTopic(topicText))
      return unavailable("out_of_scope");
    const [attachedIds, profile] = await Promise.all([
      store.attached(idea._id, this.sourceIds),
      this.profiles.get(creatorId),
    ]);
    // City is deliberately excluded from retrieval. A regional source remains broader than a city.
    const location =
      profile?.locationConsent === "manual" ||
      profile?.locationConsent === "approximate"
        ? profile.location
        : null;
    const known = this.sources.filter(
      (source) =>
        matchingFacts.has(source.factKey) &&
        scopeRank(source.scope, location) >= 0 &&
        Date.parse(source.publishedAt) <= now.getTime() &&
        (!source.effectiveFrom ||
          Date.parse(source.effectiveFrom) <= now.getTime()),
    );
    if (!known.length) return unavailable("no_match");

    const rows = await store.sources(known.map(({ id }) => id));
    const available = new Map(rows.map((row) => [row._id, row]));
    const byId = new Map(known.map((source) => [source.id, source]));
    const superseded = new Set<string>();
    for (const source of known) {
      const previous = source.supersedes
        ? byId.get(source.supersedes)
        : undefined;
      if (
        previous &&
        source.factKey === previous.factKey &&
        scopeKey(source.scope) === scopeKey(previous.scope) &&
        source.publishedAt > previous.publishedAt
      )
        superseded.add(previous.id);
    }
    const limits = new Set<Limitation>();
    const ranked = known
      .filter((source) => {
        if (superseded.has(source.id)) return false;
        const row = available.get(source.id);
        if (
          !row ||
          row.canonicalUrl !== source.url ||
          row.publishedAt?.getTime() !== Date.parse(source.publishedAt)
        ) {
          limits.add("no_match");
          return false;
        }
        if (
          row.retrievalStatus === "stale" ||
          (row.expiresAt && row.expiresAt <= now) ||
          (source.effectiveUntil &&
            Date.parse(source.effectiveUntil) <= now.getTime())
        ) {
          limits.add("stale");
          return false;
        }
        if (row.retrievalStatus !== "active" || !(row.observedAt <= now)) {
          limits.add("no_match");
          return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          scopeRank(b.scope, location) - scopeRank(a.scope, location) ||
          attachmentRank(a.id, attachedIds) - attachmentRank(b.id, attachedIds),
      );

    const selected: RegisteredSource[] = [];
    for (const key of new Set(ranked.map(({ factKey }) => factKey))) {
      const group = ranked.filter((source) => source.factKey === key);
      const strongest = scopeRank(group[0]!.scope, location);
      const applicable = group.filter(
        (source) => scopeRank(source.scope, location) === strongest,
      );
      if (new Set(applicable.map(({ factVersion }) => factVersion)).size > 1) {
        limits.add("conflicting");
        continue;
      }
      selected.push(applicable[0]!);
    }
    const unique = [
      ...new Map(selected.map((source) => [source.url, source])).values(),
    ].slice(0, MAX_RESULTS);
    const sources = unique.map((source): PilotEvidenceSource => ({
      id: source.id,
      url: source.url,
      title: source.title,
      publisher: PUBLISHER,
      summary: source.summary,
      ...(source.scriptLine ? { scriptLine: source.scriptLine } : {}),
      publishedAt: source.publishedAt,
      reviewedAt: this.register.reviewedAt,
      observedAt: available.get(source.id)!.observedAt.toISOString(),
      ...(source.effectiveFrom ? { effectiveFrom: source.effectiveFrom } : {}),
      ...(source.effectiveUntil
        ? { effectiveUntil: source.effectiveUntil }
        : {}),
      scope: source.scope,
    }));
    if (
      sources.some(
        (source) =>
          location &&
          scopeRank(source.scope, location) < locationRank(location),
      )
    )
      limits.add("broader_scope");
    if (!sources.length)
      return {
        coverage: "unavailable",
        sources,
        limitations: limits.size ? [...limits] : ["no_match"],
      };
    return {
      coverage: limits.size ? "limited" : "supported",
      sources,
      limitations: [...limits],
    };
  }
}

function readWaterCycleRegister(): SourceRegister {
  return JSON.parse(
    readFileSync(
      new URL(
        "../../../../database/reference/rag02-water-cycle.json",
        import.meta.url,
      ),
      "utf8",
    ),
  ) as SourceRegister;
}

function normalizeTopic(text: string) {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
}

function containsTerm(topic: string, term: string) {
  return ` ${topic} `.includes(` ${normalizeTopic(term)} `);
}

function matchesTopic(source: RegisteredSource, topic: string) {
  return ["जल चक्र", "जलचक्र", "water cycle", ...source.topicTerms].some(
    (term) => containsTerm(topic, term),
  );
}

function outsideTopic(topic: string) {
  return [
    "भूजल स्तर",
    "भूजल का स्तर",
    "भू जल स्तर",
    "भू जल का स्तर",
    "groundwater level",
    "water table level",
    "कुएँ के लिए",
    "कुएं के लिए",
    "बारिश रिपोर्ट",
    "मौसम का पूर्वानुमान",
    "बारिश कब",
    "weather forecast",
    "rain forecast",
    "drinking water",
    "पेयजल",
    "पीने का पानी",
    "पीने योग्य",
    "प्रवेश परीक्षा",
    "प्रवेश पत्र",
    "admission notice",
    "exam deadline",
  ].some((term) => containsTerm(topic, term));
}

function scopeRank(
  scope: PilotEvidenceScope,
  location: Location | null | undefined,
) {
  if (scope.kind === "global") return 0;
  if (scope.countryCode !== location?.countryCode) return -1;
  if (scope.kind === "country") return 1;
  return location.scope !== "country" &&
    scope.regionCode === location.regionCode
    ? 2
    : -1;
}

function scopeKey(scope: PilotEvidenceScope): string {
  if (scope.kind === "global") return scope.kind;
  return scope.kind === "country"
    ? scope.countryCode
    : `${scope.countryCode}:${scope.regionCode}`;
}

function locationRank(location: Location) {
  return location.scope === "country" ? 1 : location.scope === "region" ? 2 : 3;
}

function attachmentRank(id: string, attachedIds: string[]) {
  const rank = attachedIds.indexOf(id);
  return rank < 0 ? Number.MAX_SAFE_INTEGER : rank;
}

function unavailable(limitation: Limitation): PilotEvidenceBundle {
  return { coverage: "unavailable", sources: [], limitations: [limitation] };
}
