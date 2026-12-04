export type PilotEvidenceScope =
  | { kind: "global" }
  | { kind: "country"; countryCode: string }
  | { kind: "region"; countryCode: string; regionCode: string };

export type PilotEvidenceSource = {
  id: string;
  url: string;
  title: string;
  publisher: string;
  summary: string;
  scriptLine?: string;
  publishedAt: string;
  reviewedAt: string;
  observedAt: string;
  effectiveFrom?: string;
  effectiveUntil?: string;
  scope: PilotEvidenceScope;
};

export type PilotEvidenceBundle = {
  coverage: "supported" | "limited" | "unavailable";
  sources: PilotEvidenceSource[];
  limitations: Array<
    | "outside_pilot"
    | "out_of_scope"
    | "no_match"
    | "stale"
    | "conflicting"
    | "broader_scope"
    | "source_outage"
  >;
};

export type PilotDraftGrounding = {
  coverage: "supported" | "limited";
  limitations: PilotEvidenceBundle["limitations"];
  sources: PilotEvidenceSource[];
  scriptAssetId: string;
  scriptSha256: string;
  claims: Array<{
    sourceId: string;
    excerpt: string;
    start: number;
    end: number;
  }>;
  reviewNotes: Array<{
    reason: "unverified_claim" | "unresolved_statement";
    text?: string;
  }>;
};
