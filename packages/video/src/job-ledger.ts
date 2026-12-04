import { randomUUID } from "node:crypto";
import type { Db } from "mongodb";
import type { VideoJob } from "@creator-pulse/contracts";

/** One bounded pilot control document gives atomic allowance/lease/outbox decisions on standalone Mongo. */
export type VideoControl = {
  _id: "pilot";
  version: number;
  jobs: VideoJob[];
  counts: Record<string, number>;
  purging: string[];
};
export interface VideoLedger {
  atomic<T>(change: (state: VideoControl) => T): Promise<T>;
  snapshot(): Promise<VideoControl>;
}
export const emptyVideoControl = (): VideoControl => ({
  _id: "pilot",
  version: 0,
  jobs: [],
  counts: {},
  purging: [],
});
export class VideoJobError extends Error {
  constructor(
    readonly code:
      | "not_found"
      | "conflict"
      | "allowance"
      | "capacity"
      | "disabled"
      | "invalid",
    message: string,
  ) {
    super(message);
  }
}
export class MemoryVideoLedger implements VideoLedger {
  private state = emptyVideoControl();
  async atomic<T>(change: (state: VideoControl) => T): Promise<T> {
    const next = structuredClone(this.state);
    const result = change(next);
    next.version++;
    this.state = next;
    return structuredClone(result);
  }
  async snapshot() {
    return structuredClone(this.state);
  }
}
export class MongoVideoLedger implements VideoLedger {
  constructor(private readonly db: Db) {}
  async snapshot() {
    const collection = this.db.collection<VideoControl>("video_job_control");
    try {
      await collection.updateOne(
        { _id: "pilot" },
        { $setOnInsert: emptyVideoControl() },
        { upsert: true },
      );
    } catch (error) {
      if (!(
        error &&
        typeof error === "object" &&
        "code" in error &&
        error.code === 11000
      ))
        throw error;
    }
    const value = await collection.findOne({ _id: "pilot" });
    if (!value) throw new Error("Video control unavailable");
    return value;
  }
  async atomic<T>(change: (state: VideoControl) => T): Promise<T> {
    for (let retry = 0; retry < 32; retry++) {
      const current = await this.snapshot();
      const next = structuredClone(current);
      const result = change(next);
      next.version++;
      if (Buffer.byteLength(JSON.stringify(next)) > 8 * 1024 * 1024)
        throw new VideoJobError(
          "capacity",
          "Video capacity is full. Try again later.",
        );
      const replaced = await this.db
        .collection<VideoControl>("video_job_control")
        .replaceOne({ _id: "pilot", version: current.version }, next);
      if (replaced.modifiedCount) return result;
    }
    throw new VideoJobError(
      "capacity",
      "The video service is busy. Try again shortly.",
    );
  }
}
export const terminalVideoJob = (job: VideoJob) =>
  ["succeeded", "review_required", "failed", "cancelled"].includes(job.status);
export const videoLeaseToken = () => randomUUID();
