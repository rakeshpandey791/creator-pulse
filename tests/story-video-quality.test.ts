import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import sharp from "sharp";
import { shortFormGuidance, validateScript } from "@creator-pulse/ai";
import {
  composeSpokenScript,
  EDITORIAL_VIDEO_STYLE,
  fallbackStoryboard,
  storyboardTimeline,
  type Storyboard,
} from "@creator-pulse/contracts";
import { SvgFfmpegVideoRenderer } from "@creator-pulse/video";
import {
  editorialAsset,
  editorialFrameSvg,
  editorialScene,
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
