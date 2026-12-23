import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import sharp from "sharp";
import { shortFormGuidance, validateScript } from "@creator-pulse/ai";
import {
  composeSpokenScript,
  completeVisualPlan,
  EDITORIAL_VIDEO_STYLE,
  fallbackStoryboard,
  parseSemanticStoryboard,
  storyboardTimeline,
  type Storyboard,
} from "@creator-pulse/contracts";
import { SvgFfmpegVideoRenderer } from "@creator-pulse/video";
import {
  editorialAsset,
  editorialFrameSvg,
  editorialScene,
  timedEditorialScene,
} from "@creator-pulse/video/editorial-motion";
import { renderFixture } from "./fixtures/vid03.js";

function fixture(content: string) {
  const f = renderFixture(30);
  const project = f.manifest.project;
  project.script.content = content;
  project.script.sourceHash = createHash("sha256")
    .update(content)
    .digest("hex");
  project.templateVersion = EDITORIAL_VIDEO_STYLE;
  const board: Storyboard = {
    version: "storyboard-v2",
    cacheKey: "0".repeat(64),
    sourceHash: project.script.sourceHash,
    mode: "fallback",
    provider: "none",
    timing: "provisional",
    narrationHash: null,
    phraseRefs: [],
    beats: fallbackStoryboard(content),
  };
  project.storyboard = board;
  project.scenes = storyboardTimeline(board, content, 30).scenes;
  project.captions = project.scenes.map((scene, i) => ({
    id: `caption-${i}`,
    text: content
      .slice(board.beats[i]!.sourceStart, board.beats[i]!.sourceEnd)
      .trim(),
    start: scene.start,
    end: scene.end,
  }));
  return f;
}

it("makes a natural read-aloud brief and removes repeated spoken text without dropping different facts", () => {
  expect(shortFormGuidance("hinglish", 30)).toContain("Latin script");
  expect(shortFormGuidance("en", 60)).toContain("102–141 spoken words");
  expect(shortFormGuidance("hi", 30)).toContain(
    "Keep the names of dishes, places and other entities recognizable",
  );
  const input = {
    language: "hi",
    platform: "instagram",
    durationSeconds: 45,
    outputs: ["script"] as const,
    tone: "conversational",
    prompt: "fixture",
  };
  const hook = "बारिश के बाद गड्ढे का पानी कहाँ जाता है?";
  const cta = "अगली बारिश के बाद ध्यान से देखिए।";
  const body = validateScript(
    {
      ...input,
      hooks: [hook],
      script: `${hook} पानी जलवाष्प बन सकता है।\n\nपानी जलवाष्प बन सकता है। कुछ पानी मिट्टी में भी समा जाता है।\n\n${cta}`,
      cta,
    },
    input,
  ).script;
  expect(composeSpokenScript(hook, body, cta)).toBe(
    `${hook} पानी जलवाष्प बन सकता है।\n\nकुछ पानी मिट्टी में भी समा जाता है।\n\n${cta}`,
  );
  expect(composeSpokenScript("First line.", "The body.", "One action.")).toBe(
    "First line.\n\nThe body.\n\nOne action.",
  );
});

it("animates the locally relevant processes and avoids water-cycle graphics for an unrelated rain forecast", () => {
  const content =
    "जल चक्र में पानी जलवाष्प बनकर ऊपर उठता है। ठंडी हवा में जलवाष्प छोटी बूँदों में बदलती है। बारिश का पानी बहकर नदी में जाता है।";
  const {
    manifest: { project },
  } = fixture(content);
  expect(project.scenes.map((scene) => editorialAsset(project, scene))).toEqual(
    ["water-cycle", "water-cycle", "water-cycle"],
  );
  const scene = project.scenes[0]!;
  const pixels = editorialFrameSvg(project, scene, 1);
  expect(pixels).not.toBe(editorialFrameSvg(project, scene, 2));
  expect(editorialFrameSvg(project, scene, 1, undefined, true)).toBe(
    editorialFrameSvg(project, scene, 2, undefined, true),
  );
  expect(editorialAsset(project, project.scenes[1]!)).not.toBe("concept");
  const unrelated = fixture("Will it rain tomorrow?").manifest.project;
  expect(editorialAsset(unrelated, unrelated.scenes[0]!)).toBe("concept");
});

it("keeps paragraphs with different visual actions as distinct scenes", () => {
  const paragraphs = [
    "पानी जलवाष्प बनकर ऊपर उठता है। इसे वाष्पीकरण कहते हैं।",
    "जलवाष्प ठंडी होकर बूँदें बनाती है। इसे संघनन कहते हैं।",
    "बड़ी बूँदें बारिश बनकर गिरती हैं।",
  ];
  const text = paragraphs.join("\n\n");
  expect(
    fallbackStoryboard(text).map(({ sourceStart, sourceEnd }) =>
      text.slice(sourceStart, sourceEnd).trim(),
    ),
  ).toEqual(paragraphs);
});

