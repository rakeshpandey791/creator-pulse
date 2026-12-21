import { MongoClient } from "mongodb";
import { StructuredLogger } from "@creator-pulse/contracts";
import { startVideoRuntime } from "./runtime.js";

const logger = new StructuredLogger("video.coordinator");
const { MONGODB_URI, REDIS_URL, VIDEO_JOBS_ENABLED, VIDEO_EXECUTOR_URL } =
  process.env;
if (
  VIDEO_JOBS_ENABLED !== "true" ||
  !VIDEO_EXECUTOR_URL ||
  !MONGODB_URI ||
  !REDIS_URL
)
  throw new Error(
    "Video coordinator requires video enablement, an isolated executor, MongoDB and Redis",
  );

const client = new MongoClient(MONGODB_URI, { maxPoolSize: 3, minPoolSize: 0 });
try {
  const runtime = await startVideoRuntime(client, REDIS_URL);
  logger.info("video.coordinator.ready", {});
  let stopping = false;
  const shutdown = async () => {
    if (stopping) return;
    stopping = true;
    try {
      await runtime.close();
    } finally {
      await client.close();
    }
  };
  const stop = () =>
    void shutdown().catch(() => {
      logger.error("video.coordinator.shutdown_failed", {});
      process.exitCode = 1;
    });
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
} catch {
  await client.close();
  logger.error("video.coordinator.start_failed", {});
  process.exitCode = 1;
}
