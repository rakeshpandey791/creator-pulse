import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";
import type { IdeaGenerationProvider } from "@creator-pulse/contracts";
import { DiscoveryController } from "../apps/api/src/discovery/discovery.controller.js";
import {
  DiscoveryService,
  InMemoryDiscoveryStore,
} from "../apps/api/src/discovery/discovery.service.js";
import type { IdentityService } from "../apps/api/src/identity/identity.service.js";
import type { CreatorProfileService } from "../apps/api/src/creator/creator-profile.service.js";
import type { ContentIdea } from "../apps/api/src/research/idea-creation.service.js";
import {
  GenerationService,
  InMemoryGenerationStore,
} from "../apps/api/src/generation/generation.service.js";
import { InMemoryGenerationProvider } from "../apps/api/src/generation/in-memory-generation-provider.js";
import {
  MongoPilotEvidenceStore,
  PilotEvidenceService,
  type PilotEvidenceStore,
} from "../apps/api/src/research/pilot-evidence.service.js";

const date = new Date("2026-12-01T00:00:00.000Z");
type Register = NonNullable<
  ConstructorParameters<typeof PilotEvidenceService>[3]
>;
type SourceRow = Awaited<ReturnType<PilotEvidenceStore["sources"]>>[number];
const getRegister = (): Register =>
  JSON.parse(readFileSync("database/reference/rag02-water-cycle.json", "utf8"));

function makeIdea(title: string): ContentIdea {
  return {
    _id: "idea",
    title,
    summary: "",
    topicId: "topic",
    languageId: "hi",
    platformId: "instagram",
    nicheId: "education",
    origin: "generated_variant",
    canonicalKey: "test-idea",
    searchText: "",
    coverage: {
      sourceCount: 0,
      signalCount: 0,
      staleSourceCount: 0,
      missingEvidence: true,
      uncertainty: "unavailable",
    },
    createdAt: date,
    updatedAt: date,
  };
}

function fixture(register = getRegister()) {
  const rows = new Map(
    register.sources.map((source): [string, SourceRow] => [
      source.id,
      {
        _id: source.id,
        canonicalUrl: source.url,
        retrievalStatus: "active",
        publishedAt: new Date(source.publishedAt),
        observedAt: new Date(register.reviewedAt),
      },
    ]),
  );
  const topic = vi.fn<PilotEvidenceStore["topic"]>().mockResolvedValue(null);
  const attached = vi
    .fn<PilotEvidenceStore["attached"]>()
    .mockResolvedValue([]);
  const sources = vi
    .fn<PilotEvidenceStore["sources"]>()
    .mockImplementation(async (ids) => ids.flatMap((id) => rows.get(id) ?? []));
  const profiles = {
    get: vi.fn<CreatorProfileService["get"]>().mockResolvedValue(null),
  };
  const service = new PilotEvidenceService(
    new Set(["pilot"]),
    profiles,
    { topic, attached, sources },
    register,
  );
  return {
    rows,
    ids: register.sources.map(({ id }) => id),
    service,
    topic,
    attached,
    sources,
    profiles,
  };
}