it("preserves source identity for the following scene after an aligned caption merges two beats", () => {
  const content =
    "Put your phone away. Close the inbox. Roll your shoulders slowly.";
  const {
    manifest: { project },
  } = fixture(content);
  const aligned = storyboardTimeline(project.storyboard!, content, 30, [
    {
      id: "left",
      text: "Put your phone away. Close the inbox.",
      start: 0,
      end: 18,
    },
    { id: "right", text: "Roll your shoulders slowly.", start: 18, end: 30 },
  ]);
  expect(aligned.timing).toBe("phrase_aligned");
  expect(aligned.scenes.map(({ id }) => id)).toEqual(["story-1", "story-3"]);
  expect(editorialAsset(project, aligned.scenes[1]!)).toBe("shoulder-roll");
  expect(editorialScene(project, aligned.scenes[1]!).labels).toEqual([
    "Roll your shoulders",
  ]);
});

it("shows literal comparisons instead of keywords and composes the same native-text frame as export", async () => {
  const f = fixture("Paper notes versus voice notes.");
  const p = f.manifest.project;
  const s = p.scenes[0]!;
  expect(editorialScene(p, s)).toMatchObject({
    template: "comparison",
    labels: ["Paper notes", "voice notes"],
  });
  const r = new SvgFfmpegVideoRenderer({
    ffmpeg: "/unused",
    ffprobe: "/unused",
    encoder: "libopenh264",
  });
  const time = 2;
  const browserFrame = await sharp(
    Buffer.from(editorialFrameSvg(p, s, time, p.captions[0])),
  )
    .composite([{ input: await r.previewForeground(f.manifest, time) }])
    .removeAlpha()
    .raw()
    .toBuffer();
  const preview = await sharp(await r.preview(f.manifest, time))
    .removeAlpha()
    .raw()
    .toBuffer();
  expect(browserFrame.equals(preview)).toBe(true);
});

it("illustrates the cooking verbs in narration order, including multiple actions within one Hindi caption", () => {
  const content = [
    "सत्तू में सरसों का तेल, नींबू, अदरक और हरी मिर्च मिलाएँ।",
    "गेहूँ का आटा बेलें, सत्तू भरें और लिट्टी को गोल करके बंद करें।",
    "लिट्टी को चारों तरफ से सुनहरा और कुरकुरा होने तक भूनें।",
    "अब बैंगन और टमाटर भूनें, फिर उनका छिलका उतारें।",
    "भुने बैंगन और टमाटर को नमक और सरसों के तेल के साथ मसलकर चोखा बनाएँ।",
    "गरम लिट्टी पर घी लगाएँ और उसे चोखे के साथ परोसें।",
  ].join("\n\n");
  const {
    manifest: { project },
  } = fixture(content);
  const generated = [
    [[0.4, "combine"]],
    [
      [0.11, "roll"],
      [0.54, "fill"],
      [0.92, "seal"],
    ],
    [[0.55, "heat"]],
    [
      [0.2, "heat"],
      [0.9, "peel"],
    ],
    [[0.6, "mash"]],
    [
      [0.3, "finish"],
      [0.89, "serve"],
    ],
  ] as const;
  generated.forEach((cues, index) => {
    const scene = project.scenes[index]!;
    expect(editorialAsset(project, scene)).toBe("cooking-action");
    for (const [progress, action] of cues) {
      const time = scene.start + (scene.end - scene.start) * progress;
      expect(
        editorialFrameSvg(project, scene, time, project.captions[index]),
      ).toContain(`data-cooking-action="${action}"`);
    }
  });
});

it("reuses cooking actions across dishes and respects phrase boundaries in grouped scenes", () => {
  const {
    manifest: { project },
  } = fixture("Boil the potatoes. Peel the potatoes. Mash them for the soup.");
  const first = project.scenes[0]!;
  project.scenes = [{ ...first, end: 30 }];
  project.storyboard = { ...project.storyboard!, timing: "phrase_aligned" };
  project.captions = [
    { id: "boil", start: 0, end: 9, text: "Boil the potatoes." },
    { id: "peel", start: 9, end: 17, text: "Peel the potatoes." },
    { id: "mash", start: 17, end: 30, text: "Mash them for the soup." },
  ];
  const boil = editorialFrameSvg(
    project,
    project.scenes[0]!,
    5,
    project.captions[0],
  );
  expect(boil).toContain('data-cooking-action="heat"');
  expect(boil).toContain("#7DAFAD");
  expect(
    editorialFrameSvg(project, project.scenes[0]!, 13, project.captions[1]),
  ).toContain('data-cooking-action="peel"');
  expect(
    editorialFrameSvg(project, project.scenes[0]!, 22, project.captions[2]),
  ).toContain('data-cooking-action="mash"');
  const generic = fixture(
    "Write down the most important task, then set a timer.",
  ).manifest.project;
  expect(editorialAsset(generic, generic.scenes[0]!)).not.toBe(
    "cooking-action",
  );
});

