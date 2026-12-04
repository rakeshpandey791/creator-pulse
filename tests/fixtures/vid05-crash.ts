import { MongoClient } from "mongodb";
import { VideoJobs } from "../../packages/video/src/jobs.js";
import { MongoVideoLedger } from "../../packages/video/src/job-ledger.js";
import { MongoVideoJobData } from "../../packages/video/src/job-data.js";
import { LocalVideoStorage } from "../../packages/video/src/job-storage.js";

async function main() {
  const client = await MongoClient.connect(process.env.VID05_MONGO_URI!);
  const jobs = new VideoJobs(
    new MongoVideoLedger(client.db()),
    new MongoVideoJobData(client.db()),
    new LocalVideoStorage(process.env.VID05_CRASH_ROOT!),
    { add: async () => undefined },
    { leaseMs: 500 },
  );
  await jobs.process(process.env.VID05_CRASH_JOB!, {
    render: async () => {
      process.kill(process.pid, "SIGKILL");
      throw new Error("Unreachable");
    },
    narrate: async () => {
      throw new Error("Unexpected narration");
    },
  });
  await client.close();
  process.exitCode = 1;
}
void main().catch(() => {
  process.exitCode = 1;
});
