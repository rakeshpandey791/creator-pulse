import {
  binaryProbes,
  binarySearchFrameState,
} from "../packages/video/src/binary-search-motion.js";
import {
  SEARCH_DEMO,
  searchDemo,
} from "../packages/video/src/editorial-search.js";
import { expect, it } from "vitest";
import sharp from "sharp";
import { createHash } from "node:crypto";
import {
  inboxScene,
  inboxIllustration,
} from "../packages/video/src/editorial-inbox.js";
import { semanticIllustration } from "../packages/video/src/editorial-subjects.js";
import {
  EDITORIAL_VIDEO_STYLE,
  illustratedStoryboard,
  editorialVisual,
  editorialLabels,
  parseSemanticStoryboard,
  storyboardUnits,
  storyboardTimeline,
} from "@creator-pulse/contracts";
import { SvgFfmpegVideoRenderer } from "@creator-pulse/video";
import {
  editorialAsset,
  editorialScene,
  editorialFrameSvg,
} from "@creator-pulse/video/editorial-motion";
import { renderFixture } from "./fixtures/vid03.js";
function fixture(content: string) {
  const f = renderFixture(30),
    p = f.manifest.project;
  p.script.content = content;
  p.script.sourceHash = createHash("sha256").update(content).digest("hex");
  const units = storyboardUnits(content);
  p.storyboard = illustratedStoryboard(
    {
      version: "storyboard-v2",
      cacheKey: "0".repeat(64),
      sourceHash: p.script.sourceHash,
      mode: "fallback",
      provider: "none",
      timing: "provisional",
      narrationHash: null,
      phraseRefs: [],
      beats: parseSemanticStoryboard(
        {
          scenes: units.map((_, i) => ({
            from: i,
            to: i + 1,
            assetKey: "none",
          })),
        },
        content,
      ),
    },
    content,
  );
  p.scenes = storyboardTimeline(p.storyboard, content, 30).scenes;
  p.captions = p.scenes.map((s) => ({
    id: s.id,
    text: content.slice(
      p.storyboard!.beats[p.scenes.indexOf(s)]!.sourceStart,
      p.storyboard!.beats[p.scenes.indexOf(s)]!.sourceEnd,
    ),
    start: s.start,
    end: s.end,
  }));
  p.templateVersion = "saffron-v3";
  return f;
}

it("animates the spoken five-number search and resets when the narration repeats the example", () => {
  const lines = [
    "Stop calculating log N.",
    "Look at a list of five numbers. You want the number three.",
    "Check the middle number first.",
    "Cut the list in half.",
    "Check the new middle.",
    "Look at a list of five numbers.",
  ];
  const { manifest } = fixture(lines.join(" "));
  const project = manifest.project;
  project.templateVersion = EDITORIAL_VIDEO_STYLE;
  project.script.language = "en";
  const scene = { ...project.scenes[0]!, end: 30 };
  project.scenes = [scene];
  project.captions = lines.map((text, index) => ({
    id: `example-${index}`,
    text,
    start: index * 5,
    end: (index + 1) * 5,
  }));
  expect(editorialAsset(project, scene)).toBe("binary-search");
  const state = (time: number) =>
    binarySearchFrameState(project, scene, time, false);
  expect(state(6)).toMatchObject({
    target: 3,
    values: [3, 4, 5, 6, 7],
    kind: "intro",
  });
  expect(state(11)).toMatchObject({
    probe: { index: 2, value: 5 },
    discarding: false,
  });
  expect(state(17)).toMatchObject({
    low: 0,
    high: 1,
    discarding: true,
    shrink: 1,
  });
  expect(state(22)).toMatchObject({
    found: true,
    probe: { index: 0, value: 3 },
  });
  expect(state(27)).toMatchObject({ kind: "intro", found: false });
});
const renderer = () =>
  new SvgFfmpegVideoRenderer({
    ffmpeg: "/unused",
    ffprobe: "/unused",
    encoder: "libopenh264",
  });
