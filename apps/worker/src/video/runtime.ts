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
import { createLocalVideoExecutor } from "./executor.js";
import { createRemoteVideoExecutor } from "./executor-http.js";
export async function startVideoRuntime(
  client: MongoClient,
  redis: string,
  environment: NodeJS.ProcessEnv = process.env,
) {
  const storageConfig = videoStorageConfig(environment);
  const root = environment.VIDEO_MEDIA_ROOT;
  if (!root || !isAbsolute(root))
    throw new Error("Video jobs require an absolute shared VIDEO_MEDIA_ROOT");
  const executor =
    createRemoteVideoExecutor(environment) ??
    createLocalVideoExecutor({
      ...environment,
      VIDEO_RENDER_WORK_ROOT: join(root, ".work"),
    });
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
  const runtime = await startVideoWorker(redis, jobs, executor);
  return {
    jobs,
    async close() {
      await runtime.close();
      await queue.close();
    },
  };
}
