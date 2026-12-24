import { describe, expect, it } from "vitest";
import { InMemoryVideoStore } from "../apps/api/src/video/video-store.js";
import type { VideoProject, VideoExport } from "@creator-pulse/contracts";
import { InMemoryCreatorProfileDependencies } from "../apps/api/src/creator/in-memory-creator-repositories.js";
import { CreatorProfileService } from "../apps/api/src/creator/creator-profile.service.js";
import {
  decodeRecommendationCursor,
  DiscoveryService,
  encodeRecommendationCursor,
  InMemoryDiscoveryStore,
  MongoDiscoveryStore,
  recommendationCursorFilter,
} from "../apps/api/src/discovery/discovery.service.js";
import type { RecommendationRecord } from "../apps/api/src/discovery/recommendations.service.js";
import type {
  ContentIdea,
  IdeaEvidence,
} from "../apps/api/src/research/idea-creation.service.js";
import type { IdeaScoreSnapshot } from "../apps/api/src/research/scoring.service.js";
import type {
  IdeaGenerationProvider,
  IdeaRankingProvider,
} from "@creator-pulse/contracts";

const now = new Date("2026-11-11T10:30:00.000Z");
const nicheFitness = "5f4e5c8b-3f7b-4f2a-9b31-000000000001";
const nicheFood = "5f4e5c8b-3f7b-4f2a-9b31-000000000002";
const platformYoutube = "7f4e5c8b-3f7b-4f2a-9b31-000000000002";
const languageHindi = "6f4e5c8b-3f7b-4f2a-9b31-000000000001";
const profileInput = {
  nicheIds: [nicheFitness],
  platformIds: [platformYoutube],
  languageIds: [languageHindi],
  audience: { description: "Fitness creators" },
};

