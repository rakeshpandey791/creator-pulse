import { createHash } from "node:crypto";
import type { GenerationOperation, IdeaDetail } from "../../apps/web/lib/api";

export const ragIdea: IdeaDetail = {
  id: "rag04-water-cycle",
  title: "पानी का सफ़र",
  summary: "जल चक्र को दो उदाहरणों से समझाएँ।",
  languageId: "6f4e5c8b-3f7b-4f2a-9b31-000000000001",
  platformId: "7f4e5c8b-3f7b-4f2a-9b31-000000000001",
  nicheId: "5f4e5c8b-3f7b-4f2a-9b31-000000000004",
  origin: "manual_search",
  topicId: "water-cycle",
  score: null,
  evidence: [],
  coverage: {
    sourceCount: 0,
    signalCount: 0,
    staleSourceCount: 0,
    missingEvidence: true,
    uncertainty: "unavailable",
  },
};
export const evaporation = "पानी जलवाष्प बनकर हवा में जा सकता है।";
export const rainfall =
  "बादलों से पानी बारिश या बर्फ़ के रूप में धरती तक पहुँच सकता है।";
export const originalScript = [
  "आइए पानी का सफ़र देखें।",
  evaporation,
  rainfall,
].join("\n\n");
export const unresolved = "स्थानीय बारिश की मात्रा जाँचें।";
export const reviewedUrl = "https://water-cycle.example/evaporation";
const timestamp = "2026-11-30T00:00:00.000Z";
const operationId = "rag04-generation";

export function ragOperation(): GenerationOperation {
  const asset = {
    languageId: "hi",
    platformId: ragIdea.platformId,
    generationId: operationId,
    durationSeconds: 45,
    tone: "clear",
    safetyFlags: [],
  };
  const sources = [
    {
      id: "evaporation",
      url: reviewedUrl,
      title: "Evaporation and the Water Cycle",
      summary: "Liquid water can evaporate into water vapor.",
    },
    {
      id: "rainfall",
      url: "",
      title: "Precipitation and the Water Cycle",
      summary: "Water from clouds can fall as rain or snow.",
    },
  ].map((source) => ({
    ...source,
    publisher: "U.S. Geological Survey",
    publishedAt: "2019-06-08T00:00:00.000Z",
    reviewedAt: timestamp,
    observedAt: timestamp,
    scope: { kind: "global" as const },
  }));
  return {
    operationId,
    ideaId: ragIdea.id,
    status: "succeeded",
    requestedAt: timestamp,
    createdAt: timestamp,
    updatedAt: timestamp,
    languageId: "hi",
    platformId: ragIdea.platformId,
    promptVersion: "ai-03-v1",
    attempts: 1,
    assets: [
      {
        ...asset,
        _id: "hook",
        assetType: "hook",
        content: "पानी कहाँ जाता है?",
      },
      { ...asset, _id: "script", assetType: "script", content: originalScript },
      { ...asset, _id: "cta", assetType: "cta", content: "अपना चित्र बनाइए।" },
    ],
    pilotGrounding: {
      coverage: "limited",
      limitations: ["broader_scope"],
      sources,
      scriptAssetId: "script",
      scriptSha256: createHash("sha256").update(originalScript).digest("hex"),
      claims: [evaporation, rainfall].map((line, index) => ({
        sourceId: sources[index]!.id,
        excerpt: sources[index]!.summary,
        start: originalScript.indexOf(line),
        end: originalScript.indexOf(line) + line.length,
      })),
      reviewNotes: [{ reason: "unresolved_statement", text: unresolved }],
    },
  };
}
