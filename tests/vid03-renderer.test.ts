import { describe, expect, it } from "vitest";
import sharp from "sharp";
import {
  SvgFfmpegVideoRenderer,
  validateManifest,
} from "../packages/video/src/renderer.js";
import { planScenes } from "../packages/video/src/planner.js";
import { diagramSvg } from "../packages/video/src/templates.js";
import { renderFixture } from "./fixtures/vid03.js";

const renderer = () =>
  new SvgFfmpegVideoRenderer({
    ffmpeg: "/not-used",
    ffprobe: "/not-used",
    encoder: "libopenh264",
  });
describe("VID-03 deterministic diagram renderer", () => {
  it("renders conservative default labels for a longer English speech paragraph without dropping source text", async () => {
    const { manifest } = renderFixture();
    const text =
      "And so my fellow Americans ask not what your country can do for you ask what you can do for your country. My fellow citizens of the world ask not what America will do for you but what together we can do for the freedom of man.";
    manifest.project.script.content = text;
    manifest.project.scenes = planScenes(manifest.project.script);
    manifest.project.captions = [
      {
        id: "speech-caption",
        start: 0,
        end: 30,
        text: "Ask what you can do for your country.",
      },
    ];
    const video = renderer();
    for (const scene of manifest.project.scenes)
      await expect(
        video.preview(manifest, (scene.start + scene.end) / 2),
      ).resolves.toBeInstanceOf(Buffer);
    expect(
      manifest.project.scenes
        .flatMap((scene) => [scene.title, ...scene.labels])
        .join("")
        .replaceAll(/\s/gu, ""),
    ).toBe(text.replaceAll(/\s/gu, ""));
  });
  it("plans from approved text without models, new claims, chart values or dropped text", () => {
    const text = "फ़ोन को थोड़ा दूर रखें। अपना पहला काम चुनें। छोटा ब्रेक लें।";
    const scenes = planScenes({ content: text, durationSeconds: 30 });
    expect(planScenes({ content: text, durationSeconds: 30 })).toEqual(scenes);
    expect(
      scenes
        .flatMap((scene) => [scene.title, ...scene.labels])
        .join("")
        .replaceAll(/\s/gu, ""),
    ).toBe(text.replaceAll(/\s/gu, ""));
    expect(scenes[0]!.start).toBe(0);
    expect(scenes.at(-1)!.end).toBe(30);
    expect(
      planScenes({ content: text, durationSeconds: 31 }, 30).at(-1)!.end,
    ).toBe(30);
    expect(() =>
      planScenes({ content: "x".repeat(12000), durationSeconds: 30 }),
    ).toThrow("too long");
  });
  it("rejects ownership/version mismatches, gaps, out-of-range captions and duration tampering", () => {
    const { manifest } = renderFixture();
    expect(validateManifest(manifest).scenes).toHaveLength(5);
    const invalid = [
      () => {
        manifest.narration.creatorId = "other";
      },
      () => {
        manifest.project.templateVersion = "unknown" as never;
      },
      () => {
        manifest.project.scenes[1]!.start += 1;
      },
      () => {
        manifest.project.captions[0]!.end = 61;
      },
      () => {
        manifest.narration.durationSeconds = 61;
      },
    ];
    for (const mutate of invalid) {
      const original = structuredClone(manifest);
      mutate();
      expect(() => validateManifest(manifest)).toThrow();
      Object.assign(manifest, original);
    }
  });
  it("renders all five template previews with native-script text, safe dimensions and deterministic PNGs", async () => {
    const { manifest } = renderFixture();
    const video = renderer();
    for (const time of [3, 9, 15, 21, 27]) {
      const frame = await video.preview(manifest, time);
      const info = await sharp(frame).metadata();
      expect([info.width, info.height]).toEqual([720, 1280]);
      expect(await video.preview(manifest, time)).toEqual(frame);
    }
    expect(await video.preview(manifest, 1)).not.toEqual(
      await video.preview(manifest, 3),
    );
  }, 15000);
  it("escapes Pango markup and rejects executable content, unsupported glyph profiles and overflowing labels", async () => {
    const { manifest } = renderFixture();
    const video = renderer();
    manifest.project.scenes[0]!.title = "Focus & break";
    await expect(video.preview(manifest, 1)).resolves.toBeInstanceOf(Buffer);
    manifest.project.scenes[0]!.title = "<script>alert(1)</script>";
    await expect(video.preview(manifest, 1)).rejects.toThrow();
    manifest.project.scenes[0]!.title = "مرحبا";
    await expect(video.preview(manifest, 1)).rejects.toThrow("font profile");
    manifest.project.scenes[0]!.title = "Title";
    manifest.project.scenes[0]!.labels = ["W".repeat(80)];
    await expect(video.preview(manifest, 1)).rejects.toThrow("too long");
  }, 15000);
  it("rejects narration tampering before invoking an external executable", async () => {
    const { manifest, bytes } = renderFixture();
    bytes[100] = 17;
    await expect(renderer().render(manifest, bytes)).rejects.toThrow(
      "immutable manifest",
    );
  });
  it("supports reduced motion and rejects invalid geometry inputs", async () => {
    expect(diagramSvg("opening", 1, 0.1, true)).toBe(
      diagramSvg("opening", 1, 0.9, true),
    );
    expect(() => diagramSvg("steps", 1e9, 0)).toThrow();
    expect(() => diagramSvg("html" as never, 0, 0)).toThrow();
  });
});
