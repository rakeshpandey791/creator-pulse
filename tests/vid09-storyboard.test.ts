import { expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  fallbackStoryboard,
  parseStoryboardDraft,
  parseSemanticStoryboard,
  storyboardTimeline,
  storyboardUnits,
  type Storyboard,
} from "@creator-pulse/contracts";
import { StoryboardPlanner } from "../apps/api/src/video/storyboard-planner.js";
import { InMemoryVideoStore } from "../apps/api/src/video/video-store.js";
import { VideoService } from "../apps/api/src/video/video.service.js";
import { LocalMediaStorage } from "../apps/api/src/video/media-storage.js";
import { sourceFixture, wav } from "./fixtures/vid02.js";
import { applyRecording } from "../apps/web/lib/video-workspace.js";
const content =
  "Put the phone away. Write one task in your notebook. First prepare, then work and rest.";
const draft = {
  scenes: [
    {
      from: 0,
      to: 1,
      title: "Put the phone away",
      labels: [],
      template: "opening",
      assetKey: "phone",
    },
    {
      from: 1,
      to: 2,
      title: "Write one task",
      labels: ["notebook"],
      template: "opening",
      assetKey: "notebook",
    },
    {
      from: 2,
      to: 3,
      title: "First prepare",
      labels: ["then work and rest"],
      template: "timeline",
      assetKey: "sequence",
    },
  ],
};
const board = (): Storyboard => ({
  version: "storyboard-v2",
  cacheKey: "0".repeat(64),
  sourceHash: "0".repeat(64),
  provider: "groq",
  mode: "ai",
  timing: "provisional",
  narrationHash: null,
  phraseRefs: [],
  beats: parseStoryboardDraft(draft, content),
});
const captions = [
  { id: "p1", start: 0, end: 4, text: "Put the phone away." },
  { id: "p2", start: 4, end: 22, text: "Write one task in your notebook." },
  { id: "p3", start: 22, end: 30, text: "First prepare, then work and rest." },
];
function source() {
  const s = sourceFixture();
  const operation = s.generations.operations.get(s.generationId)!;
  operation.languageId = "en";
  operation.request.language = "en";
  s.generations.assets.get(s.assetId)!.content = content;
  s.approval.content = content;
  return s;
}
function response(value: unknown, gemini = false) {
  return new Response(
    JSON.stringify(
      gemini
        ? {
            candidates: [
              {
                content: { parts: [{ text: JSON.stringify(value) }] },
                finishReason: "STOP",
              },
            ],
          }
        : {
            choices: [
              {
                message: { content: JSON.stringify(value) },
                finish_reason: "stop",
              },
            ],
          },
    ),
    { status: 200 },
  );
}
it("grounds every visual/label in consecutive source spans and rejects fabricated, executable or dropped content", () => {
  expect(storyboardUnits(content)).toHaveLength(3);
  const valid = parseStoryboardDraft(draft, content);
  expect(content.slice(valid[1]!.sourceStart, valid[1]!.sourceEnd)).toContain(
    "notebook",
  );
  for (const mutate of [
    (d: typeof draft) => {
      d.scenes[0]!.title = "Guaranteed 10x focus";
    },
    (d: typeof draft) => {
      d.scenes[0]!.title = "phone aw";
    },
    (d: typeof draft) => {
      d.scenes[0]!.assetKey = "savings";
    },
    (d: typeof draft) => {
      d.scenes[0]!.template = "comparison";
    },
    (d: typeof draft) => {
      d.scenes[0]!.template = "<svg>";
    },
    (d: typeof draft) => {
      d.scenes[1]!.from = 0;
    },
    (d: typeof draft) => {
      d.scenes.pop();
    },
  ]) {
    const bad = structuredClone(draft);
    mutate(bad);
    expect(() => parseStoryboardDraft(bad, content)).toThrow();
  }
});
it("uses whole Hindi/Hinglish ideas and a conservative asset-free readable fallback", () => {
  const text =
    "फ़ोन थोड़ा दूर रखें। कॉपी में एक काम लिखें। Phir chhota break lein.";
  const beats = fallbackStoryboard(text);
  expect(beats).toHaveLength(3);
  expect(beats.every((b) => b.assetKey === "none")).toBe(true);
  for (const beat of beats)
    expect(text.slice(beat.sourceStart, beat.sourceEnd)).toContain(beat.title);
  expect(() => fallbackStoryboard("a".repeat(100))).toThrow(/Shorten/);
});
it("aligns to actual phrase boundaries, merges phrases crossing scenes, and marks unmatched speech provisional", () => {
  const aligned = storyboardTimeline(board(), content, 30, captions);
  expect(aligned.timing).toBe("phrase_aligned");
  expect(aligned.scenes.map((s) => s.end)).toEqual([4, 22, 30]);
  expect(aligned.phraseRefs).toEqual([["p1"], ["p2"], ["p3"]]);
  const merged = storyboardTimeline(board(), content, 30, [
    { id: "all", start: 0, end: 30, text: content },
  ]);
  expect(merged.scenes).toHaveLength(1);
  expect(
    storyboardTimeline(board(), content, 30, [
      { id: "wrong", start: 0, end: 30, text: "Different words" },
    ]).timing,
  ).toBe("provisional");
  expect(() =>
    storyboardTimeline(board(), content, 30, [
      { id: "bad", start: 10, end: 9, text: content },
    ]),
  ).toThrow();
  const tooFast = captions.map((c, i) => ({
    ...c,
    start: i === 0 ? 0 : i === 1 ? 0.2 : 22,
    end: i === 0 ? 0.2 : i === 1 ? 22 : 30,
  }));
  expect(storyboardTimeline(board(), content, 30, tooFast).timing).toBe(
    "provisional",
  );
});
it("routes Groq first and invalid primary output through Gemini before persisting an owned cached storyboard", async () => {
  const s = source(),
    store = new InMemoryVideoStore(),
    directory = await mkdtemp(join(tmpdir(), "vid09-"));
  const calls: string[] = [];
  const fetcher = vi.fn(async (url: RequestInfo | URL) => {
    calls.push(String(url));
    return calls.length === 1
      ? response({ scenes: [{ bad: true }] })
      : response(
          {
            scenes: draft.scenes.map(({ from, to, assetKey }, index) => ({
              from,
              to,
              assetKey,
              ...(index === 0
                ? {
                    visual: {
                      layout: "focus",
                      nodes: [{ quote: "phone", glyph: "device" }],
                    },
                  }
                : {}),
            })),
          },
          true,
        );
  });
  const planner = new StoryboardPlanner(
    store,
    { AI_PROVIDER: "groq", GROQ_API_KEY: "fixture", GEMINI_API_KEY: "fixture" },
    fetcher as typeof fetch,
  );
  const videos = new VideoService(
    store,
    s.generations,
    new LocalMediaStorage(directory),
    undefined,
    planner,
  );
  try {
    const approved = await videos.approveScript(s.owner, s.approval);
    const [a, b] = await Promise.all([
      videos.createProject(s.owner, {
        schemaVersion: 1,
        scriptRevisionId: approved._id,
        idempotencyKey: randomUUID(),
      }),
      videos.createProject(s.owner, {
        schemaVersion: 1,
        scriptRevisionId: approved._id,
        idempotencyKey: randomUUID(),
      }),
    ]);
    expect(calls).toHaveLength(2);
    expect(calls[0]).toContain("groq.com");
    expect(calls[1]).toContain("generativelanguage");
    expect(a.storyboard?.provider).toBe("gemini");
    expect(a.storyboard?.beats[0]?.visual).toEqual({
      layout: "focus",
      nodes: [{ quote: "phone", glyph: "device" }],
    });
    expect(a.templateVersion).toBe("saffron-v4");
    expect(a.storyboard).toEqual(b.storyboard);
    await videos.createProject(s.owner, {
      schemaVersion: 1,
      scriptRevisionId: approved._id,
    });
    expect(calls).toHaveLength(2);
    expect(
      await store.storyboard(randomUUID(), a.storyboard!.cacheKey),
    ).toBeNull();
    const media = await videos.uploadNarration(
      s.owner,
      a._id,
      wav(),
      "audio/wav",
    );
    store.verifiedNarration.set(media._id, {
      owner: s.owner,
      projectId: a._id,
      captions,
    });
    const scenes = storyboardTimeline(
      a.storyboard!,
      content,
      30,
      captions,
    ).scenes;
    const saved = await videos.updateProject(s.owner, a._id, {
      schemaVersion: 1,
      expectedRevision: 1,
      narrationMediaId: media._id,
      scenes,
      captions,
    });
    expect(saved.storyboard?.timing).toBe("phrase_aligned");
    expect(saved.storyboard?.narrationHash).toBe(media.sha256);
    expect(saved.storyboard?.beats[0]?.visual).toEqual(
      a.storyboard?.beats[0]?.visual,
    );
    // An existing v1 storyboard project upgrades only on explicit request; old export manifests stay v1.
    store.projects.set(a._id, { ...saved, templateVersion: "saffron-v1" });
    const before = await videos.prepareExport(s.owner, a._id, {
      schemaVersion: 1,
      expectedRevision: 2,
      idempotencyKey: randomUUID(),
    });
    await videos.updateProject(s.owner, a._id, {
      schemaVersion: 1,
      expectedRevision: 2,
      narrationMediaId: media._id,
      scenes,
      captions,
      templateVersion: "saffron-v2",
    });
    expect((await videos.project(s.owner, a._id)).templateVersion).toBe(
      "saffron-v2",
    );
    expect(
      (await store.export(s.owner, a._id, before._id))?.manifest.project
        .templateVersion,
    ).toBe("saffron-v1");
    const edited = structuredClone(scenes);
    edited[0]!.title = "My edited title";
    const custom = await videos.updateProject(s.owner, a._id, {
      schemaVersion: 1,
      expectedRevision: 3,
      narrationMediaId: media._id,
      scenes: edited,
      captions,
    });
    expect(custom.scenes[0]!.title).toBe("My edited title");
    expect(custom.storyboard?.timing).toBe("custom");
    const refreshed = await videos.updateProject(s.owner, a._id, {
      schemaVersion: 1,
      expectedRevision: custom.revision,
      narrationMediaId: media._id,
      scenes: custom.scenes,
      captions,
      templateVersion: "saffron-v2",
      refreshVisuals: true,
    });
    expect(refreshed.scenes[0]!.title).toBe("My edited title");
    expect(refreshed.narrationMediaId).toBe(media._id);
    expect(refreshed.captions).toEqual(captions);
    expect(refreshed.storyboard?.cacheKey).not.toBe(
      custom.storyboard?.cacheKey,
    );

    const illustrated = await videos.updateProject(s.owner, a._id, {
      schemaVersion: 1,
      expectedRevision: refreshed.revision,
      scenes: refreshed.scenes,
      captions: refreshed.captions,
      narrationMediaId: refreshed.narrationMediaId,
      templateVersion: "saffron-v4",
      refreshVisuals: true,
    });
    expect(illustrated.templateVersion).toBe("saffron-v4");
    expect(illustrated.scenes[0]!.title).toBe("My edited title");
    expect(illustrated.narrationMediaId).toBe(media._id);
    expect(illustrated.captions).toEqual(captions);
    await expect(
      videos.updateProject(s.owner, a._id, {
        schemaVersion: 1,
        expectedRevision: illustrated.revision,
        scenes: illustrated.scenes,
        captions: illustrated.captions,
        narrationMediaId: illustrated.narrationMediaId,
        templateVersion: "saffron-v2",
      }),
    ).rejects.toThrow(/downgraded/);
    expect(
      (await store.export(s.owner, a._id, before._id))?.manifest.project
        .templateVersion,
    ).toBe("saffron-v1");

    await expect(videos.project(randomUUID(), a._id)).rejects.toThrow();
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
it("falls back without invented illustrations after quota/unavailability and never calls a provider in fake mode", async () => {
  const s = source(),
    script = {
      ...s.generations.operations.get(s.generationId),
      content,
      language: "en",
      durationSeconds: 30,
    } as never;
  const fetcher = vi.fn(async () => new Response("{}", { status: 429 }));
  const plan = await new StoryboardPlanner(
    new InMemoryVideoStore(),
    { AI_PROVIDER: "groq", GROQ_API_KEY: "fixture", GEMINI_API_KEY: "fixture" },
    fetcher as typeof fetch,
  ).plan(s.owner, script);
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(plan.mode).toBe("fallback");
  expect(plan.beats.every((b) => b.assetKey === "none")).toBe(true);
  fetcher.mockClear();
  await new StoryboardPlanner(
    new InMemoryVideoStore(),
    { AI_PROVIDER: "fake" },
    fetcher as typeof fetch,
  ).plan(s.owner, script);
  expect(fetcher).not.toHaveBeenCalled();
});
it("keeps user-edited visuals on reattachment and does not present manual caption timing as verified speech", () => {
  const s = source();
  const script = {
    ...s.approval,
    _id: randomUUID(),
    creatorId: s.owner,
    ideaId: s.ideaId,
    sourceHash: "0".repeat(64),
    language: "en",
    durationSeconds: 30,
    approvedAt: new Date().toISOString(),
  } as never;
  const project = {
    _id: randomUUID(),
    schemaVersion: 1,
    creatorId: s.owner,
    scriptRevisionId: randomUUID(),
    script,
    revision: 1,
    templateVersion: "saffron-v1",
    scenes: storyboardTimeline(board(), content, 30).scenes,
    captions: [],
    narrationMediaId: null,
    createdAt: "",
    updatedAt: "",
    storyboard: board(),
  } as const;
  const job = {
    kind: "narration",
    status: "review_required",
    output: { _id: randomUUID(), durationSeconds: 30 },
    draft: { mode: "automatic", captions },
  } as never;
  const updated = applyRecording(project as never, job);
  expect(updated.scenes.map((s) => s.end)).toEqual([4, 22, 30]);
  const changed = structuredClone(project);
  changed.scenes[0]!.title = "My visual";
  expect(applyRecording(changed as never, job).scenes[0]!.title).toBe(
    "My visual",
  );
});

it("keeps model output structural and rejects lexical/decimal transcription mismatches", () => {
  const semantic = {
    scenes: draft.scenes.map(({ from, to, assetKey }) => ({
      from,
      to,
      assetKey,
    })),
  };
  const beats = parseSemanticStoryboard(semantic, content);
  expect(beats.map((b) => b.assetKey)).toEqual([
    "phone",
    "notebook",
    "sequence",
  ]);
  expect(() =>
    parseSemanticStoryboard(
      { scenes: [{ from: 0, to: 3, assetKey: "none", title: "new claim" }] },
      content,
    ),
  ).toThrow();
  for (const [approved, spoken] of [
    ["Save 1.5 rupees.", "Save 15 rupees."],
    ["Work nowhere.", "Work now here."],
  ]) {
    const b = { ...board(), beats: fallbackStoryboard(approved!) };
    expect(
      storyboardTimeline(b, approved!, 30, [
        { id: "p", start: 0, end: 30, text: spoken! },
      ]).timing,
    ).toBe("provisional");
  }
});
