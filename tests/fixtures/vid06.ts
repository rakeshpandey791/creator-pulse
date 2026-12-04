import { randomUUID } from "node:crypto";
import type {
  VideoWorkspace,
  VideoJobResponse,
} from "@creator-pulse/contracts";
import { renderFixture } from "./vid03.js";
export function videoWorkspaceFixture() {
  const { manifest, bytes } = renderFixture();
  const project = structuredClone(manifest.project);
  project.narrationMediaId = null;
  project.captions = [];
  const workspace: VideoWorkspace = {
    project,
    exports: [],
    exportMedia: [],
    narration: null,
    jobs: [],
    processingEnabled: true,
  };
  const ready: VideoJobResponse = {
    _id: randomUUID(),
    creatorId: project.creatorId,
    projectId: project._id,
    kind: "narration",
    idempotencyKey: "test-narration-01",
    inputHash: "0".repeat(64),
    period: new Date().toISOString().slice(0, 7),
    status: "review_required",
    attempts: 1,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    expiresAt: manifest.narration.expiresAt,
    output: { ...manifest.narration },
    draft: {
      schemaVersion: 1,
      mode: "manual",
      reviewRequired: true,
      requestedLanguage: "hi",
      captions: [],
      transcript: "",
      warnings: ["Review the words and timing against your recording."],
      fallbackReason: "language_mismatch",
    },
  };
  delete (ready.output as Partial<typeof manifest.narration>).storageKey;
  return { workspace, ready, bytes, manifest };
}
