import type { CaptionDraft, NarrationMime } from "./narration.js";
import type { VideoMedia } from "./video.js";
export type VideoJobStatus =
  | "staging"
  | "queued"
  | "normalizing"
  | "transcribing"
  | "rendering"
  | "review_required"
  | "succeeded"
  | "failed"
  | "cancelled";
export type VideoJob = {
  _id: string;
  creatorId: string;
  projectId: string;
  kind: "narration" | "export";
  idempotencyKey: string;
  inputHash: string;
  period: string;
  status: VideoJobStatus;
  attempts: number;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
  request: {
    exportId?: string;
    manifestHash?: string;
    rawKey?: string;
    rawHash?: string;
    bytes?: number;
    mimeType?: NarrationMime;
    language?: string;
    scriptRevisionId?: string;
    expectedDurationSeconds?: number;
  };
  exportIds: string[];
  leaseToken?: string;
  leaseUntil?: string;
  nextAttemptAt?: string;
  cancelRequested?: boolean;
  progress?: { completed: number; total: number; unit: "frames" };
  output?: VideoMedia;
  draft?: CaptionDraft;
  error?: { code: string; message: string };
};
export type VideoJobResponse = Omit<
  VideoJob,
  "request" | "exportIds" | "leaseToken" | "leaseUntil" | "output"
> & { output?: Omit<VideoMedia, "storageKey" | "storageLocation"> };
export type VideoAllowance = {
  period: string;
  limit: number;
  used: number;
  reserved: number;
  available: number;
  resetsAt: string;
};
