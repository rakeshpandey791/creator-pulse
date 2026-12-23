import {
  editorialFrameSvg,
  editorialScene,
  timedEditorialScene,
  editorialAsset,
  editorialTextSlots,
} from "./editorial-motion.js";
import { motionFrameSvg, sceneAsset, visualScene } from "./motion.js";
import sharp, { type OverlayOptions } from "sharp";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { dirname } from "node:path";
import {
  VIDEO_TEMPLATE_VERSIONS,
  isEditorialVideoStyle,
  validateVideoTimeline,
  type VideoExport,
  type VideoScene,
  type VideoCaption,
} from "@creator-pulse/contracts";
import {
  captionBackground,
  diagramSvg,
  textSlots,
  type TextSlot,
} from "./templates.js";
import { mediaProcess } from "./process.js";

export type VideoManifest = VideoExport["manifest"];
export type RenderOptions = {
  ffmpeg: string;
  ffprobe: string;
  encoder: "h264_videotoolbox" | "libopenh264";
  workRoot?: string;
  fontFile?: string;
  signal?: AbortSignal;
  reducedMotion?: boolean;
  onProgress?: (completedFrames: number, totalFrames: number) => void;
};
export type RenderResult = {
  bytes: Buffer;
  sha256: string;
  durationSeconds: number;
  width: 720;
  height: 1280;
  fps: 30;
  templateVersion: VideoManifest["project"]["templateVersion"];
  frameCount: number;
};
export interface VideoRenderer {
  preview(manifest: VideoManifest, time: number): Promise<Buffer>;
  render(manifest: VideoManifest, narration: Buffer): Promise<RenderResult>;
}

function escape(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}
function sha(bytes: Buffer) {
  return createHash("sha256").update(bytes).digest("hex");
}
let configuredFont: string | undefined;
function configureFont(font: string) {
  if (configuredFont === font) return;
  if (configuredFont)
    throw new Error("Use one validated font profile per rendering process");
  const directory = mkdtempSync(join(tmpdir(), "creatorpulse-fonts-"));
  const cache = join(directory, "cache");
  mkdirSync(cache);
  const config = join(directory, "fonts.conf");
  writeFileSync(
    config,
    `<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd"><fontconfig><dir>${escape(dirname(font))}</dir><cachedir>${escape(cache)}</cachedir></fontconfig>`,
  );
  process.env.FONTCONFIG_FILE = config;
  configuredFont = font;
  process.once("exit", () =>
    rmSync(directory, { recursive: true, force: true }),
  );
}

export function validateManifest(manifest: VideoManifest) {
  const { project, narration } = manifest;
  if (
    manifest.width !== 720 ||
    manifest.height !== 1280 ||
    manifest.fps !== 30 ||
    project.schemaVersion !== 1 ||
    !VIDEO_TEMPLATE_VERSIONS.includes(project.templateVersion) ||
    narration.kind !== "narration" ||
    narration.mimeType !== "audio/wav" ||
    narration.creatorId !== project.creatorId ||
    narration.projectId !== project._id ||
    narration._id !== project.narrationMediaId ||
    project.script._id !== project.scriptRevisionId ||
    project.script.creatorId !== project.creatorId ||
    project.script.schemaVersion !== 1 ||
    !project.script.approvedAt
  )
    throw new Error("Invalid owned video manifest or template version");
  const duration = narration.durationSeconds;
  if (!Number.isFinite(duration) || duration < 30 || duration > 60)
    throw new Error("Narration must be 30–60 seconds");
  const approvedAiNarration =
    narration.synthesis?.source === "elevenlabs" &&
    narration.synthesis.scriptRevisionId === project.scriptRevisionId &&
    narration.synthesis.sourceHash === project.script.sourceHash;
  if (
    !approvedAiNarration &&
    Math.abs(project.script.durationSeconds - duration) > 2
  )
    throw new Error("Narration does not match the approved script duration");
  const timeline = validateVideoTimeline(
    project.scenes,
    project.captions,
    duration,
  );
  if (!timeline.scenes.length || !timeline.captions.length)
    throw new Error("Scenes and captions are required before rendering");
  let end = 0;
  for (const scene of timeline.scenes) {
    if (Math.abs(scene.start - end) > 0.000001)
      throw new Error("Scenes must cover the whole recording without gaps");
    end = scene.end;
  }
  if (Math.abs(end - duration) > 0.000001)
    throw new Error("Scenes must cover the whole recording without truncation");
  return timeline;
}