it("replaces the reported email video blank scenes with relevant inbox animation and source-backed triage labels", () => {
  const f = fixture(
    "Morning emails causing brain overload? Open your email and check the sender. Either reply, archive or schedule the email.",
  );
  const p = f.manifest.project;
  expect(p.scenes.map((s) => editorialAsset(p, s))).toEqual([
    "inbox",
    "inbox",
    "inbox",
  ]);
  const triage = editorialScene(p, p.scenes[2]!);
  expect(triage.labels).toEqual(["reply", "archive", "schedule"]);
  expect(editorialScene(p, p.scenes[0]!).title).toBe(
    "Morning emails causing brain overload?",
  );
  expect(editorialFrameSvg(p, p.scenes[0]!, 1)).not.toBe(
    editorialFrameSvg(p, p.scenes[0]!, 3),
  );
});
it("adds topic graphics for food, transport, meetings and a nonblank source-keyword fallback", async () => {
  for (const [text, asset] of [
    ["Bihar ki litti chokha mein sattu hota hai.", "food"],
    ["मेट्रो में टिकट से प्रवेश करें।", "transport"],
    ["Schedule a meeting in the calendar.", "calendar"],
    ["Quantum particles exhibit entanglement.", "concept"],
    ["Put your phone away.", "phone"],
    ["Write in your notebook.", "notebook"],
    ["Review your savings budget.", "savings"],
    ["Look at the monkey.", "monkey"],
  ] as const) {
    const f = fixture(text),
      p = f.manifest.project;
    expect(editorialAsset(p, p.scenes[0]!)).toBe(asset);
    expect(editorialScene(p, p.scenes[0]!).labels.length).toBeGreaterThan(0);
    expect((await renderer().preview(f.manifest, 1)).length).toBeGreaterThan(
      2000,
    );
  }
});
it("keeps illustrations in step/timeline scenes, synchronizes label emphasis with spoken captions and supports reduced motion", () => {
  const f = fixture("Reply, archive or schedule your email."),
    p = f.manifest.project,
    s = { ...p.scenes[0]!, template: "timeline" as const };
  p.scenes = [s];
  const a = editorialFrameSvg(p, s, 2, {
      id: "a",
      start: 0,
      end: 10,
      text: "Reply to the email",
    }),
    b = editorialFrameSvg(p, s, 2, {
      id: "b",
      start: 0,
      end: 10,
      text: "Archive the email",
    });
  expect(a).not.toBe(b);
  expect(a).toContain('width="720"');
  expect(editorialFrameSvg(p, s, 1, undefined, true)).toBe(
    editorialFrameSvg(p, s, 5, undefined, true),
  );
  expect(() => editorialFrameSvg(p, s, -1)).toThrow();
});
it("composes browser-safe vectors and native text into exactly the exported frame, including Hindi", async () => {
  for (const content of [
    "Reply, archive or schedule email.",
    "लिट्टी चोखा बिहार का प्रसिद्ध भोजन है।",
  ]) {
    const f = fixture(content),
      p = f.manifest.project,
      s = p.scenes[0]!,
      r = renderer(),
      time = 2;
    const composed = await sharp(
      Buffer.from(editorialFrameSvg(p, s, time, p.captions[0])),
    )
      .composite([{ input: await r.previewForeground(f.manifest, time) }])
      .removeAlpha()
      .raw()
      .toBuffer();
    const frame = await sharp(await r.preview(f.manifest, time))
      .removeAlpha()
      .raw()
      .toBuffer();
    expect(composed.equals(frame)).toBe(true);
  }
});
it("retains authored title edits and stable beat identity after scene reordering", () => {
  const f = fixture("Open your email. Cook a meal."),
    p = f.manifest.project;
  const s = { ...p.scenes[0]!, title: "My edited title" };
  p.scenes = [p.scenes[1]!, s];
  expect(editorialScene(p, s).title).toBe("My edited title");
  expect(editorialAsset(p, s)).toBe("inbox");
});

it("builds a distinct six-scene email story with static reduced-motion variants", () => {
  const sources = [
    "Morning emails causing brain overload?",
    "The inbox triage is a simple system.",
    "Open your email and look at the subject or sender.",
    "Either reply, archive or schedule the work later.",
    "Empty your mental buffer and start with a clear head.",
    "Try sorting your first five emails in 15 seconds.",
  ];
  const kinds = sources.map((source, i) =>
    inboxScene(source, i, sources.length),
  );
  expect(kinds).toEqual([
    "overload",
    "sort",
    "focus",
    "action",
    "clear",
    "challenge",
  ]);
  const drawings = kinds.map((kind) => inboxIllustration(kind, 2, false, 0));
  expect(new Set(drawings).size).toBe(6);
  for (const kind of kinds) {
    expect(inboxIllustration(kind, 1, true, 0)).toBe(
      inboxIllustration(kind, 9, true, 0),
    );
  }
  // Action wording switches the actual explanatory picture, not just its border.
  expect(inboxIllustration("action", 2, false, 0)).not.toBe(
    inboxIllustration("action", 2, false, 1),
  );
  expect(inboxIllustration("action", 2, false, 1)).not.toBe(
    inboxIllustration("action", 2, false, 2),
  );
});
it("uses source-supported preparation, cooking and served-food illustrations and never embeds user markup", () => {
  const context = "Prepare sattu dough. Roast litti. Serve litti chokha.";
  const drawings = [
    "Prepare sattu dough.",
    "Roast litti.",
    "Serve litti chokha.",
  ].map((source) => semanticIllustration("food", source, context, 2, false));
  expect(drawings.every(Boolean)).toBe(true);
  expect(new Set(drawings).size).toBe(3);
  expect(
    semanticIllustration(
      "transport",
      "Scan your ticket.",
      "Metro travel",
      2,
      false,
    ),
  ).not.toBeNull();
  expect(
    semanticIllustration("calendar", "Join the meeting.", "Calendar", 2, false),
  ).not.toBeNull();
  expect(
    semanticIllustration(
      "food",
      "Unrelated source",
      "Unrelated source",
      2,
      false,
    ),
  ).toBeNull();
  const f = fixture("Reply, archive or schedule your email.");
  f.manifest.project.scenes[0]!.title = "<script>alert(1)</script>";
  const svg = editorialFrameSvg(
    f.manifest.project,
    f.manifest.project.scenes[0]!,
    2,
  );
  expect(svg).not.toContain("<script>");
  expect(svg).not.toContain("alert(1)");
});

