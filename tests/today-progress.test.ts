import { InMemoryVideoStore } from "../apps/api/src/video/video-store.js";
import type { VideoProject, VideoExport } from "@creator-pulse/contracts";
import { describe, expect, it } from "vitest";
import {
  buildTodayProgress,
  alreadyCovered,
  type ProgressFacts,
} from "../apps/api/src/discovery/today-progress.js";
import {
  InMemoryDiscoveryStore,
  DiscoveryService,
} from "../apps/api/src/discovery/discovery.service.js";
import { InMemoryCreatorProfileDependencies } from "../apps/api/src/creator/in-memory-creator-repositories.js";
import { CreatorProfileService } from "../apps/api/src/creator/creator-profile.service.js";
import type { ContentIdea } from "../apps/api/src/research/idea-creation.service.js";

const at = "2026-12-20T12:00:00.000Z";
const facts = (): ProgressFacts => ({
  scripts: [],
  projects: [],
  completed: [],
  titles: [],
  savedIdeaIds: [],
});

describe("Today creator progress", () => {
  it("resumes existing scripts and projects, keeps exported work separate, and uses all history for exclusion", () => {
    const f = facts();
    for (let n = 0; n < 8; n++)
      f.scripts.push({ ideaId: `i${n}`, updatedAt: new Date(at) });
    f.projects.push({
      _id: "p1",
      script: { ideaId: "i1" } as ProgressFacts["projects"][number]["script"],
      narrationMediaId: "audio",
      updatedAt: at,
    });
    f.completed.push({ ideaId: "i2", projectId: "p2", updatedAt: at });
    f.titles.push({ _id: "i2", title: "A desk break" });
    const result = buildTodayProgress(f);
    expect(result.excludedIdeaIds).toHaveLength(8);
    expect(result.continueCreating).toHaveLength(7);
    expect(
      result.continueCreating.find((p) => p.ideaId === "i1"),
    ).toMatchObject({ stage: "editing", href: "/app/videos/p1" });
    expect(result.continueCreating.some((p) => p.ideaId === "i2")).toBe(false);
    expect(result.recentlyCompleted[0]).toMatchObject({
      stage: "exported",
      title: "A desk break",
    });
  });
  it("keeps a deliberately created new version resumable after an earlier export", () => {
    const f = facts();
    f.scripts.push({
      ideaId: "i",
      updatedAt: new Date("2026-12-21T12:00:00Z"),
    });
    f.completed.push({ ideaId: "i", projectId: "old", updatedAt: at });
    expect(buildTodayProgress(f).continueCreating[0]?.stage).toBe(
      "script_ready",
    );
  });
  it("matches identical and near identical angles without excluding a broad subject", () => {
    expect(
      alreadyCovered("Desk break: one simple stretch!", [
        "Desk break one simple stretch",
      ]),
    ).toBe(true);
    expect(
      alreadyCovered("वॉकिंग बैग में क्या है?", ["वॉकिंग बैग में क्या है"]),
    ).toBe(true);
    expect(
      alreadyCovered("Fitness: a walk in the park", ["A fitness desk break"]),
    ).toBe(false);
  });
  it("filters a used starter across reloads and creators, but keeps saved-only ideas eligible", async () => {
    const deps = new InMemoryCreatorProfileDependencies();
    const profiles = new CreatorProfileService(deps);
    const store = new InMemoryDiscoveryStore();
    const service = new DiscoveryService(store, profiles);
    const profile = {
      nicheIds: ["5f4e5c8b-3f7b-4f2a-9b31-000000000001"],
      languageIds: ["6f4e5c8b-3f7b-4f2a-9b31-000000000001"],
      platformIds: ["7f4e5c8b-3f7b-4f2a-9b31-000000000002"],
      audience: { description: "Fitness beginners" },
    };
    await profiles.replace("one", profile);
    await profiles.replace("two", profile);
    const first = await service.dailyFeed("one", { limit: 20 });
    const idea = first.items[0]!;
    await service.updateIdeaAction("one", idea.id, "save");
    expect(
      (await service.dailyFeed("one", { limit: 20 })).items[0]?.saved,
    ).toBe(true);
    store.assets.set("script", {
      _id: "script",
      ideaId: idea.id,
      creatorId: "one",
      assetType: "script",
      content: "Saved script",
      generationId: "g",
      createdAt: new Date(at),
      updatedAt: new Date(at),
    });
    expect((await service.dailyFeed("one", { limit: 20 })).items).toEqual([]);
    expect(
      (await service.dailyFeed("one", { limit: 20 })).continueCreating?.[0]
        ?.ideaId,
    ).toBe(idea.id);
    expect((await service.dailyFeed("two", { limit: 20 })).items[0]?.id).toBe(
      idea.id,
    );
    // Same angle with a different ID is suppressed, a distinct topic is retained.
    const original = store.ideas.get(idea.id)!;
    store.ideas.set("duplicate", {
      ...original,
      _id: "duplicate",
      canonicalKey: "duplicate",
      coverage: {
        ...original.coverage,
        missingEvidence: false,
        sourceCount: 1,
      },
    } as ContentIdea);
    store.ideas.set("other", {
      ...original,
      _id: "other",
      title: "A different walking-bag idea",
      canonicalKey: "other",
      coverage: {
        ...original.coverage,
        missingEvidence: false,
        sourceCount: 1,
      },
    } as ContentIdea);
    expect(
      (await service.dailyFeed("one", { limit: 20 })).items.map((i) => i.id),
    ).toEqual(["other"]);
    const date = new Date();
    date.setUTCHours(0, 0, 0, 0);
    for (const [rank, id] of [idea.id, "other"].entries())
      store.recommendations.set(`r${rank}`, {
        _id: `r${rank}`,
        creatorId: "one",
        ideaId: id,
        feedDate: date,
        surface: "daily_feed",
        rank: rank + 1,
        scoreSnapshotId: "score",
        profileVersion: 1,
        rankingVersion: "v1",
        reason: "Profile fit",
        createdAt: date,
        updatedAt: date,
      });
    expect(
      (await service.dailyFeed("one", { limit: 1 })).items.map((i) => i.id),
    ).toEqual(["other"]);
    await profiles.replace("one", {
      ...profile,
      languageIds: ["6f4e5c8b-3f7b-4f2a-9b31-000000000008"],
    });
    expect((await service.dailyFeed("one", { limit: 20 })).items).toEqual([]);
  });
  it("undoes dismissal without bookmarking an originally unsaved idea", async () => {
    const deps = new InMemoryCreatorProfileDependencies();
    const profiles = new CreatorProfileService(deps);
    const store = new InMemoryDiscoveryStore();
    const service = new DiscoveryService(store, profiles);
    store.ideas.set("i", {
      _id: "i",
      title: "idea",
      canonicalKey: "i",
    } as ContentIdea);
    await service.updateIdeaAction("u", "i", "dismiss");
    await service.restoreDismissedIdea("u", "i");
    expect(await store.listDismissedIdeaIds("u")).toEqual([]);
    expect((await store.todayProgress("u")).savedIdeaIds).toEqual([]);
  });
  it("retains failed exports as resumable projects and marks only successful exports complete", async () => {
    const store = new InMemoryDiscoveryStore();
    const video = new InMemoryVideoStore();
    store.videoStore = video;
    video.projects.set("p", {
      _id: "p",
      creatorId: "u",
      script: { ideaId: "i" },
      narrationMediaId: "audio",
      createdAt: at,
      updatedAt: at,
    } as VideoProject);
    const exp = {
      _id: "e",
      creatorId: "u",
      projectId: "p",
      status: "failed",
      createdAt: at,
      updatedAt: at,
    } as VideoExport;
    video.exports.set("e", exp);
    expect((await store.todayProgress("u")).continueCreating[0]?.stage).toBe(
      "editing",
    );
    expect((await store.todayProgress("u")).recentlyCompleted).toEqual([]);
    expect(
      (await store.todayProgress("different-user")).excludedIdeaIds,
    ).toEqual([]);
    video.exports.set("e", { ...exp, status: "succeeded" });
    expect((await store.todayProgress("u")).continueCreating).toEqual([]);
    expect((await store.todayProgress("u")).recentlyCompleted[0]?.stage).toBe(
      "exported",
    );
  });
});