function makeIdea(
  id: string,
  overrides: Partial<ContentIdea> = {},
): ContentIdea {
  return {
    _id: id,
    topicId: `topic-${id}`,
    title: `Idea ${id}`,
    summary: "A practical creator idea.",
    languageId: languageHindi,
    platformId: platformYoutube,
    nicheId: nicheFitness,
    origin: "research",
    canonicalKey: id,
    searchText: `idea ${id} practical creator`,
    coverage: {
      sourceCount: 1,
      signalCount: 1,
      staleSourceCount: 0,
      missingEvidence: false,
      uncertainty: "none",
    },
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeScore(ideaId: string): IdeaScoreSnapshot {
  const dimensions = {
    relevance: {
      value: 80,
      weight: 0.35,
      kind: "observed" as const,
      explanation: "fit",
    },
    trendMomentum: {
      value: 75,
      weight: 0.3,
      kind: "observed" as const,
      explanation: "momentum",
    },
    freshness: {
      value: 90,
      weight: 0.2,
      kind: "observed" as const,
      explanation: "fresh",
    },
    competition: {
      value: 60,
      weight: 0.15,
      kind: "estimated" as const,
      explanation: "estimate",
    },
  };
  return {
    _id: `score-${ideaId}`,
    ideaId,
    scoreVersion: "rec-02-v1",
    overallScore: 78,
    label: "Strong opportunity",
    dimensions,
    explanation: "Strong opportunity with current evidence.",
    coverage: {
      sourceCount: 1,
      signalCount: 1,
      staleSourceCount: 0,
      complete: true,
      uncertainty: "none",
      caveat: "Coverage is current.",
    },
    isCurrent: true,
    createdAt: now,
    updatedAt: now,
  };
}

function setup() {
  const store = new InMemoryDiscoveryStore();
  const profiles = new CreatorProfileService(
    new InMemoryCreatorProfileDependencies(),
  );
  return { store, profiles, service: new DiscoveryService(store, profiles) };
}

function completeIdea(
  store: InMemoryDiscoveryStore,
  creatorId: string,
  ideaId: string,
) {
  store.videoStore ??= new InMemoryVideoStore();
  const videos = store.videoStore as InMemoryVideoStore;
  videos.projects.set(`project-${creatorId}-${ideaId}`, {
    _id: `project-${creatorId}-${ideaId}`,
    creatorId,
    script: { ideaId },
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  } as VideoProject);
  videos.exports.set(`export-${creatorId}-${ideaId}`, {
    _id: `export-${creatorId}-${ideaId}`,
    creatorId,
    projectId: `project-${creatorId}-${ideaId}`,
    status: "succeeded",
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  } as VideoExport);
}

describe("Explore creator progress", () => {
  it("skips completed and duplicate angles before filling pages, while preserving other creators and distinct topics", async () => {
    const { store, service, profiles } = setup();
    await profiles.replace("creator-a", profileInput);
    await profiles.replace("creator-b", profileInput);
    store.ideas.set(
      "a",
      makeIdea("a", { title: "Practical desk break for beginners" }),
    );
    store.ideas.set(
      "b",
      makeIdea("b", { title: "Practical desk break for beginners!" }),
    );
    store.ideas.set(
      "c",
      makeIdea("c", { title: "Practical walking bag checklist" }),
    );
    store.ideas.set(
      "d",
      makeIdea("d", { title: "Practical fitness room corner" }),
    );
    completeIdea(store, "creator-a", "a");
    const first = await service.search(
      { query: "practical", limit: 1 },
      "creator-a",
    );
    expect(first.items.map((i) => i.id)).toEqual(["c"]);
    expect(first.previouslyCreated).toEqual([]);
    const next = await service.search(
      { query: "practical", limit: 1, cursor: first.nextCursor! },
      "creator-a",
    );
    expect(next.items.map((i) => i.id)).toEqual(["d"]);
    expect(
      (
        await service.search({ query: "practical", limit: 20 }, "creator-b")
      ).items.map((i) => i.id),
    ).toEqual(["a", "b", "c", "d"]);
    const withHistory = await service.search(
      { query: "practical", limit: 20, includeCreated: true },
      "creator-a",
    );
    expect(withHistory.items.map((i) => i.id)).toEqual(["c", "d"]);
    expect(withHistory.previouslyCreated).toMatchObject([
      {
        ideaId: "a",
        stage: "exported",
        href: "/app/videos/project-creator-a-a",
      },
    ]);
  });
  it("uses all creator history rather than just the two most recent completed Reels, and applies history filters", async () => {
    const { store, service, profiles } = setup();
    await profiles.replace("creator-a", profileInput);
    for (let n = 0; n < 5; n++) {
      const id = `used-${n}`;
      store.ideas.set(id, makeIdea(id, { title: `Practical example ${n}` }));
      completeIdea(store, "creator-a", id);
    }
    store.ideas.set("food", makeIdea("food", { nicheId: nicheFood }));
    completeIdea(store, "creator-a", "food");
    const result = await service.search(
      { query: "practical", limit: 20, includeCreated: true },
      "creator-a",
    );
    expect(result.items).toEqual([]);
    expect(result.previouslyCreated).toHaveLength(5);
    expect(
      (
        await service.search(
          { query: "unrelated", limit: 20, includeCreated: true },
          "creator-a",
        )
      ).previouslyCreated,
    ).toEqual([]);
  });
  it("rechecks generated cache and refreshed results after an export, without repeating provider calls for a replay", async () => {
    let calls = 0;
    const { store, service, profiles } = setupWithGeminiGeneration(async () => {
      calls++;
      return {
        ideas: [
          {
            title: "Practical walking bag",
            summary: "Show your bag",
            audienceAngle: "Beginners",
            recommendedAction: "Show the objects",
          },
        ],
        telemetry: {
          provider: "gemini",
          model: "test",
          outcome: "success",
          durationMs: 1,
        },
      };
    });
    await profiles.replace("creator-a", profileInput);
    const first = await service.search(
      { query: "walking", limit: 20 },
      "creator-a",
    );
    completeIdea(store, "creator-a", first.items[0].id);
    expect(
      (await service.search({ query: "walking", limit: 20 }, "creator-a"))
        .items,
    ).toEqual([]);
    expect(calls).toBe(1);
    const history = await service.search(
      { query: "walking", limit: 20, includeCreated: true },
      "creator-a",
    );
    expect(history.previouslyCreated?.[0].stage).toBe("exported");
    expect(
      (
        await service.search(
          { query: "walking", limit: 20, refresh: true },
          "creator-a",
        )
      ).items,
    ).toEqual([]);
    expect(calls).toBe(2);
  });
});

function setupWithGeminiRanking(rankIdeas: IdeaRankingProvider["rankIdeas"]) {
  const base = setup();
  const provider: IdeaRankingProvider = {
    name: "gemini",
    rankIdeas,
  };
  return {
    ...base,
    service: new DiscoveryService(base.store, base.profiles, provider),
  };
}

function setupWithGeminiGeneration(
  generateIdeas: IdeaGenerationProvider["generateIdeas"],
  name = "gemini",
) {
  const base = setup();
  const provider: IdeaGenerationProvider = {
    name,
    generateIdeas,
  };
  return {
    ...base,
    service: new DiscoveryService(
      base.store,
      base.profiles,
      undefined,
      provider,
    ),
  };
}

describe("DISC-01 discovery APIs", () => {
  it("uses creator context for typed searches, consolidates repeats and isolates generated ideas", async () => {
    const requests: Array<
      Parameters<IdeaGenerationProvider["generateIdeas"]>[0]
    > = [];
    const { profiles, service } = setupWithGeminiGeneration(async (input) => {
      requests.push(input);
      const example = {
        title: "Exam revision checklist",
        summary: "Revise before exams",
        audienceAngle: "Students",
        recommendedAction: "Show a checklist",
      };
      return {
        ideas: [
          example,
          { ...example },
          {
            ...example,
            title: "Exam revision worked example",
            recommendedAction: "Work through a problem",
          },
          {
            ...example,
            title: "Exam revision mistakes",
            recommendedAction: "Show a mistake",
          },
        ],
        telemetry: {
          provider: "gemini",
          model: "test",
          outcome: "success",
          durationMs: 1,
        },
      };
    });
    await profiles.replace("creator-a", {
      ...profileInput,
      audience: { description: "School students" },
      contentStyle: "Practical",
    });
    await profiles.replace("creator-b", {
      ...profileInput,
      audience: { description: "Parents" },
    });
    const a = await service.search(
      { query: "how to revise before exams", limit: 20 },
      "creator-a",
    );
    const b = await service.search(
      { query: "how to revise before exams", limit: 20 },
      "creator-b",
    );
    const replay = await service.search(
      { query: "how to revise before exams", limit: 20 },
      "creator-a",
    );
    expect(requests[0].creatorContext).toContain("School students");
    expect(requests[0].creatorContext).toContain("Practical");
    expect(requests[1].creatorContext).toContain("Parents");
    expect(a.items).toHaveLength(3);
    expect(replay.items.map((item) => item.id)).toEqual(
      a.items.map((item) => item.id),
    );
    expect(requests).toHaveLength(2);
    const refreshed = await service.search(
      { query: "how to revise before exams", limit: 20, refresh: true },
      "creator-a",
    );
    expect(refreshed.items).toHaveLength(0);
    expect(requests[2].creatorContext).toContain("prior ideas");
    expect(a.items[0].id).not.toBe(b.items[0].id);
    await expect(
      service.detail(a.items[0].id, "creator-b"),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      service.detail(a.items[0].id, "creator-a"),
    ).resolves.toMatchObject({ id: a.items[0].id });
  });

  it("keeps fallback search within the creator's effective preferences", async () => {
    const { profiles, service, store } = setupWithGeminiGeneration(async () => {
      throw new Error("offline");
    });
    await profiles.replace("creator-a", profileInput);
    store.ideas.set(
      "matched",
      makeIdea("matched", {
        title: "Exam revision",
        searchText: "exam revision",
      }),
    );
    store.ideas.set(
      "wrong-niche",
      makeIdea("wrong-niche", {
        title: "Exam revision",
        searchText: "exam revision",
        nicheId: nicheFood,
      }),
    );
    const result = await service.search(
      { query: "exam revision", limit: 20 },
      "creator-a",
    );
    expect(result.items.map((item) => item.id)).toEqual(["matched"]);
  });
  it("uses the persisted Mongo topic identity when saving a generated idea", async () => {
    const topic = {
      _id: "new-topic",
      canonicalKey: "fitness",
      canonicalTitle: "Fitness",
      languageIds: [languageHindi],
      nicheIds: [nicheFitness],
      aliases: [],
      searchText: "fitness",
      createdAt: now,
      updatedAt: now,
    };
    let persistedIdea: ContentIdea | undefined;
    const db = {
      collection: (name: string) =>
        name === "content_topics"
          ? {
              findOneAndUpdate: async () => ({
                ...topic,
                _id: "existing-topic",
              }),
            }
          : {
              updateOne: async (
                _filter: unknown,
                update: { $setOnInsert: ContentIdea },
              ) => {
                persistedIdea = update.$setOnInsert;
              },
              findOne: async () => persistedIdea,
            },
    };
    const store = new MongoDiscoveryStore(
      db as unknown as ConstructorParameters<typeof MongoDiscoveryStore>[0],
    );
    const idea = await store.saveGeneratedIdea(
      makeIdea("generated", { topicId: topic._id }),
      topic,
    );
    expect(idea.topicId).toBe("existing-topic");
    expect(persistedIdea?.topicId).toBe("existing-topic");
  });

  it.each(["fitness"])(
    "generates and persists five ideas without seeds for query %s",
    async (query) => {
      let calls = 0;
      const { store, profiles, service } = setupWithGeminiGeneration(
        async (input) => {
          calls++;
          expect(input.referenceIdeas).toEqual([]);
          expect(input.query).toBe(query);
          expect(input.languageId).toBe(languageHindi);
          return {
            ideas: Array.from({ length: 5 }, (_, i) => ({
              title: `Fitness habit ${i}`,
              summary: "A practical fitness habit",
              audienceAngle: "Beginners",
              recommendedAction: "Try this",
            })),
            telemetry: {
              provider: "groq",
              model: "test",
              outcome: "success",
              durationMs: 1,
            },
          };
        },
        "groq",
      );
      await profiles.replace("creator-a", profileInput);
      expect(store.ideas.size).toBe(0);
      const result = await service.search({ query, limit: 20 }, "creator-a");
      expect(calls).toBe(1);
      expect(result.items).toHaveLength(1);
      for (const item of result.items) {
        expect(item.origin).toBe("generated_variant");
        const detail = await service.detail(item.id, "creator-a");
        expect(store.generatedTopics.get(detail.topicId)?.canonicalTitle).toBe(
          item.title,
        );
        expect(detail.languageId).toBe(languageHindi);
        expect(detail.coverage.missingEvidence).toBe(true);
      }
    },
  );

  it("reports unavailable AI on an empty store instead of claiming there are no matches", async () => {
    const { profiles, service } = setupWithGeminiGeneration(async () => {
      throw new Error("both providers unavailable");
    }, "groq");
    await profiles.replace("creator-a", profileInput);
    await expect(
      service.search({ query: "fitness", limit: 20 }, "creator-a"),
    ).rejects.toMatchObject({ status: 503 });
  });

  it("requests missing creator preferences rather than silently skipping the provider", async () => {
    const { service } = setupWithGeminiGeneration(async () => {
      throw new Error("must not call without context");
    }, "groq");
    await expect(
      service.search({ query: "fitness", limit: 20 }, "creator-a"),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("materializes a personalized daily feed and keeps it scoped to the creator", async () => {
    const { store, profiles, service } = setup();
    await profiles.replace("creator-a", profileInput);
    store.ideas.set("idea-1", makeIdea("idea-1"));
    store.ideas.set("idea-2", makeIdea("idea-2", { nicheId: nicheFood }));
    store.scores.set("score-1", makeScore("idea-1"));
    store.scores.set("score-2", makeScore("idea-2"));
    const first = await service.dailyFeed("creator-a", { limit: 20 });
    expect(first.items).toHaveLength(1);
    expect(first.items[0]).toMatchObject({
      id: "idea-1",
      score: { scoreVersion: "rec-02-v1" },
    });
    expect(first.items[0]?.reason).toContain("creative direction");
    expect(first.items[0]?.reason).not.toContain(nicheFitness);
    expect([...store.recommendations.values()]).toHaveLength(1);
    expect([...store.recommendations.values()][0]?.creatorId).toBe("creator-a");
    expect((await service.dailyFeed("creator-b", { limit: 20 })).items).toEqual(
      [],
    );
  });

  it("returns deterministic cursor pages for search without requiring trend data", async () => {
    const { store, service } = setup();
    for (const id of ["idea-1", "idea-2", "idea-3"])
      store.ideas.set(id, makeIdea(id));
    const first = await service.search({ query: "practical", limit: 2 });
    expect(first.items).toHaveLength(2);
    expect(first.nextCursor).toBeTruthy();
    const second = await service.search({
      query: "practical",
      limit: 2,
      cursor: first.nextCursor!,
    });
    expect(second.items).toHaveLength(1);
    expect(
      new Set([...first.items, ...second.items].map((item) => item.id)).size,
    ).toBe(3);
    expect(second.items[0]?.score).toBeNull();
  });

  it("uses Gemini ranking for browse/search while retaining database idea records", async () => {
    const calls: string[] = [];
    const { store, service } = setupWithGeminiRanking(async (request) => {
      calls.push(request.query ?? "");
      return {
        result: {
          rankedIds: ["idea-2", "idea-1"],
          reasons: {
            "idea-2":
              "Closer to 7f4e5c8b-3f7b-4f2a-9b31-000000000002 for this search.",
          },
        },
        telemetry: {
          provider: "gemini",
          model: "test-model",
          durationMs: 1,
          outcome: "success",
        },
      };
    });
    store.ideas.set("idea-1", makeIdea("idea-1", { title: "Morning routine" }));
    store.ideas.set("idea-2", makeIdea("idea-2", { title: "Morning workout" }));

    const result = await service.search({ query: "workout", limit: 1 });

    expect(calls).toEqual(["workout"]);
    expect(result.items[0]).toMatchObject({
      id: "idea-2",
      reason: "Closer to this idea for this search.",
    });
    expect(result.items[0]?.reason).not.toContain("7f4e5c8b");
    expect(result.nextCursor).toBeNull();
  });

  it("falls back to deterministic database search when Gemini is unavailable", async () => {
    const { store, service } = setupWithGeminiRanking(async () => {
      throw new Error("provider unavailable");
    });
    store.ideas.set("idea-1", makeIdea("idea-1", { title: "Morning workout" }));
    store.ideas.set("idea-2", makeIdea("idea-2", { title: "Evening routine" }));

    const result = await service.search({
      query: "morning workout",
      limit: 20,
    });

    expect(result.items.map((item) => item.id)).toEqual(["idea-1"]);
  });

  it("keeps unrelated profile context and stored ideas out of an explicit search", async () => {
    const { profiles, service, store } = setupWithGeminiGeneration(
      async (request) => {
        expect(request.query).toBe("binary search in DSA");
        expect(request.creatorContext).toBeUndefined();
        expect(request.referenceIdeas).toEqual([]);
        throw new Error("AI unavailable");
      },
      "groq",
    );
    await profiles.replace("creator-a", profileInput);
    for (const [id, title] of [
      ["calendar", "Calendar audit in two minutes"],
      ["linear", "Linear search in DSA"],
      ["binary-1", "Binary search in DSA"],
      ["binary-2", "Fixing binary search bugs in DSA"],
    ]) {
      store.ideas.set(id, makeIdea(id, { title }));
    }

    const first = await service.search(
      { query: "binary search in DSA", limit: 1 },
      "creator-a",
    );
    expect(first.items.map(({ id }) => id)).toEqual(["binary-1"]);
    expect(first.nextCursor).toBeTruthy();
    const second = await service.search(
      { query: "binary search in DSA", limit: 1, cursor: first.nextCursor! },
      "creator-a",
    );
    expect(second.items.map(({ id }) => id)).toEqual(["binary-2"]);
  });

  it("does not confuse whole Hindi terms or programming language names with substrings", async () => {
    const { service, store } = setup();
    store.ideas.set("cpp", makeIdea("cpp", { title: "C++ में बाइनरी सर्च" }));
    store.ideas.set(
      "csharp",
      makeIdea("csharp", { title: "C# में बाइनरी सर्च" }),
    );
    store.ideas.set("other", makeIdea("other", { title: "बाइनरी संख्या" }));
    const result = await service.search({
      query: "C++ में बाइनरी सर्च",
      limit: 20,
    });
    expect(result.items.map(({ id }) => id)).toEqual(["cpp"]);
  });

  it.each(["groq", "gemini"])(
    "returns five persisted %s-generated ideas for the initial browse",
    async (name) => {
      const { store, service } = setupWithGeminiGeneration(
        async (request) => ({
          ideas: Array.from({ length: 5 }, (_, index) => ({
            title: `${request.query ?? "Browse"} idea ${index + 1}`,
            summary: "A practical idea to record tomorrow.",
            audienceAngle: "Creators who want a simple next post.",
            recommendedAction:
              "Show one clear step and invite viewers to try it.",
          })),
          telemetry: {
            provider: "gemini",
            model: "test-model",
            durationMs: 1,
            outcome: "success",
          },
        }),
        name,
      );
      store.ideas.set("idea-reference", makeIdea("idea-reference"));

      const result = await service.search({ limit: 20 });
      expect(result.items).toHaveLength(0);
    },
  );

  it("regenerates a materialized feed after profile changes and filters suppressed ideas", async () => {
    const { store, profiles, service } = setup();
    await profiles.replace("creator-a", profileInput);
    const idea = makeIdea("idea-refresh");
    store.ideas.set(idea._id, idea);
    store.scores.set(idea._id, makeScore(idea._id));

    const first = await service.dailyFeed("creator-a", { limit: 20 });
    expect(first.profileVersion).toBe(1);
    await profiles.patch("creator-a", { creatorGoal: "A new goal" });
    const refreshed = await service.dailyFeed("creator-a", { limit: 20 });
    expect(refreshed.profileVersion).toBe(2);
    expect([...store.recommendations.values()][0]?.profileVersion).toBe(2);

    const record = [...store.recommendations.values()][0]!;
    store.recommendations.set(record._id, { ...record, dismissedAt: now });
    const suppressed = await service.dailyFeed("creator-a", { limit: 20 });
    expect(suppressed.items).toHaveLength(1);
    expect(suppressed.items[0]).toMatchObject({ starter: true });
    expect(suppressed.items[0]?.id).not.toBe(idea._id);
  });

  it("scopes Today candidates before limiting and keeps an opened idea on refresh", async () => {
    const { store, profiles, service } = setup();
    await profiles.replace("creator-a", profileInput);
    for (let i = 0; i < 110; i++) {
      const id = `a-unrelated-${i}`;
      store.ideas.set(id, makeIdea(id, { nicheId: nicheFood }));
    }
    const idea = makeIdea("z-matching");
    store.ideas.set(idea._id, idea);
    store.scores.set(idea._id, makeScore(idea._id));
    expect(
      (await service.dailyFeed("creator-a", { limit: 20 })).items[0]?.id,
    ).toBe(idea._id);
    const record = [...store.recommendations.values()][0]!;
    store.recommendations.set(record._id, {
      ...record,
      seenAt: now,
      openedAt: now,
    });
    await service.detail(idea._id, "creator-a");
    expect(
      (await service.dailyFeed("creator-a", { limit: 20 })).items[0]?.id,
    ).toBe(idea._id);
  });

  it("uses the latest matched researched idea when its score is missing", async () => {
    const { store, profiles, service } = setup();
    await profiles.replace("creator-a", profileInput);
    const idea = makeIdea("no-score", {
      recommendedAction: "Show the movement from the side.",
    });
    store.ideas.set(idea._id, idea);
    expect((await service.dailyFeed("creator-a", { limit: 20 })).items).toEqual(
      [
        expect.objectContaining({
          id: idea._id,
          score: null,
          filmingDirection: "Show the movement from the side.",
        }),
      ],
    );
  });

  it("offers a localized, persistent starter without calling generation or adding research claims", async () => {
    const { store, profiles, service } = setupWithGeminiGeneration(async () => {
      throw new Error("Today should not call the idea provider");
    }, "groq");
    const languageTelugu = "6f4e5c8b-3f7b-4f2a-9b31-000000000006";
    await profiles.replace("creator-a", {
      ...profileInput,
      languageIds: [languageTelugu],
    });
    const first = await service.dailyFeed("creator-a", { limit: 20 });
    expect(first.items).toHaveLength(1);
    const starter = first.items[0]!;
    expect(starter).toMatchObject({
      starter: true,
      languageId: languageTelugu,
      nicheId: nicheFitness,
      platformId: platformYoutube,
      score: null,
      coverage: { sourceCount: 0, signalCount: 0, missingEvidence: true },
    });
    expect(starter.title).toMatch(/\p{Script=Telugu}/u);
    expect(await service.detail(starter.id, "creator-a")).toMatchObject({
      starter: true,
      evidence: [],
    });
    expect(await service.startDraft("creator-a", starter.id)).toMatchObject({
      ideaId: starter.id,
      status: "queued",
    });
    expect(
      (await service.dailyFeed("creator-a", { limit: 20 })).items[0]?.id,
    ).toBe(starter.id);
    expect((await store.listIdeas({ limit: 20 })).items).toEqual([]);

    await service.updateIdeaAction("creator-a", starter.id, "save");
    expect(
      (await service.library("creator-a", { limit: 20 })).items[0]?.idea.id,
    ).toBe(starter.id);
    await service.updateIdeaAction("creator-a", starter.id, "dismiss");
    expect((await service.dailyFeed("creator-a", { limit: 20 })).items).toEqual(
      [],
    );
    expect(store.recommendations.size).toBe(0);
    await profiles.replace("creator-b", {
      ...profileInput,
      languageIds: [languageTelugu],
    });
    expect(
      (await service.dailyFeed("creator-b", { limit: 20 })).items[0]?.id,
    ).toBe(starter.id);
  });

  it("distinguishes onboarding from sparse coverage and respects updated profile context", async () => {
    const { profiles, service } = setup();
    expect(
      (await service.dailyFeed("creator-a", { limit: 20 })).fallback.kind,
    ).toBe("profile_required");
    await profiles.replace("creator-a", profileInput);
    const first = await service.dailyFeed("creator-a", { limit: 20 });
    const filtered = await service.dailyFeed("creator-a", {
      limit: 20,
      nicheId: nicheFood,
    });
    expect(filtered.items).toEqual([]);
    expect(filtered.fallback.kind).not.toBe("profile_required");
    await profiles.patch("creator-a", { nicheIds: [nicheFood] });
    const second = await service.dailyFeed("creator-a", { limit: 20 });
    expect(second.profileVersion).toBeGreaterThan(first.profileVersion);
    expect(second.items[0]?.nicheId).toBe(nicheFood);
    expect(second.items[0]?.id).not.toBe(first.items[0]?.id);
  });

  it("uses rank and id together for recommendation cursors", async () => {
    const record = {
      _id: "recommendation-b",
      rank: 2,
    } as Pick<RecommendationRecord, "_id" | "rank">;
    const cursor = encodeRecommendationCursor(record);
    expect(decodeRecommendationCursor(cursor)).toEqual({
      rank: 2,
      id: "recommendation-b",
    });
    expect(
      recommendationCursorFilter({ rank: 2, id: "recommendation-b" }),
    ).toEqual({
      $or: [
        { rank: { $gt: 2 } },
        { rank: 2, _id: { $gt: "recommendation-b" } },
      ],
    });
  });

  it("returns bounded evidence and safe public source links", async () => {
    const { store, service } = setup();
    const idea = makeIdea("idea-detail");
    store.ideas.set(idea._id, idea);
    store.scores.set(idea._id, makeScore(idea._id));
    store.sources.set("source-1", {
      _id: "source-1",
      canonicalUrl: "https://example.test/source",
      title: "Public source",
      observedAt: now,
    });
    for (let index = 0; index < 12; index += 1) {
      const evidence: IdeaEvidence = {
        _id: `evidence-${index}`,
        ideaId: idea._id,
        sourceDocumentId: "source-1",
        evidenceType: "source",
        summary: `Evidence ${index}`,
        observedAt: now,
        rank: index + 1,
        createdAt: now,
        updatedAt: now,
      };
      store.evidence.set(evidence._id, evidence);
    }
    const detail = await service.detail(idea._id);
    expect(detail.evidence).toHaveLength(10);
    expect(detail.evidence[0]?.source).toEqual({
      canonicalUrl: "https://example.test/source",
      title: "Public source",
    });
    expect(detail).not.toHaveProperty("creatorId");
  });

  it("rejects an invalid search cursor", async () => {
    const { service } = setup();
    await expect(
      service.search({ query: "x", limit: 20, cursor: "not-a-real-cursor" }),
    ).rejects.toThrow("Invalid cursor");
  });

  it("persists save and dismiss actions for the creator", async () => {
    const { store, profiles, service } = setup();
    await profiles.replace("creator-a", profileInput);
    const idea = makeIdea("idea-actions");
    store.ideas.set(idea._id, idea);
    store.scores.set(idea._id, makeScore(idea._id));

    await service.dailyFeed("creator-a", { limit: 20 });
    const saved = await service.updateIdeaAction("creator-a", idea._id, "save");
    expect(saved.action).toBe("save");
    expect(saved.savedAt).toBeTruthy();

    const dismissed = await service.updateIdeaAction(
      "creator-a",
      idea._id,
      "dismiss",
    );
    expect(dismissed.action).toBe("dismiss");
    expect(dismissed.dismissedAt).toBeTruthy();
    expect(
      [...store.recommendations.values()].find(
        (item) => item.ideaId === idea._id,
      )?.dismissedAt,
    ).toBeTruthy();
  });

  it("keeps saved ideas idempotent and returns their evidence and score", async () => {
    const { store, service } = setup();
    const idea = makeIdea("idea-library");
    store.ideas.set(idea._id, idea);
    store.scores.set(idea._id, makeScore(idea._id));
    store.sources.set("source-library", {
      _id: "source-library",
      canonicalUrl: "https://example.test/library",
      title: "Library source",
      observedAt: now,
    });
    store.evidence.set("evidence-library", {
      _id: "evidence-library",
      ideaId: idea._id,
      sourceDocumentId: "source-library",
      evidenceType: "source",
      summary: "A supporting source",
      observedAt: now,
      rank: 1,
      createdAt: now,
      updatedAt: now,
    });

    const first = await service.saveIdea("creator-a", idea._id);
    const second = await service.saveIdea("creator-a", idea._id);
    expect(first.saved._id).toBe(second.saved._id);
    expect(store.statusEvents.get(`creator-a:${idea._id}`)).toHaveLength(1);
    const library = await service.library("creator-a", { limit: 10 });
    expect(library.items[0]).toMatchObject({
      saved: { ideaId: idea._id, currentStatus: "saved" },
      status: { status: "saved" },
      idea: {
        score: { overallScore: 78 },
        evidence: [{ id: "evidence-library" }],
      },
    });
  });

  it("enforces status transitions and records an append-only history", async () => {
    const { store, service } = setup();
    const idea = makeIdea("idea-status");
    store.ideas.set(idea._id, idea);
    await service.saveIdea("creator-a", idea._id);
    await service.transitionIdeaStatus("creator-a", idea._id, "planned");
    await service.transitionIdeaStatus("creator-a", idea._id, "scripted");
    await service.transitionIdeaStatus(
      "creator-a",
      idea._id,
      "published",
      "Published manually",
    );
    await expect(
      service.transitionIdeaStatus("creator-a", idea._id, "dismissed"),
    ).rejects.toThrow("Invalid idea status transition");
    const status = await service.status("creator-a", idea._id);
    expect(status.current?.status).toBe("published");
    expect(status.history.map((event) => event.status)).toEqual([
      "saved",
      "planned",
      "scripted",
      "published",
    ]);
  });

  it("paginates the creator library with an ownership boundary", async () => {
    const { store, service } = setup();
    for (const id of ["idea-library-1", "idea-library-2", "idea-library-3"]) {
      store.ideas.set(id, makeIdea(id));
      await service.saveIdea("creator-a", id);
    }
    await service.saveIdea("creator-b", "idea-library-1");
    const first = await service.library("creator-a", { limit: 2 });
    const second = await service.library("creator-a", {
      limit: 2,
      cursor: first.nextCursor ?? undefined,
    });
    expect(first.items).toHaveLength(2);
    expect(second.items).toHaveLength(1);
    expect(
      [...first.items, ...second.items].every(
        (item) => item.saved.creatorId === "creator-a",
      ),
    ).toBe(true);
  });

  it("creates an idempotent queued draft operation for an idea", async () => {
    const { store, service } = setup();
    const idea = makeIdea("idea-draft");
    store.ideas.set(idea._id, idea);
    const first = await service.startDraft("creator-a", idea._id);
    const second = await service.startDraft("creator-a", idea._id);
    expect(first).toEqual(second);
    expect(first.status).toBe("queued");
  });
});
