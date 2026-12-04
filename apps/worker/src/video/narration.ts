import {
  OfflineNarrationProcessor,
  type NarrationProcessor,
  type NarrationOptions,
} from "@creator-pulse/video";
export function createNarrationProcessor(
  environment: NodeJS.ProcessEnv = process.env,
  controls: Pick<NarrationOptions, "signal" | "onPhase"> = {},
): NarrationProcessor {
  return new OfflineNarrationProcessor({
    ...controls,
    ffmpeg: environment.VIDEO_FFMPEG_PATH ?? "ffmpeg",
    ffprobe: environment.VIDEO_FFPROBE_PATH ?? "ffprobe",
    whisper: environment.VIDEO_WHISPER_PATH ?? "whisper-cli",
    modelPath:
      environment.VIDEO_WHISPER_MODEL ?? "/opt/video/models/ggml-base.bin",
    ...(environment.VIDEO_RENDER_WORK_ROOT
      ? { workRoot: environment.VIDEO_RENDER_WORK_ROOT }
      : {}),
  });
}
