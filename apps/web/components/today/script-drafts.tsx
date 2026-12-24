"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { discoveryApi, getAccessToken, type TodayWork } from "../../lib/api";

/** Includes generated scripts that were never explicitly bookmarked. */
export function ScriptDrafts() {
  const [drafts, setDrafts] = useState<TodayWork[]>([]);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    discoveryApi
      .workspace(getAccessToken())
      .then((value) => {
        if (active)
          setDrafts(
            value.continueCreating.filter((p) => p.stage === "script_ready"),
          );
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, []);
  if (error)
    return (
      <p role="alert">
        Saved script drafts couldn’t load. Refresh to try again.
      </p>
    );
  if (!drafts.length) return null;
  return (
    <section className="video-library" aria-labelledby="script-drafts-title">
      <h2 id="script-drafts-title">Saved script drafts</h2>
      <p>Continue a script you’ve already created.</p>
      <ul>
        {drafts.map((d) => (
          <li key={d.ideaId}>
            <Link className="button button-quiet" href={d.href}>
              {d.title} →
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
