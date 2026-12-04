"use client";

import { useEffect, useId, useState } from "react";
import type {
  PilotDraftGrounding,
  PilotEvidenceBundle,
  PilotEvidenceScope,
} from "@creator-pulse/contracts";
import type { GenerationAsset } from "../lib/api";
import {
  matchesScriptRevision,
  reviewScriptClaims,
  sourceHref,
} from "../lib/script-sources";
import { Drawer } from "./primitives";

const limitationCopy: Record<
  PilotEvidenceBundle["limitations"][number],
  string
> = {
  outside_pilot: "This topic is outside the source pilot.",
  out_of_scope: "The available sources cover general water-cycle lessons.",
  no_match: "Some statements have no matching source.",
  stale: "Some sources are out of date.",
  conflicting: "Some sources disagree.",
  broader_scope: "These sources cover a broader area than your location.",
  source_outage: "The source library is temporarily unavailable.",
};
type Claim = ReturnType<typeof reviewScriptClaims>[number];

export function ScriptSourceReview({
  asset,
  grounding,
  script,
}: {
  asset?: GenerationAsset;
  grounding?: PilotDraftGrounding;
  script: string;
}) {
  const heading = useId();
  const [verification, setVerification] = useState<{
    asset: GenerationAsset;
    grounding: PilotDraftGrounding;
    matches: boolean;
  }>();
  const [selected, setSelected] = useState<Claim>();

  useEffect(() => {
    if (!asset || !grounding) return;
    let active = true;
    void matchesScriptRevision(asset, grounding).then((matches) => {
      if (active) setVerification({ asset, grounding, matches });
    });
    return () => {
      active = false;
    };
  }, [asset, grounding]);

  const verified =
    verification?.asset === asset && verification?.grounding === grounding
      ? verification?.matches
      : undefined;
  const claims =
    verified && asset && grounding
      ? reviewScriptClaims(asset.content, script, grounding)
      : [];
  const needsRecheck = claims.some((claim) => claimStatus(claim) !== "Checked");
  const coverage =
    !asset || !grounding || verified === false || (verified && !claims.length)
      ? "Sources unavailable"
      : verified === undefined
        ? "Checking source references…"
        : needsRecheck || grounding.coverage === "limited"
          ? "Limited source coverage"
          : "Checked sources";
  const currentClaim = claims.find(
    (claim) =>
      claim.sourceId === selected?.sourceId && claim.start === selected.start,
  );
  const source = currentClaim?.source;
  const url = sourceHref(source?.url);

  return (
    <section className="script-source-review" aria-labelledby={heading}>
      <h3 id={heading}>Source review</h3>
      <p className="script-source-coverage" role="status">
        {coverage}
      </p>
      {grounding?.limitations.length > 0 && (
        <ul className="script-source-limitations">
          {grounding.limitations.map((limitation) => (
            <li key={limitation}>{limitationCopy[limitation]}</li>
          ))}
        </ul>
      )}
      {coverage === "Sources unavailable" && (
        <p className="script-source-hint">
          You can still edit, save or copy your draft.
        </p>
      )}
      {claims.length > 0 && (
        <ul className="script-source-claims" aria-label="Script claims">
          {claims.map((claim) => {
            const status = claimStatus(claim);
            return (
              <li key={`${claim.sourceId}:${claim.start}`}>
                <div>
                  <span
                    className="script-source-status"
                    data-checked={status === "Checked"}
                  >
                    {status}
                  </span>
                  <p lang={asset?.languageId}>{claim.passage}</p>
                </div>
                <button
                  type="button"
                  className="button button-quiet"
                  aria-haspopup="dialog"
                  onClick={() => setSelected(claim)}
                >
                  {claim.checked ? "Check source" : "Review original source"}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {grounding?.reviewNotes.length > 0 && (
        <div className="script-source-notes">
          <h4>Check before recording</h4>
          <ul>
            {grounding.reviewNotes.map((note, index) => (
              <li key={index}>
                {note.text ??
                  "A suggested statement needs an independent source."}
              </li>
            ))}
          </ul>
        </div>
      )}
      <Drawer
        open={Boolean(currentClaim)}
        title="Claim source"
        onClose={() => setSelected(undefined)}
      >
        {currentClaim && (
          <div className="script-source-detail">
            <p className="script-source-hint">
              {currentClaim.checked
                ? "Passage in the original draft"
                : "This passage was edited or removed. Check your wording against the source before recording."}
            </p>
            <blockquote lang={asset?.languageId}>
              {currentClaim.passage}
            </blockquote>
            {source && (
              <>
                <h3>{source.title}</h3>
                <dl>
                  <div>
                    <dt>Publisher</dt>
                    <dd>{source.publisher}</dd>
                  </div>
                  <div>
                    <dt>Published</dt>
                    <dd>{formatDate(source.publishedAt)}</dd>
                  </div>
                  <div>
                    <dt>Reviewed</dt>
                    <dd>{formatDate(source.reviewedAt)}</dd>
                  </div>
                  <div>
                    <dt>Coverage</dt>
                    <dd>{scopeLabel(source.scope)}</dd>
                  </div>
                </dl>
                {claimStatus(currentClaim) === "Source expired" && (
                  <p className="script-source-hint">
                    This source has expired. Check a current source before
                    recording.
                  </p>
                )}
              </>
            )}
            {currentClaim.excerpt && (
              <>
                <h4>Reviewed source summary</h4>
                <p>{currentClaim.excerpt}</p>
              </>
            )}
            {url ? (
              <a
                className="button button-quiet"
                href={url}
                target="_blank"
                rel="noopener noreferrer"
              >
                Open source <span className="sr-only">(new tab)</span>
                <span aria-hidden="true"> ↗</span>
              </a>
            ) : (
              <p className="script-source-hint">Source link unavailable.</p>
            )}
          </div>
        )}
      </Drawer>
    </section>
  );
}

function claimStatus(claim: Claim) {
  if (!claim.checked) return "Needs recheck";
  if (!claim.source || !sourceHref(claim.source.url))
    return "Source unavailable";
  if (
    claim.source.effectiveUntil &&
    Date.parse(claim.source.effectiveUntil) <= Date.now()
  )
    return "Source expired";
  return "Checked";
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.valueOf())
    ? "Unknown"
    : new Intl.DateTimeFormat("en", {
        dateStyle: "medium",
        timeZone: "UTC",
      }).format(date);
}

function scopeLabel(scope: PilotEvidenceScope) {
  switch (scope.kind) {
    case "global":
      return "Global";
    case "country":
      return scope.countryCode;
    case "region":
      return `${scope.regionCode} · ${scope.countryCode}`;
  }
}
