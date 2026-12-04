import { isAbsolute, join } from "node:path";
import type { MongoClient } from "mongodb";
import {
  BullVideoQueue,
  LocalVideoStorage,
  MongoVideoJobData,
  MongoVideoLedger,
  VideoJobs,
  startVideoWorker,
  videoPolicyFromEnv,
  videoStorageConfig,
  createVideoStorage,
  verifyVideoStorageSchema,
} from "@creator-pulse/video";
import { createVideoRenderer } from "./renderer.js";
import { createNarrationProcessor } from "./narration.js";
export async function startVideoRuntime(
  client: MongoClient,
  redis: string,
  environment: NodeJS.ProcessEnv = process.env,
) {
  const storageConfig = videoStorageConfig(environment);
  const root = environment.VIDEO_MEDIA_ROOT;
  if (!root || !isAbsolute(root))
    throw new Error("Video jobs require an absolute shared VIDEO_MEDIA_ROOT");
  const db = client.db(environment.MONGODB_DB ?? "creatorpulse");
  if (storageConfig.provider === "r2") await verifyVideoStorageSchema(db);
  const queue = new BullVideoQueue(redis);
  const jobs = new VideoJobs(
    new MongoVideoLedger(db),
    new MongoVideoJobData(db),
    storageConfig.provider === "r2"
      ? createVideoStorage(db, environment)
      : new LocalVideoStorage(root),
    queue,
    videoPolicyFromEnv(environment),
  );
  const configured = {
    ...environment,
    VIDEO_RENDER_WORK_ROOT: join(root, ".work"),
  };
  const runtime = await startVideoWorker(redis, jobs, {
    render: (manifest, bytes, controls) =>
      createVideoRenderer(configured, {
        signal: controls.signal,
        onProgress: controls.progress,
      }).render(manifest, bytes),
    narrate: (bytes, request, controls) =>
      createNarrationProcessor(configured, {
        signal: controls.signal,
        onPhase: controls.phase,
      }).process({
        bytes,
        mimeType: request.mimeType!,
        language: request.language!,
        expectedDurationSeconds: request.expectedDurationSeconds!,
      }),
  });
  return {
    jobs,
    async close() {
      await runtime.close();
      await queue.close();
    },
  };
}
