import { Queue, Worker } from "bullmq";
import { StructuredLogger } from "@creator-pulse/contracts";
import { videoRedisConnection } from "@creator-pulse/video";
import type { InstagramPublishRunner } from "./publish-runner.js";
import type { InstagramPublishStore } from "./publish-store.js";

const queueName = "instagram-publish";
const logger = new StructuredLogger("instagram.publish");

/** Mongo is the outbox. Redis carries wakeups only and can be rebuilt from Mongo. */
export class InstagramPublishRuntime {
  private queue?: Queue<{ jobId: string }>;
  private worker?: Worker<{ jobId: string }>;
  private timer?: ReturnType<typeof setInterval>;
  private recovery?: Promise<void>;
  private stopping = false;

  constructor(
    private readonly redisUrl: string,
    private readonly store: Pick<InstagramPublishStore, "due">,
    private readonly runner: Pick<InstagramPublishRunner, "process">,
  ) {}

  onModuleInit() {
    const connection = videoRedisConnection(this.redisUrl);
    this.queue = new Queue(queueName, {
      connection: {
        ...connection,
        enableOfflineQueue: false,
        maxRetriesPerRequest: 1,
      },
      defaultJobOptions: {
        attempts: 1,
        removeOnComplete: true,
        removeOnFail: true,
      },
    });
    this.worker = new Worker<{ jobId: string }>(
      queueName,
      (job) => this.runner.process(job.data.jobId),
      { connection, concurrency: 2 },
    );
    this.queue.on("error", () =>
      logger.warn("instagram.queue.unavailable", {}),
    );
    this.worker.on("error", () =>
      logger.warn("instagram.worker.unavailable", {}),
    );
    this.worker.on("failed", () =>
      logger.warn("instagram.job.interrupted", {}),
    );
    const recover = () => {
      if (this.stopping || this.recovery) return;
      this.recovery = this.enqueueDue()
        .catch(() => {
          logger.warn("instagram.outbox.unavailable", {});
        })
        .finally(() => {
          this.recovery = undefined;
        });
    };
    this.timer = setInterval(recover, 5_000);
    this.timer.unref();
    recover();
  }

  private async enqueueDue() {
    for (const id of await this.store.due(Date.now())) {
      if (this.stopping) break;
      await this.queue!.add("process", { jobId: id }, { jobId: id });
    }
  }

  async onModuleDestroy() {
    this.stopping = true;
    clearInterval(this.timer);
    await this.recovery;
    await this.worker?.close();
    await this.queue?.close();
  }
}
