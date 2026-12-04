import { readFile, writeFile, mkdir, stat } from "node:fs/promises";
import { resolve, join } from "node:path";
import { createHash } from "node:crypto";
import sharp from "sharp";
import {
  storyboardAssets,
  storyboardTimeline,
  storyboardUnits,
  parseSemanticStoryboard,
} from "@creator-pulse/contracts";
import {
  SvgFfmpegVideoRenderer,
  analyzeNormalizedWav,
  captionsFromCharacterAlignment,
} from "@creator-pulse/video";
import {
  motionFrameSvg,
  sceneAsset,
  visualScene,
} from "@creator-pulse/video/motion";
import { mediaProcess } from "../packages/video/src/process.js";
import { videoCandidateHash } from "./lib/video-candidate.mjs";
import {
  VID12_CASES,
  integratedVideoFixture,
} from "../tests/fixtures/vid12.js";
async function main() {
  const out = resolve(".ci-artifacts/vid12");
  await mkdir(out, { recursive: true });
  const candidateHash = videoCandidateHash(),
    ffmpeg =
      process.env.VIDEO_FFMPEG_PATH ??
      resolve(".ci-artifacts/vid03/ffmpeg-8.0.1/ffmpeg"),
    ffprobe =
      process.env.VIDEO_FFPROBE_PATH ??
      resolve(".ci-artifacts/vid03/ffmpeg-8.0.1/ffprobe");
  const encoder = process.env.VIDEO_H264_ENCODER ?? "h264_videotoolbox";
  if (encoder !== "h264_videotoolbox" && encoder !== "libopenh264")
    throw Error("Unsupported encoder");
  const renderer = new SvgFfmpegVideoRenderer({
    ffmpeg,
    ffprobe,
    encoder,
    workRoot: out,
  });
  const report = {
    version: 1,
    recordedAt: new Date().toISOString(),
    candidateHash,
    providerCalls: 0,
    audioEvidence:
      "Synthetic tone in all six cases; not creator speech, TTS or pronunciation evidence",
    cases: [] as Record<string, unknown>[],
  };
  const thumbnails: Buffer[] = [];
  for (const entry of VID12_CASES) {
    const { manifest, bytes } = integratedVideoFixture(entry),
      name = `${entry.source}-${entry.seconds}-${entry.topic}`,
      file = join(out, name + ".mp4"),
      started = performance.now();
    const rendered = await renderer.render(manifest, bytes);
    await writeFile(file, rendered.bytes);
    const probe = JSON.parse(
      await mediaProcess(ffprobe, [
        "-v",
        "error",
        "-show_streams",
        "-show_format",
        "-of",
        "json",
        file,
      ]),
    );
    const v = probe.streams.find((s) => s.codec_type === "video"),
      a = probe.streams.find((s) => s.codec_type === "audio");
    if (
      v?.codec_name !== "h264" ||
      v.width !== 720 ||
      v.height !== 1280 ||
      v.r_frame_rate !== "30/1" ||
      a?.codec_name !== "aac" ||
      Math.abs(Number(probe.format.duration) - entry.seconds) > 0.15
    )
      throw Error("Invalid encoded output");
    let maxPreviewError = 0;
    for (const time of [
      0.2,
      entry.seconds / 3 + 0.8,
      (entry.seconds * 2) / 3 + 1,
    ]) {
      const png = join(out, name + `-${time.toFixed(1)}.png`);
      await mediaProcess(ffmpeg, [
        "-y",
        "-v",
        "error",
        "-ss",
        String(time),
        "-i",
        file,
        "-frames:v",
        "1",
        png,
      ]);
      const decoded = await sharp(png).removeAlpha().raw().toBuffer(),
        preview = await renderer.preview(manifest, time),
        expected = await sharp(preview).removeAlpha().raw().toBuffer();
      let diff = 0;
      for (let i = 0; i < decoded.length; i++)
        diff += Math.abs(decoded[i]! - expected[i]!);
      maxPreviewError = Math.max(maxPreviewError, diff / decoded.length);
      if (maxPreviewError > 5)
        throw Error("Decoded export differs from preview");
      const scene = visualScene(
        manifest.project,
        manifest.project.scenes.find((s) => s.start <= time && time < s.end)!,
      );
      const composed = await sharp(
        Buffer.from(
          motionFrameSvg(
            sceneAsset(manifest.project, scene),
            scene.template,
            scene.labels.length,
            time - scene.start,
          ),
        ),
      )
        .composite([
          { input: await renderer.previewForeground(manifest, time) },
        ])
        .png()
        .toBuffer();
      if (
        !(await sharp(composed)
          .removeAlpha()
          .raw()
          .toBuffer()
          .then((b) => b.equals(expected)))
      )
        throw Error(
          "Browser motion/foreground composition differs from export",
        );
      if (time > entry.seconds / 3 && time < (entry.seconds * 2) / 3)
        thumbnails.push(await sharp(png).resize(240, 427).png().toBuffer());
    }
    const audioPath = join(out, name + ".wav");
    await mediaProcess(ffmpeg, [
      "-y",
      "-v",
      "error",
      "-i",
      file,
      "-map",
      "0:a:0",
      "-ac",
      "1",
      "-ar",
      "16000",
      "-c:a",
      "pcm_s16le",
      audioPath,
    ]);
    const audioProbe = JSON.parse(
      await mediaProcess(ffprobe, [
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "json",
        audioPath,
      ]),
    );
    const decodedAudioSeconds = Number(audioProbe.format.duration);
    if (
      decodedAudioSeconds < entry.seconds ||
      decodedAudioSeconds > entry.seconds + 0.15
    )
      throw Error("Audio truncated");
    const originalHash = createHash("sha256")
        .update(rendered.bytes)
        .digest("hex"),
      copy = join(out, name + "-restored.mp4");
    await writeFile(copy, await readFile(file));
    if (
      createHash("sha256")
        .update(await readFile(copy))
        .digest("hex") !== originalHash
    )
      throw Error("Restored copy mismatch");
    const result = {
      source: entry.source,
      seconds: entry.seconds,
      topic: entry.topic,
      language: entry.language,
      success: true,
      artifact: name + ".mp4",
      sha256: originalHash,
      bytes: (await stat(file)).size,
      wallSeconds: (performance.now() - started) / 1000,
      frameCount: rendered.frameCount,
      width: v.width,
      height: v.height,
      videoCodec: v.codec_name,
      audioCodec: a.codec_name,
      decodedAudioSeconds,
      maxPreviewError,
      compositionParity: true,
      restoredCopyVerified: true,
      assets: manifest.project.storyboard!.beats.map((b) => b.assetKey),
    };
    report.cases.push(result);
    console.log(
      JSON.stringify({
        case: name,
        success: true,
        wallSeconds: result.wallSeconds,
      }),
    );
  }
  // Reuse the already-authorized live sample when present; never generate another provider request.
  try {
    const wav = await readFile(
      resolve(".ci-artifacts/vid11/hindi-narration.wav"),
    );
    const prior = JSON.parse(
      await readFile(resolve(".ci-artifacts/vid11/live-result.json"), "utf8"),
    );
    const alignment = JSON.parse(
      await readFile(resolve(".ci-artifacts/vid11/alignment.json"), "utf8"),
    );
    if (createHash("sha256").update(wav).digest("hex") !== prior.media?.sha256)
      throw Error("Retained speech checksum mismatch");
    const content = alignment.characters.join("");
    if (
      createHash("sha256").update(content).digest("hex") !==
      prior.media.synthesis.sourceHash
    )
      throw Error("Retained speech source mismatch");
    const duration = analyzeNormalizedWav(wav).durationSeconds;
    const f = integratedVideoFixture(VID12_CASES[4]!);
    const p = f.manifest.project;
    p.script.content = content;
    p.script.durationSeconds = 45;
    p.script.sourceHash = prior.media.synthesis.sourceHash;
    const units = storyboardUnits(content),
      groups = [];
    for (let from = 0; from < units.length; from += 2) {
      const to = Math.min(from + 2, units.length),
        source = content.slice(units[from]!.start, units[to - 1]!.end),
        assets = storyboardAssets(source);
      groups.push({
        from,
        to,
        assetKey: assets.find((a) => a !== "none") ?? "none",
      });
    }
    p.storyboard!.beats = parseSemanticStoryboard({ scenes: groups }, content);
    p.storyboard!.sourceHash = p.script.sourceHash;
    const draft = captionsFromCharacterAlignment(
      alignment,
      content,
      "hi",
      duration,
    );
    p.captions = draft.captions;
    p.scenes = storyboardTimeline(
      p.storyboard!,
      content,
      duration,
      draft.captions,
    ).scenes;
    const media = {
      ...f.manifest.narration,
      sha256: prior.media.sha256,
      bytes: wav.length,
      durationSeconds: duration,
      synthesis: {
        ...prior.media.synthesis,
        scriptRevisionId: p.scriptRevisionId,
        sourceHash: p.script.sourceHash,
      },
    };
    const manifest = { ...f.manifest, narration: media };
    const result = await renderer.render(manifest, wav);
    const file = join(out, "real-hindi-replay.mp4");
    await writeFile(file, result.bytes);
    Object.assign(report, {
      realSpeechReplay: {
        success: true,
        source: "retained VID-11 ElevenLabs sample",
        newProviderCalls: 0,
        measuredSeconds: duration,
        targetSeconds: 45,
        captions: draft.captions.length,
        artifact: "real-hindi-replay.mp4",
        sha256: createHash("sha256").update(result.bytes).digest("hex"),
        audioSha256: media.sha256,
        license: media.synthesis.license,
        nativeSpeakerApproval: "pending",
      },
    });
    console.log(
      "Verified current-renderer replay of retained real Hindi narration; zero provider calls",
    );
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "ENOENT"
    )
      Object.assign(report, {
        realSpeechReplay: {
          success: false,
          message: "Optional retained VID-11 speech artifact is absent",
        },
      });
    else throw error;
  }
  if (candidateHash !== videoCandidateHash())
    throw Error("Candidate changed during render matrix");
  await sharp({
    create: { width: 1440, height: 427, channels: 3, background: "#F7F5F0" },
  })
    .composite(thumbnails.map((input, i) => ({ input, left: i * 240, top: 0 })))
    .png()
    .toFile(join(out, "contact.png"));
  await writeFile(
    join(out, "matrix.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
}
void main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
