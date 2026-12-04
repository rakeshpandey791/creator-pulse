import {
  AiProviderError,
  evaluateSafety,
  type GeneratedContent,
  type GroundedAngle,
  type PilotDraftGrounding,
  type PilotEvidenceBundle,
  type PilotEvidenceSource,
  type ProviderTelemetry,
} from "@creator-pulse/contracts";
import { createHash } from "node:crypto";
import type { GenerationInput } from "./generation.service.js";

type DraftSource = PilotEvidenceSource & { scriptLine: string };
type PilotClaim = {
  sourceId: string;
  excerpt: string;
  text: string;
  publishedAt: string;
};
type PilotProposal = {
  opening: "question" | "walkthrough";
  claims: PilotClaim[];
  unresolved: string[];
};

export interface PilotDraftProvider {
  proposePilotDraft(input: {
    angle: GroundedAngle;
    durationSeconds: number;
    tone: string;
    sources: readonly DraftSource[];
  }): Promise<{ proposal: PilotProposal; telemetry: ProviderTelemetry }>;
}

export function eligiblePilotSources(bundle: PilotEvidenceBundle, now: Date) {
  if (bundle.coverage === "unavailable") return [];
  return bundle.sources
    .filter(
      (source): source is DraftSource =>
        source.scope.kind === "global" &&
        Boolean(source.scriptLine?.trim()) &&
        Date.parse(source.publishedAt) <= +now &&
        Date.parse(source.reviewedAt) <= +now &&
        Date.parse(source.observedAt) <= +now &&
        (!source.effectiveFrom || Date.parse(source.effectiveFrom) <= +now) &&
        (!source.effectiveUntil || Date.parse(source.effectiveUntil) > +now),
    )
    .slice(0, 3);
}

export function pilotClaim(source: DraftSource): PilotClaim {
  return {
    sourceId: source.id,
    excerpt: source.summary,
    text: source.scriptLine,
    publishedAt: source.publishedAt,
  };
}

export function parsePilotProposal(
  value: unknown,
  sources?: readonly DraftSource[],
): PilotProposal {
  if (
    !isRecord(value) ||
    (value.opening !== "question" && value.opening !== "walkthrough") ||
    !Array.isArray(value.claims) ||
    value.claims.length > 6 ||
    !value.claims.every(isPilotClaim) ||
    (sources &&
      !value.claims.some((claim) => verifiedSource(claim, sources))) ||
    !Array.isArray(value.unresolved) ||
    value.unresolved.length > 6 ||
    !value.unresolved.every((item: unknown) => boundedText(item, 500))
  )
    throw new AiProviderError(
      "malformed_output",
      "Invalid pilot draft proposal",
      false,
    );
  return {
    opening: value.opening,
    claims: value.claims,
    unresolved: value.unresolved,
  };
}

export function buildCheckedPilotDraft(
  value: PilotProposal,
  sources: readonly DraftSource[],
  bundle: PilotEvidenceBundle,
  input: GenerationInput,
  scriptAssetId: string,
): { content: GeneratedContent; grounding: PilotDraftGrounding } | null {
  const proposal = parsePilotProposal(value);
  const openings = {
    question: "पानी अपनी जगह या रूप कैसे बदलता है? आइए इसे समझते हैं।",
    walkthrough: "आइए, पानी के सफ़र का यह हिस्सा एक तस्वीर की मदद से समझें।",
  };
  let script =
    proposal.opening === "question" ? openings.question : openings.walkthrough;
  const claims: PilotDraftGrounding["claims"] = [];
  const reviewNotes: PilotDraftGrounding["reviewNotes"] = [];
  const used = new Set<string>();
  for (const claim of proposal.claims) {
    const source = verifiedSource(claim, sources);
    if (!source) {
      reviewNotes.push(
        reviewNote("unverified_claim", claim.text, input.platform),
      );
      continue;
    }
    if (used.has(source.id)) continue;
    used.add(source.id);
    script += "\n\n";
    const start = script.length;
    script += source.scriptLine;
    claims.push({
      sourceId: source.id,
      excerpt: source.summary,
      start,
      end: script.length,
    });
  }
  if (!claims.length) return null;
  for (const text of proposal.unresolved)
    reviewNotes.push(reviewNote("unresolved_statement", text, input.platform));
  script +=
    "\n\nअब इसे एक छोटे चित्र में बनाइए। पानी कहाँ से चला, कहाँ पहुँचा और रास्ते में क्या बदला? दिशा दिखाने के लिए तीर लगाइए।";
  if (input.durationSeconds >= 45)
    script +=
      " फिर अपने चित्र को देखकर इस प्रक्रिया को अपनी भाषा में किसी दोस्त को समझाइए।";
  if (input.durationSeconds >= 55)
    script +=
      " अगर किसी तीर का मतलब साफ़ नहीं है, तो उसके पास उस प्रक्रिया का नाम लिखिए।";
  return {
    content: {
      language: "hi",
      platform: input.platform,
      durationSeconds: input.durationSeconds,
      hooks: [
        openings.question,
        openings.walkthrough,
        "आप पानी का यह सफ़र कैसे बनाएँगे?",
      ],
      script,
      cta: "अपना चित्र बनाइए और इस वीडियो को दोबारा देखने के लिए सहेज लीजिए।",
      safetyFlags: [],
    },
    grounding: {
      coverage:
        bundle.coverage === "limited" ||
        reviewNotes.length ||
        sources.length !== bundle.sources.length
          ? "limited"
          : "supported",
      limitations: bundle.limitations,
      sources: sources.map((source) => {
        const snapshot: PilotEvidenceSource = { ...source };
        delete snapshot.scriptLine;
        return snapshot;
      }),
      scriptAssetId,
      scriptSha256: createHash("sha256").update(script).digest("hex"),
      claims,
      reviewNotes: reviewNotes.slice(0, 6),
    },
  };
}

function verifiedSource(claim: PilotClaim, sources: readonly DraftSource[]) {
  return sources.find(
    (source) =>
      source.id === claim.sourceId &&
      source.summary === claim.excerpt &&
      source.scriptLine === claim.text &&
      source.publishedAt === claim.publishedAt,
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function boundedText(value: unknown, max: number): value is string {
  return (
    typeof value === "string" && Boolean(value.trim()) && value.length <= max
  );
}

function isPilotClaim(value: unknown): value is PilotClaim {
  return (
    isRecord(value) &&
    boundedText(value.sourceId, 100) &&
    boundedText(value.excerpt, 600) &&
    boundedText(value.text, 500) &&
    boundedText(value.publishedAt, 30)
  );
}

function reviewNote(
  reason: PilotDraftGrounding["reviewNotes"][number]["reason"],
  text: string,
  platform: string,
): PilotDraftGrounding["reviewNotes"][number] {
  const safeText = text.replace(/[\p{Cc}\p{Cf}]/gu, " ").trim();
  if (!safeText || /https?:\/\/|<[^>]*>/iu.test(safeText)) return { reason };
  const safety = evaluateSafety({
    text: safeText,
    niche: "education",
    language: "hi",
    platform,
  });
  return safety.flags.length ? { reason } : { reason, text: safeText };
}
