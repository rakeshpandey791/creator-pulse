import { randomUUID } from "node:crypto";
import {
  InMemoryGenerationStore,
  type GenerationAsset,
  type GenerationOperation,
} from "../../apps/api/src/generation/generation.service.js";

export function wav(seconds = 30) {
  const buffer = Buffer.alloc(44 + seconds * 32000);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(buffer.length - 8, 4);
  buffer.write("WAVEfmt ", 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(16000, 24);
  buffer.writeUInt32LE(32000, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(buffer.length - 44, 40);
  return buffer;
}
export function sourceFixture() {
  const owner = randomUUID();
  const generationId = randomUUID();
  const assetId = `${generationId}:script`;
  const ideaId = randomUUID();
  const generations = new InMemoryGenerationStore();
  generations.ideas.set(ideaId, {
    _id: ideaId,
    title: "Study",
    summary: "A short study break",
    languageId: "hi",
    platformId: "youtube",
    nicheId: "education",
    topicId: randomUUID(),
  });
  const now = new Date();
  const operation: GenerationOperation = {
    _id: generationId,
    creatorId: owner,
    ideaId,
    operationType: "generation",
    status: "succeeded",
    idempotencyKey: "source-fixture",
    requestedAt: now,
    createdAt: now,
    updatedAt: now,
    languageId: "hi",
    platformId: "youtube",
    promptVersion: "test",
    attempts: 1,
    phase: "checking_script",
    resultAssetIds: [assetId],
    request: {
      language: "hi",
      platform: "youtube",
      outputs: ["script"],
      durationSeconds: 30,
      tone: "friendly",
    },
  };
  generations.operations.set(generationId, operation);
  const asset: GenerationAsset = {
    _id: assetId,
    creatorId: owner,
    ideaId,
    assetType: "script",
    languageId: "hi",
    platformId: "youtube",
    content: "एक काम पर ध्यान दें।",
    generationId,
    durationSeconds: 30,
    tone: "friendly",
    safetyFlags: [],
    createdAt: now,
    updatedAt: now,
  };
  generations.assets.set(assetId, asset);
  return {
    owner,
    generations,
    generationId,
    assetId,
    ideaId,
    approval: {
      schemaVersion: 1,
      generationId,
      assetId,
      content: asset.content,
      approved: true,
    },
  };
}
export const timeline = {
  scenes: [
    {
      id: "opening",
      template: "opening",
      start: 0,
      end: 30,
      title: "एक काम",
      labels: ["ध्यान दें"],
    },
  ],
  captions: [
    { id: "caption", start: 0, end: 30, text: "एक काम पर ध्यान दें।" },
  ],
};
