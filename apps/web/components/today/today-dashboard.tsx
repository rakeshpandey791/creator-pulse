"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  discoveryApi,
  getAccessToken,
  type DiscoveryFeed,
  type IdeaCard,
  type TodayWork,
} from "../../lib/api";
import { taxonomyLabel } from "../discovery-ui";
import styles from "./today.module.css";

function WorkRow({ work }: { work: TodayWork }) {
  const status =
    work.stage === "script_ready"
      ? "Script ready"
      : work.stage === "voice_needed"
        ? "Add narration"
        : "Editing video";
  const action =
    work.stage === "script_ready"
      ? "Make video"
      : work.stage === "voice_needed"
        ? "Add your voice"
        : "Continue editing";
  return (
    <li className={styles.workRow}>
      <div className={styles.thumbnail} aria-hidden="true">
        {work.stage === "script_ready" ? (
          <svg viewBox="0 0 40 56">
            <rect x="7" y="4" width="26" height="46" rx="4" />
            <path d="M13 17h14M13 24h14M13 31h9" />
          </svg>
        ) : (
          <svg viewBox="0 0 40 56">
            <rect x="5" y="8" width="30" height="40" rx="4" />
            <path d="m16 21 11 7-11 7zM5 16h30M5 40h30" />
          </svg>
        )}
      </div>
      <div className={styles.workCopy}>
        <span className={styles.status}>{status}</span>
        <h3>{work.title}</h3>
        <p>
          {work.stage === "script_ready"
            ? "Open your saved script and add your voice."
            : work.stage === "voice_needed"
              ? "Record, upload, or choose an available AI voice."
              : "Review your captions and scenes where you left off."}
        </p>
      </div>
      <Link
        className={`button ${work.stage === "editing" ? "button-primary" : "button-quiet"}`}
        href={work.href}
      >
        {action}
      </Link>
    </li>
  );
}

function FreshIdea({
  idea,
  onDismiss,
}: {
  idea: IdeaCard;
  onDismiss: (idea: IdeaCard) => Promise<void>;
}) {
  const [saved, setSaved] = useState(Boolean(idea.saved));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => setSaved(Boolean(idea.saved)), [idea.saved]);
  async function save() {
    setBusy(true);
    setError("");
    try {
      await discoveryApi.action(getAccessToken(), idea.id, "save");
      setSaved(true);
    } catch {
      setError("Couldn’t save this idea. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className={styles.idea}>
      <div className={styles.ideaTop}>
        <span>
          {idea.starter
            ? "Starter idea"
            : idea.coverage.sourceCount
              ? "Research-backed idea"
              : "Idea to try"}
        </span>
        <details className={styles.more}>
          <summary aria-label={`More actions for ${idea.title}`}>•••</summary>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onDismiss(idea);
              } catch {
                setError("Couldn’t dismiss this idea. Please try again.");
              } finally {
                setBusy(false);
              }
            }}
          >
            Dismiss idea
          </button>
        </details>
      </div>
      <h3>
        <Link href={`/app/ideas/${encodeURIComponent(idea.id)}`}>
          {idea.title}
        </Link>
      </h3>
      <p className={styles.approach}>
        <span>Suggested approach</span>
        {idea.filmingDirection ?? idea.summary}
      </p>
      <div className={styles.ideaActions}>
        <Link
          className="button button-quiet"
          href={`/app/ideas/${encodeURIComponent(idea.id)}/script`}
        >
          Create script
        </Link>
        <span className={styles.cost}>3 credits per new draft</span>
        <Link
          className={styles.detailsLink}
          href={`/app/ideas/${encodeURIComponent(idea.id)}`}
        >
          View details
        </Link>
        <button
          className={styles.save}
          type="button"
          aria-pressed={saved}
          disabled={busy || saved}
          onClick={() => void save()}
        >
          {saved ? "Saved" : "Save"}
        </button>
      </div>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </article>
  );
}

