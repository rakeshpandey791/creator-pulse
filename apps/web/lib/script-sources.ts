import type { PilotDraftGrounding } from "@creator-pulse/contracts";
import type { GenerationAsset } from "./api";

export async function matchesScriptRevision(
  asset: GenerationAsset,
  grounding: PilotDraftGrounding,
): Promise<boolean> {
  if (asset._id !== grounding.scriptAssetId || !globalThis.crypto?.subtle)
    return false;
  try {
    const hash = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(asset.content),
    );
    return (
      Array.from(new Uint8Array(hash), (byte) =>
        byte.toString(16).padStart(2, "0"),
      ).join("") === grounding.scriptSha256
    );
  } catch {
    return false;
  }
}

export function reviewScriptClaims(
  original: string,
  draft: string,
  grounding: PilotDraftGrounding,
) {
  const paragraphBreak = /\r?\n[\t ]*\r?\n+/g;
  const originalParagraphs = original.split(paragraphBreak);
  const draftParagraphs = draft.split(paragraphBreak);
  const separators = [...original.matchAll(paragraphBreak)];
  return grounding.claims.flatMap((claim) => {
    if (
      !Number.isInteger(claim.start) ||
      !Number.isInteger(claim.end) ||
      claim.start < 0 ||
      claim.end <= claim.start ||
      claim.end > original.length
    )
      return [];

    // Require the whole surrounding paragraph to stay verbatim. A matching
    // fragment inside a modified or duplicated paragraph can change meaning.
    const paragraphIndex = separators.filter(
      (separator) => separator.index + separator[0].length <= claim.start,
    ).length;
    const paragraph = originalParagraphs[paragraphIndex];
    const paragraphEnd = separators[paragraphIndex]?.index ?? original.length;
    const checked =
      draft === original ||
      (claim.end <= paragraphEnd &&
        originalParagraphs.filter((value) => value === paragraph).length ===
          1 &&
        draftParagraphs.filter((value) => value === paragraph).length === 1);
    return [
      {
        ...claim,
        passage: original.slice(claim.start, claim.end),
        source: grounding.sources.find(({ id }) => id === claim.sourceId),
        checked,
      },
    ];
  });
}

export function sourceHref(value: string | undefined) {
  try {
    const url = new URL(value ?? "");
    return url.protocol === "https:" && !url.username && !url.password
      ? url.href
      : undefined;
  } catch {
    return undefined;
  }
}