it("selects real Hindi/English search diagrams and replaces generated filler labels while rejecting unrelated context", async () => {
  const text = "10 लाख आइटम्स में लीनियर सर्च और बाइनरी सर्च की तुलना करें।";
  const f = fixture(text),
    p = f.manifest.project;
  expect(editorialAsset(p, p.scenes[0]!)).toBe("search");
  expect(editorialLabels(text)).toEqual([
    "लीनियर सर्च",
    "बाइनरी सर्च",
    "10 लाख",
  ]);
  expect(editorialFrameSvg(p, p.scenes[0]!, 2)).toContain('width="286"');
  expect(editorialFrameSvg(p, p.scenes[0]!, 2, undefined, true)).toBe(
    editorialFrameSvg(p, p.scenes[0]!, 8, undefined, true),
  );
  expect((await renderer().preview(f.manifest, 2)).length).toBeGreaterThan(
    2000,
  );
  expect(
    editorialVisual(
      "Quantum particles exhibit entanglement.",
      "Check email then discuss quantum physics.",
      "none",
    ).assetKey,
  ).toBe("concept");
  expect(
    editorialVisual(
      "Now choose fresh tomatoes.",
      "Check email. Now choose fresh tomatoes.",
      "none",
    ).assetKey,
  ).toBe("concept");
});
it("demonstrates mathematically correct binary halving on a sorted illustrative dataset, not invented benchmark numbers", () => {
  expect(SEARCH_DEMO.values).toEqual(
    [...SEARCH_DEMO.values].sort((a, b) => a - b),
  );
  const demo = searchDemo(1);
  expect(demo.probes.map((x) => x.index)).toEqual([7, 11, 13, 12]);
  for (const probe of demo.probes) {
    expect(probe.low).toBeLessThanOrEqual(12);
    expect(probe.high).toBeGreaterThanOrEqual(12);
    expect(probe.index).toBe(Math.floor((probe.low + probe.high) / 2));
  }
  expect(SEARCH_DEMO.values[demo.linear]).toBe(SEARCH_DEMO.target);
  expect(SEARCH_DEMO.values[demo.binary.index]).toBe(SEARCH_DEMO.target);
  expect(demo.binaryFound && demo.linearFound).toBe(true);
});

it("shows a moving midpoint, correct bound changes and a spoken target without a literal algorithm name", async () => {
  const f = fixture(
    "Find a target in a sorted array. Calculate the middle index. Search for the number four in a list.",
  );
  const p = f.manifest.project;
  p.script.language = "en";
  p.templateVersion = EDITORIAL_VIDEO_STYLE;
  // A single long storyboard scene still follows individual spoken phrases.
  p.scenes = [{ ...p.scenes[0]!, id: "story-1", start: 0, end: 30 }];
  const samples = [
    [0, "Find a number in a sorted array."],
    [4, "Now we calculate the middle index."],
    [8, "We compare the middle value to our target."],
    [12, "If our target is smaller, we move the left pointer up."],
    [16, "If the target is larger, we move the right pointer down."],
    [20, "Let's try a quick hypothetical example."],
    [25, "We are searching for a number for in a list."],
  ] as const;
  p.captions = samples.map(([start, text], i) => ({
    id: `algorithm-${i}`,
    start,
    end: samples[i + 1]?.[0] ?? 30,
    text,
  }));
  const scene = p.scenes[0]!;
  const state = (time: number, reduced = false) =>
    binarySearchFrameState(p, scene, time, reduced);
  const preview = (time: number) =>
    editorialFrameSvg(
      p,
      scene,
      time,
      p.captions.find((c) => c.start <= time && time < c.end),
    );
  expect(editorialAsset(p, scene)).toBe("binary-search");
  expect(preview(2)).toContain("Target 4");
  expect(preview(5)).toContain("mid = floor((0 + 8) / 2) = 4");
  expect(preview(9)).toContain("4 &lt; 5");
  expect(state(14)).toMatchObject({ target: 4, high: 3, low: 0, shrink: 1 });
  expect(preview(14)).toContain("Keep left · R = mid − 1");
  expect(state(16.1).slide).toBeLessThan(state(16.4).slide);
  expect(state(18)).toMatchObject({ target: 4, high: 3, low: 2, shrink: 1 });
  expect(preview(18)).toContain("Keep right · L = mid + 1");
  expect(preview(29)).toContain("Found 4 at index 3");
  expect(state(16.1, true).slide).toBe(1);
  expect((await renderer().preview(f.manifest, 18)).length).toBeGreaterThan(
    2500,
  );
  expect(
    binaryProbes([1, 2, 3, 4, 5, 6, 7, 8, 9], 4).map(({ value }) => value),
  ).toEqual([5, 2, 3, 4]);
  expect(
    editorialVisual(
      "A sorted array of survey data.",
      "A sorted array of survey data.",
      "none",
    ).assetKey,
  ).toBe("concept");
});
