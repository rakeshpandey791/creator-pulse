"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { LANGUAGE_CATALOG } from "@creator-pulse/contracts";
import {
  authApi,
  discoveryApi,
  getAccessToken,
  type CreatorProfile,
  type IdeaCard,
  type TodayWork,
} from "../../../lib/api";
import {
  DiscoveryShell,
  taxonomyLabel,
} from "../../../components/discovery-ui";
import { nicheOptions, platformOptions } from "../../../lib/profile-options";
import { IdeaPreview } from "../../../components/explore/idea-preview";
import styles from "../../../components/explore/explore.module.css";

type Filters = { languageId: string; platformId: string; nicheId: string };
type SearchView = { query: string; filters: Filters; includeCreated: boolean };
const blank: Filters = { languageId: "", platformId: "", nicheId: "" };
const profileFilters = (p: CreatorProfile | null): Filters => ({
  languageId: p?.languageIds[0] ?? "",
  platformId: p?.platformIds[0] ?? "",
  nicheId: p?.nicheIds[0] ?? "",
});
const sameFilters = (a: Filters, b: Filters) =>
  JSON.stringify(a) === JSON.stringify(b);
type SearchResult = Awaited<ReturnType<typeof discoveryApi.search>>;

function ExploreIdea({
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
      const token = getAccessToken();
      if (saved) await discoveryApi.removeSave(token, idea.id);
      else await discoveryApi.action(token, idea.id, "save");
      setSaved(!saved);
    } catch {
      setError("Couldn’t save this change. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className={styles.card}>
      <div className={styles.preview}>
        <span>IDEA PREVIEW</span>
        <IdeaPreview idea={idea} />
      </div>
      <div className={styles.cardBody}>
        <h3>{idea.title}</h3>
        <p>{idea.filmingDirection || idea.summary}</p>
        <div className={styles.cardActions}>
          <Link
            className={styles.details}
            href={`/app/ideas/${encodeURIComponent(idea.id)}`}
          >
            View idea
          </Link>
          <button
            className={styles.save}
            type="button"
            aria-pressed={saved}
            aria-label={`${saved ? "Unsave" : "Save"} ${idea.title}`}
            disabled={busy}
            onClick={() => void save()}
          >
            <svg
              width="20"
              height="22"
              viewBox="0 0 24 24"
              fill={saved ? "currentColor" : "none"}
              stroke="currentColor"
              strokeWidth="1.8"
              aria-hidden="true"
            >
              <path d="M6 4h12v17l-6-4-6 4Z" />
            </svg>
            <span className="sr-only">{saved ? "Saved" : "Save"}</span>
          </button>
          <details className={styles.more}>
            <summary aria-label={`More actions for ${idea.title}`}>•••</summary>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError("");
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
        <Link
          className={`button button-quiet ${styles.create}`}
          href={`/app/ideas/${encodeURIComponent(idea.id)}/script`}
        >
          Create script · 3 credits
        </Link>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
      </div>
    </article>
  );
}

export default function ExplorePage() {
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<Filters>(blank);
  const [view, setView] = useState<SearchView>({
    query: "",
    filters: blank,
    includeCreated: false,
  });
  const [result, setResult] = useState<SearchResult>({
    items: [],
    nextCursor: null,
    query: "",
  });
  const [profile, setProfile] = useState<CreatorProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const [moreLoading, setMoreLoading] = useState(false);
  const [error, setError] = useState("");
  const [ownTopic, setOwnTopic] = useState(false);
  const [undo, setUndo] = useState<IdeaCard | null>(null);
  const [notice, setNotice] = useState("");
  const [sheetFilters, setSheetFilters] = useState<Filters>(blank);
  const [sheetInclude, setSheetInclude] = useState(false);
  const searchId = useRef(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const moreButton = useRef<HTMLButtonElement>(null);

  async function search(next: SearchView, refresh = false, cursor?: string) {
    if (!next.query.trim()) return;
    const token = getAccessToken();
    if (!token) {
      window.location.href = "/login";
      return;
    }
    const id = ++searchId.current;
    setError("");
    setNotice("");
    setUndo(null);
    setView(next);
    if (cursor) setMoreLoading(true);
    else {
      setLoading(true);
      setMoreLoading(false);
      setResult({ items: [], nextCursor: null, query: next.query });
    }
    const params = new URLSearchParams(window.location.search);
    params.set("q", next.query);
    for (const [key, value] of Object.entries(next.filters)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    if (next.includeCreated) params.set("includeCreated", "true");
    else params.delete("includeCreated");
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}?${params}`,
    );
    try {
      const data = await discoveryApi.search(token, {
        q: next.query,
        limit: 20,
        languageId: next.filters.languageId || undefined,
        platformId: next.filters.platformId || undefined,
        nicheId: next.filters.nicheId || undefined,
        includeCreated: next.includeCreated ? "true" : undefined,
        refresh: refresh ? "true" : undefined,
        cursor,
      });
      if (id !== searchId.current) return;
      setResult((previous) =>
        cursor
          ? {
              ...data,
              items: [
                ...new Map(
                  [...previous.items, ...data.items].map((item) => [
                    item.id,
                    item,
                  ]),
                ).values(),
              ],
            }
          : data,
      );
    } catch {
      if (id === searchId.current)
        setError(
          "Your search couldn’t finish. Your topic and filters are saved here. Please try again.",
        );
    } finally {
      if (id === searchId.current) {
        setLoading(false);
        setMoreLoading(false);
      }
    }
  }

  useEffect(() => {
    let active = true;
    const requestAtMount = searchId.current;
    const params = new URLSearchParams(window.location.search);
    setOwnTopic(params.get("mode") === "own-topic");
    const token = getAccessToken();
    if (!token) return;
    void authApi
      .profile(token)
      .catch(() => null)
      .then((p) => {
        if (!active) return;
        setProfile(p);
        if (searchId.current !== requestAtMount) return;
        const initial = profileFilters(p);
        for (const key of ["languageId", "platformId", "nicheId"] as const) {
          const value = params.get(key);
          if (value && value.length <= 100) initial[key] = value;
        }
        const q = params.get("q")?.slice(0, 500) ?? "";
        const restored = {
          query: q,
          filters: initial,
          includeCreated: params.get("includeCreated") === "true",
        };
        setFilters(initial);
        setView(restored);
        setQuery((current) => current || q);
        if (q) void search(restored);
      });
    return () => {
      active = false;
      searchId.current++;
    };
  }, []);

  function submit(event: FormEvent) {
    event.preventDefault();
    void search({
      query: query.trim(),
      filters,
      includeCreated: view.includeCreated,
    });
  }
  function chooseOwnTopic() {
    setOwnTopic(!ownTopic);
    const params = new URLSearchParams(window.location.search);
    if (!ownTopic) params.set("mode", "own-topic");
    else params.delete("mode");
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}?${params}`,
    );
    input.current?.focus();
  }
  function apply(nextFilters: Filters, includeCreated = view.includeCreated) {
    setFilters(nextFilters);
    const next = { ...view, filters: nextFilters, includeCreated };
    if (view.query) void search(next);
    else setView(next);
  }
  function openFilters() {
    setSheetFilters(filters);
    setSheetInclude(view.includeCreated);
    dialog.current?.showModal();
  }
  async function dismiss(idea: IdeaCard) {
    await discoveryApi.action(getAccessToken(), idea.id, "dismiss");
    setResult((current) => ({
      ...current,
      items: current.items.filter((item) => item.id !== idea.id),
    }));
    setUndo(idea);
    setNotice("Idea dismissed.");
  }
  const dirty = !sameFilters(filters, view.filters);
  const sheetDirty =
    !sameFilters(sheetFilters, view.filters) ||
    sheetInclude !== view.includeCreated;
  const appliedSummary = [
    view.filters.nicheId,
    view.filters.languageId,
    view.filters.platformId,
  ]
    .filter(Boolean)
    .map(taxonomyLabel)
    .join(" · ");

  function selects(
    value: Filters,
    update: (value: Filters) => void,
    prefix: string,
  ) {
    return (
      [
        ["Focus area", "nicheId", nicheOptions.map(([id]) => id)],
        [
          "Reel language",
          "languageId",
          LANGUAGE_CATALOG.map((item) => item.id),
        ],
        ["Platform", "platformId", platformOptions.map(([id]) => id)],
      ] as const
    ).map(([label, key, options]) => (
      <label
        key={key}
        className={styles.filterLabel}
        htmlFor={`${prefix}-${key}`}
      >
        {label}
        <select
          id={`${prefix}-${key}`}
          value={value[key]}
          onChange={(event) => update({ ...value, [key]: event.target.value })}
        >
          {!value[key] && <option value="">Use profile</option>}
          {[...new Set([value[key], ...options].filter(Boolean))].map((id) => (
            <option key={id} value={id}>
              {taxonomyLabel(id)}
            </option>
          ))}
        </select>
      </label>
    ));
  }

  return (
    <DiscoveryShell active="explore">
      <div className={styles.workspace}>
        <header className={styles.heading}>
          <h1>
            {ownTopic ? "Start with your own topic." : "Find your next Reel."}
          </h1>
          <p>
            {ownTopic
              ? "Tell us your direction. Find an angle you can make your own."
              : "Explore ideas made for your audience."}
          </p>
        </header>
        <form className={styles.search} onSubmit={submit}>
          <label htmlFor="idea-search">What do you want to create?</label>
          <div className={styles.searchRow}>
            <input
              ref={input}
              id="idea-search"
              aria-label="Search ideas"
              type="search"
              maxLength={500}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={
                ownTopic
                  ? "Your topic, audience question, or story…"
                  : "A topic, question, or everyday challenge…"
              }
            />
            <button
              className="button button-primary"
              type="submit"
              disabled={!query.trim()}
            >
              {ownTopic ? "Find an angle" : "Search"}
            </button>
          </div>
        </form>
        <div className={styles.prompts}>
          {["Beginner mistakes", "Everyday routines"].map((prompt) => (
            <button
              type="button"
              className={styles.prompt}
              key={prompt}
              onClick={() => {
                setQuery(
                  `${prompt}${filters.nicheId ? ` in ${taxonomyLabel(filters.nicheId)}` : ""}`,
                );
                input.current?.focus();
              }}
            >
              {prompt}
            </button>
          ))}
          <button
            type="button"
            className={styles.textButton}
            onClick={chooseOwnTopic}
          >
            {ownTopic ? "Use a recommended idea" : "Start with my own topic"}
          </button>
        </div>
        <div className={styles.filters} aria-label="Search preferences">
          <div className={styles.desktopFilters}>
            {selects(filters, setFilters, "search")}
            {dirty && (
              <button
                className="button"
                type="button"
                onClick={() => apply(filters)}
              >
                Apply filters
              </button>
            )}
          </div>
          <span className={styles.mobileSummary}>
            {appliedSummary || "Choose your search preferences"}
          </span>
          <button
            ref={moreButton}
            className={`button ${styles.moreFilters}`}
            type="button"
            onClick={openFilters}
            aria-haspopup="dialog"
          >
            Filters & audience
          </button>
        </div>
        {dirty && (
          <p className={styles.pending}>
            Filter changes haven’t been applied. Results still use{" "}
            {appliedSummary || "your previous preferences"}.
          </p>
        )}
        {error && (
          <div className={`${styles.message} ${styles.error}`} role="alert">
            <strong>Couldn’t find ideas right now.</strong>
            <p>{error}</p>
            <button
              className="button"
              type="button"
              onClick={() =>
                void search(
                  view,
                  false,
                  result.nextCursor && result.items.length
                    ? result.nextCursor
                    : undefined,
                )
              }
            >
              Retry search
            </button>
          </div>
        )}
        {notice && (
          <div className={styles.message} role="status">
            {notice}
            {undo && (
              <button
                className={styles.textButton}
                type="button"
                onClick={async () => {
                  try {
                    await discoveryApi.action(
                      getAccessToken(),
                      undo.id,
                      "restore",
                    );
                    setResult((current) => ({
                      ...current,
                      items: [
                        undo,
                        ...current.items.filter((item) => item.id !== undo.id),
                      ],
                    }));
                    setUndo(null);
                    setNotice("Idea restored.");
                  } catch {
                    setNotice("Couldn’t restore this idea. Try again.");
                  }
                }}
              >
                Undo
              </button>
            )}
          </div>
        )}
        <section className={styles.results} aria-label="Explore ideas">
          <div className={styles.resultHeading}>
            <div>
              <h2>{view.query ? "Ideas for you" : "Find a fresh angle"}</h2>
              <p>
                {view.query
                  ? `Results for “${view.query}”${appliedSummary ? ` · ${appliedSummary}` : ""}`
                  : "Search for a topic or choose a starting prompt."}
              </p>
            </div>
            <label className={styles.switch}>
              <input
                type="checkbox"
                checked={view.includeCreated}
                onChange={(event) => apply(view.filters, event.target.checked)}
              />
              Show completed
            </label>
          </div>
          {!view.includeCreated && (
            <p className="sr-only">Completed Reels hidden</p>
          )}
          {loading ? (
            <div
              className={styles.gallery}
              role="status"
              aria-label="Finding ideas"
              aria-busy="true"
            >
              <div className={styles.skeleton} />
              <div className={styles.skeleton} />
            </div>
          ) : result.items.length ? (
            <>
              <p className={styles.pending}>
                {result.items.every(
                  (idea) => idea.origin === "generated_variant",
                )
                  ? "AI suggestions you can adapt for your audience."
                  : "Idea previews are illustrations. Open an idea to review its details and sources."}
              </p>
              <div className={styles.gallery}>
                {result.items.map((idea) => (
                  <ExploreIdea key={idea.id} idea={idea} onDismiss={dismiss} />
                ))}
              </div>
              <div className={styles.emptyActions}>
                {result.nextCursor && (
                  <button
                    type="button"
                    className="button"
                    disabled={moreLoading}
                    onClick={() => void search(view, false, result.nextCursor!)}
                  >
                    {moreLoading ? "Loading more…" : "Load more ideas"}
                  </button>
                )}
                <button
                  type="button"
                  className={styles.textButton}
                  disabled={moreLoading}
                  onClick={() => void search(view, true)}
                >
                  Find new angles
                </button>
              </div>
            </>
          ) : !error && view.query ? (
            <div className={styles.empty}>
              <h2>No new ideas for this search</h2>
              <p>
                Try a broader topic or adjust your filters. Your existing
                scripts and Reels are available in Library.
              </p>
              <div className={styles.emptyActions}>
                <button
                  className="button"
                  type="button"
                  onClick={() => input.current?.focus()}
                >
                  Try a broader topic
                </button>
                <button
                  className={styles.textButton}
                  type="button"
                  onClick={() => apply(profileFilters(profile))}
                >
                  Reset to profile
                </button>
                <Link className={styles.details} href="/app/library">
                  Open Library
                </Link>
              </div>
            </div>
          ) : null}
        </section>
        {view.includeCreated && !loading && (
          <section className={styles.history} aria-labelledby="created-heading">
            <h2 id="created-heading">Previously created</h2>
            {result.previouslyCreated?.length ? (
              <ul>
                {result.previouslyCreated.map((work: TodayWork) => (
                  <li key={work.ideaId}>
                    <div>
                      <p>
                        {work.stage === "exported"
                          ? "Reel exported"
                          : work.stage === "script_ready"
                            ? "Script ready"
                            : work.stage === "voice_needed"
                              ? "Add narration"
                              : "Editing video"}
                      </p>
                      <h3>{work.title}</h3>
                    </div>
                    <Link className="button" href={work.href}>
                      {work.stage === "exported"
                        ? "View Reel"
                        : work.stage === "script_ready"
                          ? "Open script"
                          : "Continue editing"}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={styles.pending}>
                {view.query
                  ? "No previously created work matches this search."
                  : "Search a topic to find matching work you’ve already created."}
              </p>
            )}
            <Link className={styles.details} href="/app/library">
              Open Library
            </Link>
          </section>
        )}
        <dialog
          ref={dialog}
          className={styles.dialog}
          aria-labelledby="filter-heading"
          onClose={() => moreButton.current?.focus()}
          onClick={(event) => {
            if (event.target === dialog.current) dialog.current.close();
          }}
        >
          <div className={styles.dialogHeader}>
            <h2 id="filter-heading">Refine your ideas</h2>
            <button
              className={styles.save}
              type="button"
              aria-label="Close filters"
              onClick={() => dialog.current?.close()}
            >
              ✕
            </button>
          </div>
          <div className={styles.dialogBody}>
            {selects(sheetFilters, setSheetFilters, "sheet")}
            {sheetDirty && (
              <p>
                Changes apply when you select Apply filters. Results currently
                use {appliedSummary || "your previous preferences"}.
              </p>
            )}
            <details>
              <summary>Audience details</summary>
              <p>
                {profile?.audience.description ||
                  "Add your audience in Settings to personalize your ideas."}
              </p>
              <p>
                These filters apply to this search only. Your profile stays the
                same.
              </p>
            </details>
            <label className={styles.switch}>
              <input
                type="checkbox"
                checked={sheetInclude}
                onChange={(event) => setSheetInclude(event.target.checked)}
              />
              Show completed Reels
            </label>
          </div>
          <div className={styles.dialogFooter}>
            <button
              className={styles.textButton}
              type="button"
              onClick={() => setSheetFilters(profileFilters(profile))}
            >
              Reset to profile
            </button>
            <button
              className="button button-primary"
              type="button"
              onClick={() => {
                apply(sheetFilters, sheetInclude);
                dialog.current?.close();
              }}
            >
              Apply filters
            </button>
            <button
              className="button"
              type="button"
              onClick={() => dialog.current?.close()}
            >
              Cancel
            </button>
          </div>
        </dialog>
      </div>
    </DiscoveryShell>
  );
}
