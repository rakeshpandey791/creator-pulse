import { Queue, Worker } from "bullmq";
import { StructuredLogger } from "@creator-pulse/contracts";
import type { VideoJobs, VideoJobExecutor, VideoJobQueue } from "./jobs.js";

export const VIDEO_QUEUE = "video-exports";
const logger = new StructuredLogger("video.queue");
export function videoRedisConnection(redisUrl: string) {
  const url = new URL(redisUrl);
  if (!["redis:", "rediss:"].includes(url.protocol))
    throw new Error("Invalid video Redis URL");
  return {
    host: url.hostname,
    port: Number(url.port || 6379),
    ...(url.username ? { username: decodeURIComponent(url.username) } : {}),
    ...(url.password ? { password: decodeURIComponent(url.password) } : {}),
    ...(url.pathname.length > 1 ? { db: Number(url.pathname.slice(1)) } : {}),
    ...(url.protocol === "rediss:" ? { tls: {} } : {}),
    maxRetriesPerRequest: null,
  };
}
export class BullVideoQueue implements VideoJobQueue {
  readonly queue: Queue<{ jobId: string }>;
  constructor(url: string) {
    this.queue = new Queue(VIDEO_QUEUE, {
      connection: {
        ...videoRedisConnection(url),
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false,
      },
      defaultJobOptions: {
        attempts: 1,
        removeOnComplete: true,
        removeOnFail: 100,
      },
    });
    this.queue.on("error", () =>
      logger.warn("video.queue.unavailable", {
        errorCode: "redis_unavailable",
      }),
    );
  }
  async add(id: string) {
    const previous = await this.queue.getJob(id);
    if (previous && ["failed", "completed"].includes(await previous.getState()))
      await previous.remove();
    await this.queue.add("process", { jobId: id }, { jobId: id });
  }
  async close() {
    await this.queue.close();
  }
}
export async function startVideoWorker(
  url: string,
  jobs: VideoJobs,
  executor: VideoJobExecutor,
) {
  const connection = videoRedisConnection(url);
  const controls = new Queue(VIDEO_QUEUE, { connection });
  await controls.setGlobalConcurrency(1);
  const worker = new Worker<{ jobId: string }>(
    VIDEO_QUEUE,
    (job) => jobs.process(job.data.jobId, executor),
    { connection, concurrency: 1, lockDuration: 30000 },
  );
  worker.on("error", () =>
    logger.warn("video.worker.unavailable", { errorCode: "redis_unavailable" }),
  );
  let busy = false;
  const recover = async () => {
    if (busy) return;
    busy = true;
    try {
      await jobs.cleanup();
      await jobs.reconcile();
      await jobs.reportHealth();
    } finally {
      busy = false;
    }
  };
  const timer = setInterval(
    () =>
      void recover().catch(() =>
        logger.warn("video.recovery.failed", {
          errorCode: "recovery_unavailable",
        }),
      ),
    10000,
  );
  try {
    await recover();
  } catch (error) {
    clearInterval(timer);
    await worker.close();
    await controls.close();
    throw error;
  }
  return {
    worker,
    async close() {
      clearInterval(timer);
      await worker.close();
      await controls.close();
    },
  };
}
