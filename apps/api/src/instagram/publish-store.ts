import type { Collection } from "mongodb";
import type {
  InstagramPublishFailure,
  InstagramPublishReceipt,
  InstagramPublishStatus,
} from "@creator-pulse/contracts";
import type { HandoffBinding } from "./media-handoff.js";

export type InstagramPublishJob = Omit<HandoffBinding, "jobId"> & {
  attemptId: string;
  _id: string;
  version: number;
  mediaId: string;
  accountId: string;
  businessId: string;
  username: string;
  caption: string;
  shareToFeed: boolean;
  fingerprint: string;
  requests: { key: string; fingerprint: string }[];
  status: InstagramPublishStatus;
  failure: InstagramPublishFailure | null;
  retryable: boolean;
  containerId: string | null;
  receipt: InstagramPublishReceipt | null;
  polls: number;
  nextRunAt: number | null;
  createdAt: number;
  updatedAt: number;
  leaseId: string | null;
  leaseUntil: number;
};

type JobPatch = Partial<
  Omit<
    InstagramPublishJob,
    | "_id"
    | "version"
    | "owner"
    | "accountId"
    | "exportId"
    | "projectId"
    | "createdAt"
  >
>;
type Target = Pick<InstagramPublishJob, "owner" | "exportId" | "accountId">;
const isDuplicate = (error: unknown) =>
  (error as { code?: number } | null)?.code === 11000;

export class InstagramPublishStore {
  constructor(private readonly jobs: Collection<InstagramPublishJob>) {}

  byKey(owner: string, key: string) {
    return this.jobs.findOne({ owner, "requests.key": key });
  }
  byTarget(target: Target) {
    return this.jobs.findOne({
      owner: target.owner,
      exportId: target.exportId,
      accountId: target.accountId,
    });
  }
  get(owner: string, id: string) {
    return this.jobs.findOne({ owner, _id: id });
  }
  list(owner: string, projectId: string, exportId: string) {
    return this.jobs
      .find({ owner, projectId, exportId })
      .sort({ createdAt: -1 })
      .limit(20)
      .toArray();
  }
  async insert(job: InstagramPublishJob) {
    try {
      await this.jobs.insertOne(job);
      return true;
    } catch (error) {
      if (isDuplicate(error)) return false;
      throw error;
    }
  }
  async edit(job: InstagramPublishJob, change: JobPatch) {
    try {
      return await this.jobs.findOneAndUpdate(
        { _id: job._id, version: job.version },
        { $set: change, $inc: { version: 1 } },
        { returnDocument: "after" },
      );
    } catch (error) {
      if (isDuplicate(error)) return null;
      throw error;
    }
  }
  private dueFilter(now: number) {
    return {
      nextRunAt: { $gte: 0, $lte: now },
      leaseUntil: { $lte: now },
    };
  }
  async due(now: number) {
    const rows = await this.jobs
      .find(this.dueFilter(now), { projection: { _id: 1 } })
      .sort({ nextRunAt: 1 })
      .limit(30)
      .toArray();
    return rows.map((row) => row._id);
  }
  claim(id: string, leaseId: string, now: number, leaseMs: number) {
    return this.jobs.findOneAndUpdate(
      { _id: id, ...this.dueFilter(now) },
      { $set: { leaseId, leaseUntil: now + leaseMs }, $inc: { version: 1 } },
      { returnDocument: "after" },
    );
  }
  save(id: string, leaseId: string, now: number, change: JobPatch) {
    return this.jobs.findOneAndUpdate(
      { _id: id, leaseId, leaseUntil: { $gt: now } },
      { $set: { ...change, updatedAt: now }, $inc: { version: 1 } },
      { returnDocument: "after" },
    );
  }
  async release(id: string, leaseId: string) {
    await this.jobs.updateOne(
      { _id: id, leaseId },
      { $set: { leaseId: null, leaseUntil: 0 }, $inc: { version: 1 } },
    );
  }
  async permitsMedia(binding: HandoffBinding) {
    if (!binding.attemptId) return false;
    const { jobId, owner, projectId, exportId, connectionId, sourceSha256 } =
      binding;
    return !!(await this.jobs.findOne(
      {
        _id: jobId,
        owner,
        projectId,
        exportId,
        connectionId,
        sourceSha256,
        attemptId: binding.attemptId,
        status: { $in: ["creating", "processing"] },
      },
      { projection: { _id: 1 } },
    ));
  }
}