it("connects narrated cause and effect with source-grounded labels on unfamiliar topics", () => {
  const {
    manifest: { project },
  } = fixture(
    "The sensor detects motion, which causes the hallway lights to turn on.",
  );
  expect(editorialScene(project, project.scenes[0]!)).toMatchObject({
    template: "steps",
    labels: ["The sensor detects motion", "the hallway lights to turn on"],
  });
});

it("composes planned diagrams across topics and advances source-grounded nodes as they are spoken", () => {
  const content =
    "A sensor detects motion, then the hallway lights turn on. A paper receipt stays in your pocket, while a digital receipt goes to your inbox.";
  const {
    manifest: { project },
  } = fixture(content);
  const beats = parseSemanticStoryboard(
    {
      scenes: [
        {
          from: 0,
          to: 1,
          assetKey: "none",
          visual: {
            layout: "flow",
            nodes: [
              { quote: "sensor detects motion", glyph: "signal" },
              { quote: "hallway lights turn on", glyph: "spark" },
            ],
          },
        },
        {
          from: 1,
          to: 2,
          assetKey: "none",
          visual: {
            layout: "comparison",
            nodes: [
              { quote: "A paper receipt", glyph: "document" },
              { quote: "a digital receipt", glyph: "message" },
            ],
          },
        },
      ],
    },
    content,
  );
  project.storyboard = { ...project.storyboard!, beats };
  const captions = [{ id: "merged", start: 0, end: 30, text: content }];
  const aligned = storyboardTimeline(project.storyboard, content, 30, captions);
  project.storyboard = {
    ...project.storyboard,
    timing: aligned.timing,
    phraseRefs: aligned.phraseRefs,
  };
  project.scenes = aligned.scenes;
  project.captions = captions;
  expect(project.scenes).toHaveLength(1);
  const early = timedEditorialScene(project, project.scenes[0]!, 2);
  const later = timedEditorialScene(project, project.scenes[0]!, 23);
  expect(early.id).toBe("story-1");
  expect(later.id).toBe("story-2");
  expect(editorialScene(project, early).labels).toEqual([
    "sensor detects motion",
    "hallway lights turn on",
  ]);
  expect(editorialFrameSvg(project, early, 2, captions[0])).toContain(
    'data-visual-layout="flow" data-active-node="0"',
  );
  expect(
    editorialFrameSvg(project, early, early.end - 0.01, captions[0]),
  ).toContain('data-visual-layout="flow" data-active-node="1"');
  expect(editorialFrameSvg(project, later, 23, captions[0])).toContain(
    'data-visual-layout="comparison"',
  );
});

it("rejects fabricated visual ingredients and keeps rain and collection distinct", () => {
  const content =
    "Cloud droplets grow heavy and fall as rain. Water collects in lakes and oceans, and the water cycle restarts.";
  expect(() =>
    parseSemanticStoryboard(
      {
        scenes: [
          {
            from: 0,
            to: 2,
            assetKey: "none",
            visual: {
              layout: "focus",
              nodes: [{ quote: "A desert bloom", glyph: "plant" }],
            },
          },
        ],
      },
      content,
    ),
  ).toThrow(/quote/);
  const {
    manifest: { project },
  } = fixture(content);
  const rain = project.scenes[0]!,
    collection = project.scenes[1]!;
  expect(editorialFrameSvg(project, rain, rain.start + 2)).toContain(
    '<g opacity="0.96"><path',
  );
  expect(
    editorialFrameSvg(project, collection, collection.start + 2),
  ).toContain('data-water-collection="true"');
});

it.each([
  [
    "At dusk, the timer counts down and the lamp goes out.",
    "timer",
    "clock",
    "the lamp goes out",
    "light-off",
    "data-light-state",
    "off",
  ],
  [
    "If the book is checked out, your request joins the waiting list.",
    "book",
    "book",
    "joins the waiting list",
    "join-queue",
    "data-queue-state",
    "joined",
  ],
] as const)(
  "shows the narrated outcome even when the proposed plan only names the setup",
  (content, before, glyph, after, effect, state, value) => {
    const {
      manifest: { project },
    } = fixture(content);
    const beat = project.storyboard!.beats[0]!;
    beat.visual = completeVisualPlan(content, {
      layout: "focus",
      nodes: [{ quote: before, glyph }],
    });
    expect(beat.visual?.nodes.map(({ quote }) => quote)).toEqual([
      before,
      after.replace(/^the /, ""),
    ]);
    const scene = project.scenes[0]!,
      caption = project.captions[0]!;
    const start = editorialFrameSvg(project, scene, 2, caption);
    const finish = editorialFrameSvg(project, scene, 29.5, caption);
    expect(start).toContain('data-active-node="0"');
    expect(finish).toContain('data-active-node="1"');
    expect(finish).toContain(`data-visual-outcome="${effect}"`);
    expect(finish).toContain(`${state}="${value}"`);
    expect(start).not.toContain(`${state}="${value}"`);
  },
);