describe("RAG-02 evidence retrieval", () => {
  it.each([
    ["धूप में रखा पानी धीरे-धीरे कहाँ जाता है?", [0]],
    ["बादल बनने और बारिश होने में क्या फर्क है?", [1]],
    ["बारिश का पानी ज़मीन पर गिरने के बाद कहाँ जाता है?", [2, 3]],
    ["ज़मीन के नीचे पानी कैसे चलता है?", [4]],
  ] as const)(
    "matches the audited question %s without attached evidence",
    async (query, sourceIndexes) => {
      const f = fixture();
      const result = await f.service.forIdea("pilot", makeIdea(query), date);
      expect(result?.coverage).toBe("supported");
      expect(result?.sources.map(({ id }) => id)).toEqual(
        sourceIndexes.map((index) => f.ids[index]),
      );
      expect(
        result?.sources.every(
          (source) =>
            source.url.startsWith("https://www.usgs.gov/") &&
            !!source.summary &&
            !!source.publishedAt &&
            !!source.observedAt,
        ),
      ).toBe(true);
      expect(result?.limitations).toEqual([]);
    },
  );

  it.each([
    "आज मेरे जिले का भूजल स्तर कितना है?",
    "पिछले साल की बारिश रिपोर्ट से आज का भूजल स्तर बता सकते हैं?",
    "दो रिपोर्ट एक ही कुएँ और तारीख के लिए अलग-अलग स्तर बताती हैं। कौन-सा सही है?",
    "आज बारिश कब होगी?",
    "बाइनरी सर्च कैसे काम करती है?",
  ])("withholds sources for %s", async (query) => {
    const f = fixture();
    const result = await f.service.forIdea("pilot", makeIdea(query), date);
    expect(result).toMatchObject({ coverage: "unavailable", sources: [] });
    expect(f.sources).not.toHaveBeenCalled();
  });

  it("uses the canonical topic, prioritizes admissible ranked attachments, and limits source count", async () => {
    const f = fixture();
    f.topic.mockResolvedValue({ canonicalTitle: "जल चक्र", aliases: [] });
    f.attached.mockResolvedValue(["unapproved", f.ids[4]!, f.ids[4]!]);
    const result = await f.service.forIdea(
      "pilot",
      makeIdea("एक आसान उदाहरण"),
      date,
    );
    expect(result?.sources.map(({ id }) => id)).toEqual([
      f.ids[4],
      f.ids[0],
      f.ids[1],
    ]);
    expect(f.sources).toHaveBeenCalledWith(f.ids);
    expect(f.attached).toHaveBeenCalledWith("idea", f.ids);
  });

  it("distinguishes stale, unapproved, and missing sources from retained evidence", async () => {
    const f = fixture();
    const idea = makeIdea("बारिश का पानी");
    f.rows.get(f.ids[2]!)!.expiresAt = date;
    const expired = await f.service.forIdea("pilot", idea, date);
    expect(expired?.coverage).toBe("limited");
    expect(expired?.sources.map(({ id }) => id)).toEqual([f.ids[3]]);
    expect(expired?.limitations).toEqual(["stale"]);
    f.rows.get(f.ids[3]!)!.canonicalUrl = "https://example.com/unapproved";
    const missing = await f.service.forIdea("pilot", idea, date);
    expect(missing).toEqual({
      coverage: "unavailable",
      sources: [],
      limitations: ["stale", "no_match"],
    });
  });

  it("withholds conflicting values and respects an explicit, dated correction", async () => {
    const register = getRegister();
    const old = register.sources[0]!;
    const correction = {
      ...old,
      id: "newer",
      url: "https://www.usgs.gov/reviewed-correction",
      publishedAt: "2026-01-01T00:00:00.000Z",
      factVersion: "synthetic-corrected-value",
      topicTerms: ["वाष्प में बदलाव"],
    };
    const idea = makeIdea("वाष्पीकरण");
    const conflicting = fixture({
      ...register,
      sources: [...register.sources, correction],
    });
    expect(await conflicting.service.forIdea("pilot", idea, date)).toEqual({
      coverage: "unavailable",
      sources: [],
      limitations: ["conflicting"],
    });
    const resolved = fixture({
      ...register,
      sources: [...register.sources, { ...correction, supersedes: old.id }],
    });
    expect(
      (await resolved.service.forIdea("pilot", idea, date))?.sources.map(
        ({ id }) => id,
      ),
    ).toEqual(["newer"]);
    resolved.rows.get("newer")!.retrievalStatus = "stale";
    expect(await resolved.service.forIdea("pilot", idea, date)).toEqual({
      coverage: "unavailable",
      sources: [],
      limitations: ["stale"],
    });
  });

  it("applies a correction only once its effective window begins", async () => {
    const register = getRegister();
    const old = register.sources[0]!;
    register.sources.push({
      ...old,
      id: "scheduled",
      url: "https://www.usgs.gov/scheduled-pilot-correction",
      publishedAt: "2026-11-30T00:00:00.000Z",
      factVersion: "scheduled-correction",
      effectiveFrom: "2026-12-02T00:00:00.000Z",
      effectiveUntil: "2026-12-03T00:00:00.000Z",
      supersedes: old.id,
    });
    const f = fixture(register);
    const idea = makeIdea("वाष्पीकरण");
    expect((await f.service.forIdea("pilot", idea, date))?.sources[0]?.id).toBe(
      old.id,
    );
    expect(
      (await f.service.forIdea("pilot", idea, new Date("2026-12-02")))
        ?.sources[0],
    ).toMatchObject({
      id: "scheduled",
      effectiveFrom: "2026-12-02T00:00:00.000Z",
    });
    expect(
      await f.service.forIdea("pilot", idea, new Date("2026-12-03")),
    ).toMatchObject({
      sources: [],
      limitations: ["stale"],
    });
  });

  it("uses only consented geography and omits the creator's location from the bundle", async () => {
    const f = fixture();
    const profile = {
      location: {
        countryCode: "IN",
        regionCode: "IN-BR",
        city: "Patna",
        scope: "city",
        source: "manual",
      },
      locationConsent: "declined",
    } as const;
    type Profile = NonNullable<
      Awaited<ReturnType<CreatorProfileService["get"]>>
    >;
    f.profiles.get.mockResolvedValue(profile as unknown as Profile);
    const idea = makeIdea("वाष्पीकरण");
    expect((await f.service.forIdea("pilot", idea, date))?.coverage).toBe(
      "supported",
    );
    f.profiles.get.mockResolvedValue({
      ...profile,
      locationConsent: "manual",
    } as unknown as Profile);
    const result = await f.service.forIdea("pilot", idea, date);
    expect(result).toMatchObject({
      coverage: "limited",
      sources: [{ scope: { kind: "global" } }],
      limitations: ["broader_scope"],
    });
    expect(JSON.stringify(result)).not.toMatch(/Patna|IN-BR/);
  });

  it("skips all reads for nonmembers or ideas owned by another creator", async () => {
    const f = fixture();
    const idea = makeIdea("जल चक्र");
    expect(await f.service.forIdea("outside", idea, date)).toBeUndefined();
    expect(
      await f.service.forIdea(
        "pilot",
        { ...idea, creatorId: "someone-else" },
        date,
      ),
    ).toBeUndefined();
    expect(f.profiles.get).not.toHaveBeenCalled();
    expect(f.topic).not.toHaveBeenCalled();
    expect(f.attached).not.toHaveBeenCalled();
    expect(f.sources).not.toHaveBeenCalled();
  });

  it("adds the pilot bundle only to the authenticated allowlisted idea-detail route and degrades on outage", async () => {
    const f = fixture();
    const store = new InMemoryDiscoveryStore();
    const idea = makeIdea("वाष्पीकरण");
    store.ideas.set(idea._id, idea);
    const discovery = new DiscoveryService(
      store,
      f.profiles as unknown as CreatorProfileService,
      undefined,
      undefined,
      f.service,
    );
    const identity = {
      authenticate: vi.fn(async (token: string) => {
        if (!token) throw Error("authentication required");
        return { id: token };
      }),
    };
    const controller = new DiscoveryController(
      discovery,
      identity as unknown as IdentityService,
    );
    await expect(controller.detail(idea._id)).rejects.toThrow(
      "authentication required",
    );
    expect(
      await controller.detail(idea._id, "Bearer other"),
    ).not.toHaveProperty("pilotEvidence");
    expect(
      (await controller.detail(idea._id, "Bearer pilot")).pilotEvidence
        ?.coverage,
    ).toBe("supported");
    f.sources.mockRejectedValueOnce(Error("database outage"));
    expect(await controller.detail(idea._id, "Bearer pilot")).toMatchObject({
      title: idea.title,
      evidence: [],
      pilotEvidence: {
        coverage: "unavailable",
        sources: [],
        limitations: ["source_outage"],
      },
    });
  });

  it.each(["वाष्पीकरण", "evaporation"])(
    "rehearses the %s Explore-to-Script handoff with a source that expires",
    async (query) => {
      const f = fixture();
      const store = new InMemoryDiscoveryStore();
      const { languageId, platformId, nicheId } = makeIdea(query);
      const ideaGeneration: IdeaGenerationProvider = {
        name: "groq",
        generateIdeas: async () => ({
          ideas: [
            {
              title: "धूप में रखा पानी कहाँ जाता है?",
              summary: "दो कटोरियों से वाष्पीकरण दिखाएँ।",
              audienceAngle: "स्कूल के विद्यार्थी",
              recommendedAction: "धूप और छाँव में एक-एक कटोरी रखें।",
            },
          ],
          telemetry: {
            provider: "groq",
            model: "fixture",
            outcome: "success",
            durationMs: 0,
          },
        }),
      };
      const discovery = new DiscoveryService(
        store,
        f.profiles as unknown as CreatorProfileService,
        undefined,
        ideaGeneration,
        f.service,
      );
      const request = { query, languageId, platformId, nicheId, limit: 5 };
      const { items } = await discovery.search(request, "pilot");
      const card = items[0]!;
      expect((await discovery.search(request, "pilot")).items[0]?.id).toBe(
        card.id,
      );
      expect(card.coverage).toMatchObject({ sourceCount: 0, signalCount: 0 });
      expect(f.sources).not.toHaveBeenCalled();

      await expect(discovery.detail(card.id, "other")).rejects.toMatchObject({
        status: 404,
      });
      const detail = await discovery.detail(card.id, "pilot");
      expect(detail.title).toBe(card.title);
      expect(detail.pilotEvidence).toMatchObject({
        coverage: "supported",
        sources: [{ id: f.ids[0], scope: { kind: "global" } }],
      });

      const generationStore = new InMemoryGenerationStore(undefined, store);
      const provider = new InMemoryGenerationProvider();
      const propose = vi.spyOn(provider, "proposePilotDraft");
      const generation = new GenerationService(
        generationStore,
        { enqueue: async () => {} },
        provider,
        () => date,
        undefined,
        undefined,
        f.service,
      );
      const script = {
        language: "hi",
        platform: platformId,
        durationSeconds: 30,
        outputs: ["hooks", "script", "cta"],
        tone: "friendly",
      };
      const first = await generation.start(
        "pilot",
        card.id,
        script,
        "fresh-source",
      );
      await generation.process({ operationId: first.operationId });
      expect(
        await generation.getStatus("pilot", first.operationId),
      ).toMatchObject({
        status: "succeeded",
        ideaId: card.id,
        groundedAngle: { sourceRefs: [f.ids[0]] },
      });
      const balance = generationStore.balances.get("pilot");

      f.rows.get(f.ids[0]!)!.expiresAt = date;
      const expired = await generation.start(
        "pilot",
        card.id,
        script,
        "expired-source",
      );
      await generation.process({ operationId: expired.operationId });
      const status = await generation.getStatus("pilot", expired.operationId);
      expect(status).toMatchObject({
        status: "failed",
        ideaId: card.id,
        error: { code: "PILOT_EVIDENCE_UNAVAILABLE" },
      });
      expect(propose).toHaveBeenCalledTimes(1);
      expect(generationStore.balances.get("pilot")).toBe(balance);
      expect((await generation.latest("pilot", card.id))?.operationId).toBe(
        first.operationId,
      );
    },
  );

  it("bounds Mongo reads by reviewed IDs and projects only required fields", async () => {
    const cursor = {
      sort: vi.fn(),
      limit: vi.fn(),
      maxTimeMS: vi.fn(),
      project: vi.fn(),
      toArray: vi.fn().mockResolvedValue([]),
    };
    cursor.sort.mockReturnValue(cursor);
    cursor.limit.mockReturnValue(cursor);
    cursor.maxTimeMS.mockReturnValue(cursor);
    cursor.project.mockReturnValue(cursor);
    const find = vi.fn().mockReturnValue(cursor);
    const collection = vi.fn().mockReturnValue({ find });
    const store = new MongoPilotEvidenceStore({
      collection,
    } as unknown as ConstructorParameters<typeof MongoPilotEvidenceStore>[0]);
    await store.attached("idea", ["admitted"]);
    await store.sources(["admitted"]);
    expect(collection.mock.calls).toEqual([
      ["idea_evidence"],
      ["source_documents"],
    ]);
    expect(find.mock.calls).toEqual([
      [{ ideaId: "idea", sourceDocumentId: { $in: ["admitted"] } }],
      [{ _id: { $in: ["admitted"] } }],
    ]);
    expect(cursor.limit.mock.calls).toEqual([[20], [20]]);
    expect(cursor.maxTimeMS.mock.calls).toEqual([[750], [750]]);
    expect(cursor.project.mock.calls[1]?.[0]).not.toHaveProperty("rawContent");
  });

  it("seeds only reviewed provenance and preserves existing source status across reruns", () => {
    const register = getRegister();
    const legacy = {
      _id: register.sources[0]!.id,
      canonicalUrl: register.sources[0]!.url,
      retrievalStatus: "blocked",
    };
    const rows = new Map([[legacy._id, legacy]]);
    const indexes = new Map<string, Record<string, number>>([
      ["legacy-multikey", { languageIds: 1, nicheIds: 1, updatedAt: -1 }],
      ["canonicalKey_1", { canonicalKey: 1 }],
    ]);
    const code = readFileSync(
      "database/migrations/011_rag02_sources.js",
      "utf8",
    );
    const context = {
      require: () => ({ readFileSync }),
      db: {
        content_topics: {
          createIndex: (key: Record<string, number>) => {
            const name = Object.entries(key)
              .map(([field, direction]) => `${field}_${direction}`)
              .join("_");
            indexes.set(name, key);
          },
          getIndexes: () => [...indexes].map(([name, key]) => ({ name, key })),
          dropIndex: (name: string) => indexes.delete(name),
        },
        source_documents: {
          findOne: (filter: {
            $or: [{ _id: string }, { canonicalUrl: string }];
          }) =>
            [...rows.values()].find(
              (r) =>
                r._id === filter.$or[0]._id ||
                r.canonicalUrl === filter.$or[1].canonicalUrl,
            ),
          updateOne: (
            { _id }: { _id: string },
            update: { $setOnInsert: Omit<typeof legacy, "_id"> },
          ) => {
            if (!rows.has(_id)) rows.set(_id, { _id, ...update.$setOnInsert });
          },
        },
      },
    };
    runInNewContext(code, context);
    runInNewContext(code, context);
    expect(rows.size).toBe(5);
    expect(rows.get(legacy._id)).toEqual(legacy);
    expect([...rows.values()].every((row) => !("summary" in row))).toBe(true);
    expect([...indexes.keys()]).toEqual([
      "canonicalKey_1",
      "languageIds_1_updatedAt_-1",
      "nicheIds_1_updatedAt_-1",
    ]);
  });
});
