import {
  SvgFfmpegVideoRenderer,
  type VideoRenderer,
  type RenderOptions,
} from "@creator-pulse/video";

/** VID-05 will invoke this adapter from the dedicated bounded video queue. */
export function createVideoRenderer(
  environment: NodeJS.ProcessEnv = process.env,
  controls: Pick<RenderOptions, "signal" | "onProgress"> = {},
): VideoRenderer {
  const encoder = environment.VIDEO_H264_ENCODER ?? "libopenh264";
  if (encoder !== "libopenh264" && encoder !== "h264_videotoolbox")
    throw new Error(
      "VIDEO_H264_ENCODER must be libopenh264 or h264_videotoolbox",
    );
  return new SvgFfmpegVideoRenderer({
    ...controls,
    ffmpeg: environment.VIDEO_FFMPEG_PATH ?? "ffmpeg",
    ffprobe: environment.VIDEO_FFPROBE_PATH ?? "ffprobe",
    encoder,
    ...(environment.VIDEO_RENDER_WORK_ROOT
      ? { workRoot: environment.VIDEO_RENDER_WORK_ROOT }
      : {}),
    ...(environment.VIDEO_FONT_PATH
      ? { fontFile: environment.VIDEO_FONT_PATH }
      : {}),
  });
}
