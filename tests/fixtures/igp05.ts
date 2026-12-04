import { randomUUID } from "node:crypto";
import type {
  InstagramPublishResponse,
  VideoExportSummary,
  VideoMediaResponse,
} from "@creator-pulse/contracts";
import { videoWorkspaceFixture } from "./vid06.js";

export function instagramPublishFixture() {
  const { workspace, ready } = videoWorkspaceFixture();
  const projectId = workspace.project._id;
  const connectionId = randomUUID();
  const date = "2026-12-03T00:00:00.000Z";
  const media: VideoMediaResponse = {
    ...ready.output!,
    _id: randomUUID(),
    kind: "export",
    mimeType: "video/mp4",
    sha256: "a".repeat(64),
    expiresAt: "2099-12-10T00:00:00.000Z",
  };
  const output: VideoExportSummary = {
    _id: randomUUID(),
    schemaVersion: 1,
    creatorId: workspace.project.creatorId,
    projectId,
    projectRevision: workspace.project.revision,
    idempotencyKey: "igp05-fixture",
    manifestHash: "b".repeat(64),
    status: "succeeded",
    outputMediaId: media._id,
    createdAt: date,
    updatedAt: date,
  };
  workspace.exports = [output];
  workspace.exportMedia = [media];
  const job: InstagramPublishResponse = {
    id: randomUUID(),
    projectId,
    exportId: output._id,
    connectionId,
    sourceSha256: media.sha256,
    username: "fixture_creator",
    caption: "A caption for this Reel.",
    shareToFeed: true,
    status: "checking",
    failure: "checking_needed",
    retryable: false,
    canCheck: true,
    receipt: null,
    createdAt: date,
    updatedAt: date,
  };
  const connection = {
    enabled: true,
    status: "connected" as const,
    connection: {
      id: connectionId,
      username: job.username,
      checkedAt: 0,
      expiresAt: null,
    },
    revocationPending: false,
  };
  const receipt = {
    mediaId: "123456",
    permalink: "https://www.instagram.com/reel/fixture/",
    confirmedAt: date,
  };

  return { projectId, workspace, media, output, job, connection, receipt };
}
