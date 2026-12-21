import type { VideoJobExecutor } from "@creator-pulse/video";
import { createNarrationProcessor } from "./narration.js";
import { createVideoRenderer } from "./renderer.js";

export function createLocalVideoExecutor(
  environment: NodeJS.ProcessEnv,
): VideoJobExecutor {
  return {
    render: (manifest, bytes, controls) =>
      createVideoRenderer(environment, {
        signal: controls.signal,
        onProgress: controls.progress,
      }).render(manifest, bytes),
    narrate: (bytes, request, controls) =>
      createNarrationProcessor(environment, {
        signal: controls.signal,
        onPhase: controls.phase,
      }).process({
        bytes,
        mimeType: request.mimeType!,
        language: request.language!,
        expectedDurationSeconds: request.expectedDurationSeconds!,
      }),
  };
}
