import "reflect-metadata";
import { Module, type Provider } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { describe, expect, it } from "vitest";
import {
  AppModule,
  MONGO_CONNECTION,
  GENERATION_QUEUE,
  GENERATION_PROVIDER,
  GENERATION_STORE,
  IDEA_GENERATION_PROVIDER,
  DISCOVERY_STORE,
} from "../apps/api/src/app.module.js";
import {
  DiscoveryService,
  type InMemoryDiscoveryStore,
} from "../apps/api/src/discovery/discovery.service.js";
import { CreatorProfileService } from "../apps/api/src/creator/creator-profile.service.js";
import {
  GenerationService,
  InMemoryGenerationQueue,
  InMemoryGenerationStore,
} from "../apps/api/src/generation/generation.service.js";
import { InMemoryGenerationProvider } from "../apps/api/src/generation/in-memory-generation-provider.js";
import { MongoGenerationStore } from "../apps/api/src/generation/mongo-generation-store.js";

describe("AI-05 search-to-generation production wiring", () => {
  it("scopes latest Mongo script lookup to owner, idea and completed generation", async () => {
    let captured: unknown;
    const db = {
      collection: (name: string) => {
        return {
          findOne: async (filter: unknown, options: unknown) => {
            expect(name).toBe("ai_operations");
            captured = { filter, options };
            return null;
          },
        };
      },
    };
    const store = new MongoGenerationStore(
      db as unknown as ConstructorParameters<typeof MongoGenerationStore>[0],
    );
    expect(
      await store.findLatestSucceededOperation("owner", "idea"),
    ).toBeNull();
    expect(captured).toEqual({
      filter: {
        creatorId: "owner",
        ideaId: "idea",
        status: "succeeded",
        operationType: "generation",
      },
      options: { sort: { createdAt: -1, _id: -1 } },
    });
  });
  it.each(["search", "Today"])(
    "generates from %s using real DI factories, without copying idea maps",
    async (surface) => {
      const generated = {
        name: "groq",
        generateIdeas: async () => ({
          ideas: Array.from({ length: 5 }, (_, i) => ({
            title: `Study habit ${i}`,
            summary: "A practical study break",
            audienceAngle: "Students",
            recommendedAction: "Try a short break",
          })),
          telemetry: {
            provider: "groq",
            model: "fixture",
            outcome: "success",
            durationMs: 1,
          },
        }),
      };
      const overrides = new Map<unknown, unknown>([
        [MONGO_CONNECTION, null],
        [GENERATION_QUEUE, new InMemoryGenerationQueue()],
        [GENERATION_PROVIDER, new InMemoryGenerationProvider()],
        [IDEA_GENERATION_PROVIDER, generated],
      ]);
      const providers = (
        Reflect.getMetadata("providers", AppModule) as Provider[]
      ).map((provider) => {
        if (
          typeof provider === "object" &&
          "provide" in provider &&
          overrides.has(provider.provide)
        )
          return {
            provide: provider.provide,
            useValue: overrides.get(provider.provide),
          };
        return provider;
      });
      class TestModule {}
      Module({ providers })(TestModule);
      const app = await NestFactory.createApplicationContext(TestModule, {
        logger: false,
      });
      try {
        const profiles = app.get(CreatorProfileService);
        await profiles.replace("creator", {
          languageIds: ["6f4e5c8b-3f7b-4f2a-9b31-000000000001"],
          platformIds: ["7f4e5c8b-3f7b-4f2a-9b31-000000000001"],
          nicheIds: ["5f4e5c8b-3f7b-4f2a-9b31-000000000004"],
          audience: { description: "Students" },
        });
        const discovery = app.get(DiscoveryService);
        const store = app.get<InMemoryDiscoveryStore>(DISCOVERY_STORE);
        const generationStore =
          app.get<InMemoryGenerationStore>(GENERATION_STORE);
        const generation = app.get(GenerationService);
        const page =
          surface === "Today"
            ? await discovery.dailyFeed("creator", { limit: 20 })
            : await discovery.search({ query: "study", limit: 20 }, "creator");
        expect(page.items).toHaveLength(1);
        const idea = page.items[0]!;
        if (surface === "Today") expect(idea.starter).toBe(true);
        expect(generationStore.ideas.size).toBe(0);
        expect((await generationStore.findIdea("creator", idea.id))?._id).toBe(
          idea.id,
        );
        const operation = await generation.start(
          "creator",
          idea.id,
          {
            language: "hi",
            platform: idea.platformId,
            durationSeconds: 45,
            outputs: ["hooks", "script", "cta"],
            tone: "friendly",
          },
          "handoff-key",
        );
        await new Promise((resolve) => setImmediate(resolve));
        await new Promise((resolve) => setImmediate(resolve));
        const result = await generation.getStatus(
          "creator",
          operation.operationId,
        );
        expect(result.status).toBe("succeeded");
        expect(generationStore.assets.size).toBe(5);
        await discovery.saveIdea("creator", idea.id);
        const library = await discovery.library("creator", { limit: 20 });
        expect(library.items[0]?.assets).toHaveLength(5);
        const restored = await generation.latest("creator", idea.id);
        expect(restored?.operationId).toBe(operation.operationId);
        const completed = generationStore.operations.get(
          operation.operationId,
        )!;
        generationStore.operations.set("new-failed", {
          ...completed,
          _id: "new-failed",
          status: "failed",
          createdAt: new Date(completed.createdAt.getTime() + 1000),
        });
        expect((await generation.latest("creator", idea.id))?.operationId).toBe(
          operation.operationId,
        );
        expect(
          restored?.assets?.filter((asset) => asset.assetType === "script")[0]
            ?.content,
        ).toBeTruthy();
        expect(await generation.latest("other", idea.id)).toBeNull();
        expect(await generation.latest("creator", "missing")).toBeNull();
        expect(
          (
            await generation.start(
              "creator",
              idea.id,
              {
                language: "hi",
                platform: idea.platformId,
                durationSeconds: 45,
                outputs: ["hooks", "script", "cta"],
                tone: "friendly",
              },
              "handoff-key",
            )
          ).operationId,
        ).toBe(operation.operationId);
        const before = generationStore.operations.size;
        await expect(
          generation.start(
            "creator",
            "unknown-idea",
            {
              language: "hi",
              platform: idea.platformId,
              durationSeconds: 45,
              outputs: ["script"],
              tone: "friendly",
            },
            "missing-key",
          ),
        ).rejects.toMatchObject({ status: 404 });
        expect(generationStore.operations.size).toBe(before);
        store.evidence.set(idea.id, []);
        expect(await generationStore.listEvidence(idea.id)).toEqual([]);
      } finally {
        await app.close();
      }
    },
  );

  it("preserves creator scoping when a catalogue idea is private", async () => {
    const store = new InMemoryGenerationStore(undefined, {
      findIdeaById: async (id) => ({
        _id: id,
        creatorId: "owner",
        title: "Private",
        summary: "Private note",
        languageId: "hi",
        platformId: "instagram",
        nicheId: "education",
        topicId: "topic",
      }),
      listEvidence: async () => [{ summary: "Catalogue evidence" }],
    });
    expect(await store.findIdea("other", "idea")).toBeNull();
    expect((await store.findIdea("owner", "idea"))?.title).toBe("Private");
    expect(await store.listEvidence("idea")).toEqual([
      { summary: "Catalogue evidence" },
    ]);
  });
});
