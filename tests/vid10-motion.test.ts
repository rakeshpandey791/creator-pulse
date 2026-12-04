import { expect, it } from "vitest";
import sharp from "sharp";
import {
  motionFrameSvg,
  motionOverlaySvg,
  sceneAsset,
} from "../packages/video/src/motion.js";
import { SvgFfmpegVideoRenderer } from "../packages/video/src/renderer.js";
import { renderFixture } from "./fixtures/vid03.js";
import { type StoryboardAsset } from "@creator-pulse/contracts";
import { motionFixture } from "./fixtures/vid10.js";
const renderer = () =>
  new SvgFfmpegVideoRenderer({
    ffmpeg: "/not-used",
    ffprobe: "/not-used",
    encoder: "libopenh264",
  });
it("uses grounded asset keys, avoids unrelated icons and rejects arbitrary SVG/URL inputs", () => {
  const { manifest } = motionFixture();
  expect(
    manifest.project.scenes.map((s) => sceneAsset(manifest.project, s)),
  ).toEqual([
    "phone",
    "notebook",
    "ingredients",
    "savings",
    "sequence",
    "none",
  ]);
  expect(() =>
    motionOverlaySvg("https://bad" as StoryboardAsset, "opening", 0, 1),
  ).toThrow();
  expect(() => motionOverlaySvg("phone", "opening", 0, NaN)).toThrow();
  const scene = structuredClone(manifest.project.scenes[0]!);
  scene.title = "Invented topic";
  expect(sceneAsset(manifest.project, scene)).toBe("none");
  manifest.project.storyboard!.beats[0]!.assetKey = "savings";
  expect(sceneAsset(manifest.project, manifest.project.scenes[0]!)).toBe(
    "none",
  );
});
it("animates meaningful entrances then settles; reduced motion has no temporal drift", () => {
  for (const asset of [
    "phone",
    "notebook",
    "ingredients",
    "savings",
    "sequence",
  ] as const) {
    expect(motionFrameSvg(asset, "opening", 0, 0.1)).not.toBe(
      motionFrameSvg(asset, "opening", 0, 1),
    );
    expect(motionFrameSvg(asset, "opening", 0, 4)).toBe(
      motionFrameSvg(asset, "opening", 0, 8),
    );
    expect(motionFrameSvg(asset, "opening", 0, 0.1, true)).toBe(
      motionFrameSvg(asset, "opening", 0, 8, true),
    );
  }
});
it("composes browser-safe motion and native-script foreground into exactly the exported renderer frame", async () => {
  const { manifest } = motionFixture(),
    video = renderer();
  for (let i = 0; i < 6; i++) {
    const scene = manifest.project.scenes[i]!,
      time = scene.start + 0.4;
    const foreground = await video.previewForeground(manifest, time);
    const composed = await sharp(
      Buffer.from(
        motionFrameSvg(
          sceneAsset(manifest.project, scene),
          scene.template,
          scene.labels.length,
          0.4,
        ),
      ),
    )
      .composite([{ input: foreground, left: 0, top: 0 }])
      .png()
      .toBuffer();
    expect(composed.equals(await video.preview(manifest, time))).toBe(true);
  }
});
it("renders Hindi labels, supported diagrams and legacy previews without replacing old style manifests", async () => {
  const { manifest } = motionFixture(),
    video = renderer();
  manifest.project.scenes[1]!.title = "कॉपी में एक काम लिखें";
  manifest.project.storyboard!.beats[1]!.title =
    manifest.project.scenes[1]!.title;
  manifest.project.captions[1]!.text = "आज का एक छोटा काम कॉपी में लिख लें।";
  await expect(video.preview(manifest, 6)).resolves.toBeInstanceOf(Buffer);
  for (const template of [
    "steps",
    "timeline",
    "comparison",
    "closing",
  ] as const) {
    manifest.project.scenes[1]!.template = template;
    manifest.project.scenes[1]!.labels = [
      "पहला",
      "दूसरा",
      "तीसरा",
      "चौथा",
      "पाँचवाँ",
      "छठा",
    ];
    await expect(video.preview(manifest, 6)).resolves.toBeInstanceOf(Buffer);
  }
  const old = renderFixture().manifest;
  expect(old.project.templateVersion).toBe("saffron-v1");
  await expect(video.preview(old, 1)).resolves.toBeInstanceOf(Buffer);
  await expect(video.previewForeground(old, 1)).rejects.toThrow(/saffron-v2/);
});

it("renders source-relevant monkey graphics and labelled comparisons instead of food jars or empty cards", async () => {
  const { parseSemanticStoryboard, storyboardUnits } =
    await import("@creator-pulse/contracts");
  const content =
    "बंदरों को अलग पहचानें। मैकैक खाने के लिए हाथों का इस्तेमाल करते हैं। बजाय इसके, लैंगूर या वर्वेट बंदर अलग हैं।";
  const units = storyboardUnits(content);
  const beats = parseSemanticStoryboard(
    {
      scenes: [
        { from: 0, to: 1, assetKey: "none" },
        { from: 1, to: units.length, assetKey: "ingredients" },
      ],
    },
    content,
  );
  expect(beats.map((b) => b.assetKey)).toEqual(["monkey", "monkey"]);
  expect(beats[1]!.labels).toEqual(["मैकैक", "लैंगूर या वर्वेट"]);
  const { manifest } = motionFixture();
  manifest.project.script.content = content;
  manifest.project.storyboard!.beats = beats;
  manifest.project.scenes = [
    {
      id: "a",
      start: 0,
      end: 12,
      title: beats[0]!.title,
      labels: [],
      template: "opening",
    },
    {
      id: "b",
      start: 12,
      end: 30,
      title: beats[1]!.title,
      labels: [],
      template: "comparison",
    },
  ];
  manifest.project.captions = [
    { id: "c", start: 0, end: 30, text: "बंदरों को अलग पहचानें।" },
  ];
  const { visualScene } = await import("../packages/video/src/motion.js");
  const resolved = visualScene(manifest.project, manifest.project.scenes[1]!);
  expect(resolved.labels).toEqual(["मैकैक", "लैंगूर या वर्वेट"]);
  const video = renderer();
  await expect(video.preview(manifest, 1)).resolves.toBeInstanceOf(Buffer);
  const full = await video.preview(manifest, 13);
  const fore = await video.previewForeground(manifest, 13);
  const composed = await sharp(
    Buffer.from(motionFrameSvg("monkey", "comparison", 2, 1)),
  )
    .composite([{ input: fore, left: 0, top: 0 }])
    .png()
    .toBuffer();
  expect(composed.equals(full)).toBe(true);
  expect(motionFrameSvg("monkey", "opening", 0, 0.1)).not.toBe(
    motionFrameSvg("monkey", "opening", 0, 1),
  );
});
it("never displays empty comparison containers when two source-backed labels cannot be formed", async () => {
  const { visualScene } = await import("../packages/video/src/motion.js");
  const { manifest } = motionFixture();
  const s = {
    ...manifest.project.scenes[5]!,
    template: "comparison" as const,
    labels: [],
  };
  expect(visualScene(manifest.project, s).template).toBe("opening");
  const blank = motionFrameSvg("none", "comparison", 0, 1);
  expect(blank).not.toContain('width="276"');
});