export function TodayDashboard({
  feed,
  error,
  onRetry,
  onMore,
  loadingMore,
}: {
  feed: DiscoveryFeed | null;
  error: string;
  onRetry: () => void;
  onMore: () => void;
  loadingMore: boolean;
}) {
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [undo, setUndo] = useState<IdeaCard | null>(null);
  const [undoError, setUndoError] = useState("");
  const [restoring, setRestoring] = useState(false);
  const context = [
    feed?.context?.nicheIds[0] ?? feed?.items[0]?.nicheId,
    feed?.context?.languageIds[0] ?? feed?.items[0]?.languageId,
    feed?.context?.platformIds[0] ?? feed?.items[0]?.platformId,
  ]
    .filter(Boolean)
    .map(taxonomyLabel)
    .join(" · ");
  const items = feed?.items.filter((i) => !dismissed.includes(i.id)) ?? [];
  async function dismiss(idea: IdeaCard) {
    await discoveryApi.action(getAccessToken(), idea.id, "dismiss");
    setDismissed((ids) => [...ids, idea.id]);
    setUndo(idea);
    setUndoError("");
  }
  async function restore() {
    if (!undo) return;
    setRestoring(true);
    setUndoError("");
    try {
      await discoveryApi.action(getAccessToken(), undo.id, "restore");
      setDismissed((ids) => ids.filter((id) => id !== undo.id));
      setUndo(null);
    } catch {
      setUndoError("Couldn’t restore the idea. Please try again.");
    } finally {
      setRestoring(false);
    }
  }
  return (
    <div className={styles.today}>
      <header className={styles.heading}>
        <div>
          <h1>Today</h1>
          <p>Pick up your work or start with a fresh idea.</p>
        </div>
        <div className={styles.context}>
          {context && <span>{context}</span>}
          <Link href="/app/settings/profile">Edit preferences</Link>
        </div>
      </header>
      {error && (
        <div className={styles.notice} role="alert">
          <p>{error}</p>
          <button className="button button-quiet" onClick={onRetry}>
            Try again
          </button>
          <Link href="/app/explore?compose=1&mode=own-topic">
            Bring your own topic
          </Link>
        </div>
      )}
      {!feed && !error && (
        <div
          role="status"
          aria-label="Loading your workspace"
          className={styles.skeleton}
        >
          <span />
          <span />
          <span />
        </div>
      )}
      {!!feed?.continueCreating?.length && (
        <section aria-labelledby="continue-title">
          <div className={styles.sectionHeading}>
            <h2 id="continue-title">Continue creating</h2>
            <Link href="/app/library">See all drafts</Link>
          </div>
          <ul className={styles.workList}>
            {feed.continueCreating.map((work) => (
              <WorkRow key={work.ideaId} work={work} />
            ))}
          </ul>
        </section>
      )}
      {feed && (
        <section aria-labelledby="fresh-title">
          <div className={styles.sectionHeading}>
            <div>
              <h2 id="fresh-title">Fresh ideas for you</h2>
              <p>Ideas you’ve already turned into Reels are kept in Library.</p>
            </div>
            <Link href="/app/explore?compose=1&mode=own-topic">
              Bring your own topic
            </Link>
          </div>
          {undo && (
            <div className={styles.undo} role="status">
              <span>Idea dismissed.</span>
              <button
                type="button"
                disabled={restoring}
                onClick={() => void restore()}
              >
                {restoring ? "Restoring…" : "Undo"}
              </button>
              {undoError && <span role="alert">{undoError}</span>}
            </div>
          )}
          {items.length ? (
            <div className={styles.ideas}>
              {items.map((idea) => (
                <FreshIdea key={idea.id} idea={idea} onDismiss={dismiss} />
              ))}
            </div>
          ) : (
            <div className={styles.empty}>
              <h3>
                {feed.fallback.kind === "profile_required"
                  ? "Finish your creator profile"
                  : "All caught up"}
              </h3>
              <p>
                {feed.fallback.kind === "profile_required"
                  ? "Choose your niche, language and platform to get ideas that fit."
                  : "There are no new recommendations for your picks right now. Explore a different angle or bring a topic of your own."}
              </p>
              <div>
                {feed.fallback.kind === "profile_required" ? (
                  <Link className="button button-primary" href="/onboarding">
                    Finish setup
                  </Link>
                ) : (
                  <>
                    <Link className="button button-quiet" href="/app/explore">
                      Explore ideas
                    </Link>
                    <Link href="/app/library">Open Library</Link>
                  </>
                )}
              </div>
            </div>
          )}
          {feed.nextCursor && (
            <button
              className="button button-quiet"
              disabled={loadingMore}
              onClick={onMore}
            >
              {loadingMore ? "Loading ideas…" : "Load more ideas"}
            </button>
          )}
        </section>
      )}
      {!!feed?.recentlyCompleted?.length && (
        <section aria-labelledby="completed-title" className={styles.completed}>
          <h2 id="completed-title">Recently completed</h2>
          <p>Completed Reels stay out of your fresh ideas.</p>
          {feed.recentlyCompleted.map((work) => (
            <div key={work.ideaId}>
              <span>
                <strong>{work.title}</strong>
                <span className={styles.status}>Reel exported</span>
              </span>
              <Link href="/app/library">View in Library</Link>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