export class SvgFfmpegVideoRenderer implements VideoRenderer {
  private readonly font: string;
  constructor(private readonly options: RenderOptions) {
    if (!["h264_videotoolbox", "libopenh264"].includes(options.encoder))
      throw new Error("Select a validated H.264 encoder");
    this.font =
      options.fontFile ??
      fileURLToPath(
        new URL("../assets/NotoSansDevanagari.ttf", import.meta.url),
      );
    configureFont(this.font);
  }
  private async text(slot: TextSlot) {
    // This font profile supports Latin/Devanagari. Fail explicitly instead of missing-glyph output.
    if (
      /[^\p{Script=Latin}\p{Script=Devanagari}\p{Script=Common}\p{Mark}\s]/u.test(
        slot.text,
      ) ||
      /\p{Extended_Pictographic}/u.test(slot.text)
    )
      throw new Error(
        "This renderer font profile supports Latin and Devanagari text. Choose a supported font profile before export.",
      );
    for (let size = slot.fontSize; size >= slot.minFontSize; size -= 2) {
      const { data, info } = await sharp({
        text: {
          text: `<span foreground="${slot.color}">${escape(slot.text)}</span>`,
          font: `Noto Sans Devanagari ${size}`,
          fontfile: this.font,
          width: slot.width,
          align: "center",
          rgba: true,
          wrap: slot.wholeWords ? "word" : "word-char",
          spacing: 6,
        },
      })
        .png()
        .toBuffer({ resolveWithObject: true });
      if (info.width <= slot.width && info.height <= slot.height)
        return {
          input: data,
          left: slot.x + Math.floor((slot.width - info.width) / 2),
          top: slot.y + Math.floor((slot.height - info.height) / 2),
        } satisfies OverlayOptions;
    }
    throw new Error(
      "A scene label or caption is too long to fit legibly. Shorten it before exporting.",
    );
  }
  private async layer(
    scene: VideoScene,
    caption?: VideoCaption,
    modern = false,
    typography = false,
    editorial?: VideoManifest["project"],
  ) {
    const slots = editorial
      ? editorialTextSlots(
          scene,
          caption?.text,
          editorialAsset(editorial, scene),
          editorial.templateVersion,
        )
      : textSlots(
          scene.template,
          scene.title,
          scene.labels,
          caption?.text,
          modern,
          typography,
        );
    const overlays: OverlayOptions[] = caption
      ? [{ input: captionBackground, left: 0, top: 0 }]
      : [];
    for (const slot of slots) overlays.push(await this.text(slot));
    return sharp({
      create: {
        width: 720,
        height: 1280,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .composite(overlays)
      .png()
      .toBuffer();
  }
  private at(manifest: VideoManifest, time: number) {
    if (
      !Number.isFinite(time) ||
      time < 0 ||
      time >= manifest.narration.durationSeconds
    )
      throw new Error("Preview time is outside the recording");
    const scene = manifest.project.scenes.find(
      (item) => time >= item.start && time < item.end,
    );
    if (!scene) throw new Error("No scene at preview time");
    const caption = manifest.project.captions.find(
      (item) => time >= item.start && time < item.end,
    );
    return {
      scene: isEditorialVideoStyle(manifest.project.templateVersion)
        ? editorialScene(
            manifest.project,
            timedEditorialScene(manifest.project, scene, time),
          )
        : manifest.project.templateVersion === "saffron-v2"
          ? visualScene(manifest.project, scene)
          : scene,
      caption,
    };
  }
  private async frame(
    scene: VideoScene,
    time: number,
    layer: Buffer,
    manifest: VideoManifest,
    opaque = false,
  ) {
    const frame = sharp(
      Buffer.from(
        isEditorialVideoStyle(manifest.project.templateVersion)
          ? editorialFrameSvg(
              manifest.project,
              scene,
              time,
              manifest.project.captions.find(
                (c) => c.start <= time && time < c.end,
              ),
              Boolean(this.options.reducedMotion),
            )
          : manifest.project.templateVersion === "saffron-v2"
            ? motionFrameSvg(
                sceneAsset(manifest.project, scene),
                scene.template,
                scene.labels.length,
                time - scene.start,
                this.options.reducedMotion,
              )
            : diagramSvg(
                scene.template,
                scene.labels.length,
                (time - scene.start) / (scene.end - scene.start),
                this.options.reducedMotion,
              ),
      ),
    ).composite([{ input: layer, left: 0, top: 0 }]);
    if (opaque) frame.removeAlpha();
    return frame.png().toBuffer();
  }

  private async verifyExportFrames(
    directory: string,
    output: string,
    duration: number,
  ) {
    for (const second of [0, Math.floor(duration / 2)]) {
      const original = join(
        directory,
        `${String(second * 30).padStart(6, "0")}.png`,
      );
      const decoded = join(directory, `decoded-${second}.png`);
      await mediaProcess(
        this.options.ffmpeg,
        [
          "-y",
          "-v",
          "error",
          "-ss",
          String(second),
          "-protocol_whitelist",
          "file,pipe",
          "-i",
          output,
          "-frames:v",
          "1",
          "-threads",
          "1",
          decoded,
        ],
        this.options.signal,
        15000,
      );
      const [expected, actual] = await Promise.all([
        sharp(original).removeAlpha().raw().toBuffer(),
        sharp(decoded).removeAlpha().raw().toBuffer(),
      ]);
      if (expected.length !== actual.length)
        throw new Error("Export frames differ from the rendered frame size");
      let difference = 0;
      for (let channel = 0; channel < expected.length; channel++)
        difference += Math.abs(expected[channel]! - actual[channel]!);
      if (difference / expected.length > 10)
        throw new Error("Export colors differ from the rendered frames");
    }
  }
  async preview(manifest: VideoManifest, time: number) {
    validateManifest(manifest);
    const { scene, caption } = this.at(manifest, time);
    return this.frame(
      scene,
      time,
      await this.layer(
        scene,
        caption,
        manifest.project.templateVersion === "saffron-v2",
        sceneAsset(manifest.project, scene) === "none" &&
          ["opening", "closing"].includes(scene.template),
        isEditorialVideoStyle(manifest.project.templateVersion)
          ? manifest.project
          : undefined,
      ),
      manifest,
    );
  }
  async previewForeground(manifest: VideoManifest, time: number) {
    validateManifest(manifest);
    if (manifest.project.templateVersion === "saffron-v1")
      throw Error("Animated foreground requires saffron-v2");
    const { scene, caption } = this.at(manifest, time);
    return this.layer(
      scene,
      caption,
      true,
      sceneAsset(manifest.project, scene) === "none" &&
        ["opening", "closing"].includes(scene.template),
      isEditorialVideoStyle(manifest.project.templateVersion)
        ? manifest.project
        : undefined,
    );
  }
  private async probe(path: string, forceWav = false) {
    const json = await mediaProcess(
      this.options.ffprobe,
      [
        "-v",
        "error",
        "-protocol_whitelist",
        "file,pipe",
        ...(forceWav ? ["-f", "wav"] : []),
        "-show_streams",
        "-show_format",
        "-of",
        "json",
        path,
      ],
      this.options.signal,
      15000,
    );
    return JSON.parse(json) as {
      streams: Array<{
        codec_type: string;
        codec_name: string;
        width?: number;
        height?: number;
        pix_fmt?: string;
        duration?: string;
        r_frame_rate?: string;
        nb_frames?: string;
      }>;
      format: { duration: string };
    };
  }
  async render(
    manifest: VideoManifest,
    narration: Buffer,
  ): Promise<RenderResult> {
    validateManifest(manifest);
    if (
      narration.length !== manifest.narration.bytes ||
      sha(narration) !== manifest.narration.sha256 ||
      narration.length > 10 * 1024 * 1024
    )
      throw new Error("Narration bytes do not match the immutable manifest");
    const version = await mediaProcess(
      this.options.ffmpeg,
      ["-version"],
      this.options.signal,
      15000,
    );
    if (
      version.includes("--enable-nonfree") ||
      version.includes("--enable-gpl")
    )
      throw new Error(
        "Use the validated LGPL FFmpeg build for this renderer profile",
      );
    const encoders = await mediaProcess(
      this.options.ffmpeg,
      ["-encoders"],
      this.options.signal,
      15000,
    );
    if (
      !encoders
        .split("\n")
        .some((line) => line.split(/\s+/u).includes(this.options.encoder))
    )
      throw new Error(
        "The configured H.264 encoder is unavailable. Install the validated video toolchain.",
      );
    const root = resolve(this.options.workRoot ?? tmpdir());
    await mkdir(root, { recursive: true });
    const directory = await mkdtemp(join(root, "creatorpulse-render-"));
    try {
      const audioPath = join(directory, "narration.wav");
      await writeFile(audioPath, narration, { mode: 0o600 });
      const audio = await this.probe(audioPath, true);
      const duration = Number(audio.format.duration);
      if (
        audio.streams.length !== 1 ||
        audio.streams[0]?.codec_type !== "audio" ||
        !["pcm_s16le", "pcm_s24le", "pcm_s32le"].includes(
          audio.streams[0].codec_name,
        ) ||
        !Number.isFinite(duration) ||
        Math.abs(duration - manifest.narration.durationSeconds) > 0.001
      )
        throw new Error(
          "Measured narration does not match manifest duration or supported PCM format",
        );
      const frameCount = Math.ceil(duration * 30);
      const layers = new Map<string, Buffer>();
      for (let index = 0; index < frameCount; index++) {
        this.options.signal?.throwIfAborted();
        const time = index / 30;
        const { scene, caption } = this.at(manifest, time);
        const key = `${scene.id}:${caption?.id ?? "none"}`;
        let layer = layers.get(key);
        if (!layer) {
          layer = await this.layer(
            scene,
            caption,
            manifest.project.templateVersion === "saffron-v2",
            sceneAsset(manifest.project, scene) === "none" &&
              ["opening", "closing"].includes(scene.template),
            isEditorialVideoStyle(manifest.project.templateVersion)
              ? manifest.project
              : undefined,
          );
          layers.set(key, layer);
        }
        await writeFile(
          join(directory, `${String(index).padStart(6, "0")}.png`),
          await this.frame(scene, time, layer, manifest, true),
        );
        this.options.onProgress?.(index + 1, frameCount);
      }
      const output = join(directory, "video.mp4");
      await mediaProcess(
        this.options.ffmpeg,
        [
          "-y",
          "-v",
          "error",
          "-protocol_whitelist",
          "file,pipe",
          "-framerate",
          "30",
          "-i",
          join(directory, "%06d.png"),
          "-protocol_whitelist",
          "file,pipe",
          "-f",
          "wav",
          "-i",
          audioPath,
          "-map",
          "0:v:0",
          "-map",
          "1:a:0",
          "-filter_threads",
          "1",
          "-vf",
          "scale=flags=accurate_rnd+bitexact:out_color_matrix=bt709,format=yuv420p",
          "-c:v",
          this.options.encoder,
          "-b:v",
          "2500k",
          "-pix_fmt",
          "yuv420p",
          "-colorspace",
          "bt709",
          "-color_primaries",
          "bt709",
          "-color_trc",
          "bt709",
          "-threads",
          "2",
          "-c:a",
          "aac",
          "-b:a",
          "128k",
          "-use_editlist",
          "0",
          "-movflags",
          "+faststart",
          output,
        ],
        this.options.signal,
        180000,
      );
      const inspected = await this.probe(output);
      const video = inspected.streams.find(
        (stream) => stream.codec_type === "video",
      );
      const sound = inspected.streams.find(
        (stream) => stream.codec_type === "audio",
      );
      if (
        inspected.streams.length !== 2 ||
        video?.codec_name !== "h264" ||
        video.width !== 720 ||
        video.height !== 1280 ||
        video.pix_fmt !== "yuv420p" ||
        video.r_frame_rate !== "30/1" ||
        Number(video.nb_frames) !== frameCount ||
        sound?.codec_name !== "aac" ||
        // The AAC priming samples remain in the timeline without an edit list.
        !(Math.abs(Number(sound.duration) - duration) <= 0.15) ||
        !(Math.abs(Number(inspected.format.duration) - duration) <= 0.15)
      )
        throw new Error("Export failed video/audio/duration inspection");
      await this.verifyExportFrames(directory, output, duration);
      const bytes = await readFile(output);
      if (bytes.length > 64 * 1024 * 1024)
        throw new Error("Export exceeds the pilot file size limit");
      return {
        bytes,
        sha256: sha(bytes),
        durationSeconds: duration,
        width: 720,
        height: 1280,
        fps: 30,
        frameCount,
        templateVersion: manifest.project.templateVersion,
      };
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }
}
