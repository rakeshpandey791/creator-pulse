"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { LANGUAGE_CATALOG } from "@creator-pulse/contracts";
import {
  ApiError,
  authApi,
  discoveryApi,
  getAccessToken,
  type CreatorProfile,
  type IdeaCard,
} from "../../../lib/api";
import {
  DiscoveryShell,
  EmptyDiscovery,
  IdeaCardView,
  LoadingFeed,
  taxonomyLabel,
} from "../../../components/discovery-ui";

const nicheOptions = [1, 2, 3, 4, 5, 6].map(
  (value) => `5f4e5c8b-3f7b-4f2a-9b31-${String(value).padStart(12, "0")}`,
);
const platformOptions = [1, 2, 3].map(
  (value) => `7f4e5c8b-3f7b-4f2a-9b31-${String(value).padStart(12, "0")}`,
);

export default function ExplorePage() {
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [items, setItems] = useState<IdeaCard[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [newScriptMode, setNewScriptMode] = useState(false);
  const [plannerMode, setPlannerMode] = useState<"recommended" | "own-topic">(
    "recommended",
  );
  const [topicBrief, setTopicBrief] = useState("");
  const [profile, setProfile] = useState<CreatorProfile | null>(null);
  const [languageId, setLanguageId] = useState("");
  const [platformId, setPlatformId] = useState("");
  const [nicheId, setNicheId] = useState("");
  const cache = useRef(new Map<string, IdeaCard[]>());
  const searchId = useRef(0);
  async function search(nextQuery: string, refresh = false) {
    if (!nextQuery.trim()) return;
    const token = getAccessToken();
    if (!token) {
      window.location.href = "/login";
      return;
    }
    const id = ++searchId.current;
    const cacheKey = JSON.stringify([
      nextQuery.trim(),
      languageId,
      platformId,
      nicheId,
    ]);
    const cached = cache.current.get(cacheKey);
    if (cached && !refresh) {
      setItems(cached);
      setLoading(false);
      setError("");
      return;
    }
    setItems([]);
    setLoading(true);
    setError("");
    try {
      const result = await discoveryApi.search(token, {
        q: nextQuery || undefined,
        limit: 20,
        languageId: languageId || undefined,
        platformId: platformId || undefined,
        nicheId: nicheId || undefined,
        refresh: refresh ? "true" : undefined,
      });
      if (id === searchId.current) {
        cache.current.set(cacheKey, result.items);
        setItems(result.items);
      }
    } catch (cause) {
      if (id !== searchId.current) return;
      setError(
        cause instanceof ApiError
          ? cause.message
          : "Search is unavailable right now.",
      );
    } finally {
      if (id === searchId.current) setLoading(false);
    }
  }
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const composing = params.get("compose") === "1";
    setNewScriptMode(composing);
    if (params.get("mode") === "own-topic") chooseOwnTopic();
    const token = getAccessToken();
    if (token)
      void authApi
        .profile(token)
        .then((value) => {
          setProfile(value);
          setLanguageId(value?.languageIds[0] ?? "");
          setPlatformId(value?.platformIds[0] ?? "");
          setNicheId(value?.nicheIds[0] ?? "");
        })
        .catch(() => {});
    return () => {
      searchId.current++;
    };
  }, []);
  function submit(event: FormEvent) {
    event.preventDefault();
    const nextQuery = (plannerMode === "own-topic" ? topicBrief : query).trim();
    setSubmitted(nextQuery);
    void search(nextQuery);
  }
  function chooseOwnTopic() {
    searchId.current++;
    setPlannerMode("own-topic");
    setSubmitted("");
    setItems([]);
    setError("");
    setLoading(false);
  }
  return (
    <DiscoveryShell active="explore">
      <header className="page-heading page-heading-explore">
        <div>
          <div className="eyebrow">Explore / Find your angle</div>
          <h1>Start with a question.</h1>
          <p className="lead">
            Search the idea shelf when you already have a direction. No trend
            signal required.
          </p>
        </div>
      </header>
      {newScriptMode && (
        <section className="script-planner" aria-labelledby="planner-heading">
          <div>
            <div className="eyebrow">Tomorrow / your next post</div>
            <h2 id="planner-heading">What do you want to record tomorrow?</h2>
            <p>
              Start with a recommended idea or bring your own topic. We’ll turn
              it into three hooks, a spoken script and a CTA you can edit.
            </p>
          </div>
          <div
            className="planner-options"
            role="group"
            aria-label="Script starting point"
          >
            <button
              className={
                plannerMode === "recommended"
                  ? "planner-option active"
                  : "planner-option"
              }
              type="button"
              onClick={() => {
                if (plannerMode === "recommended") return;
                setPlannerMode("recommended");
                setQuery("");
                setSubmitted("");
                setItems([]);
                setLoading(false);
              }}
            >
              <strong>Use a recommended idea</strong>
              <span>See what fits your niche and audience today.</span>
            </button>
            <button
              className={
                plannerMode === "own-topic"
                  ? "planner-option active"
                  : "planner-option"
              }
              type="button"
              onClick={chooseOwnTopic}
            >
              <strong>Start with my own topic</strong>
              <span>Tell us the direction already on your mind.</span>
            </button>
          </div>
        </section>
      )}
      <form className="search-bar" onSubmit={submit}>
        <label htmlFor="idea-search">
          {plannerMode === "own-topic"
            ? "What do you want to talk about?"
            : "Search ideas"}
        </label>
        <div>
          <input
            id="idea-search"
            value={plannerMode === "own-topic" ? topicBrief : query}
            onChange={(event) => {
              if (plannerMode === "own-topic")
                setTopicBrief(event.target.value);
              else setQuery(event.target.value);
            }}
            placeholder={
              plannerMode === "own-topic"
                ? "e.g. simple mobility routines for desk workers"
                : "e.g. practical fitness habits"
            }
          />
          <button className="button button-primary" type="submit">
            {plannerMode === "own-topic" ? "Find an angle" : "Search"}{" "}
            <span aria-hidden="true">→</span>
          </button>
        </div>
      </form>
      {profile && (
        <section className="explore-context" aria-label="Search preferences">
          <p>
            Using your creator preferences for this search. Changes here won’t
            update your profile.
          </p>
          {(
            [
              [
                "Focus area",
                [...new Set([...profile.nicheIds, ...nicheOptions])],
                nicheId,
                setNicheId,
              ],
              [
                "Language",
                [
                  ...new Set([
                    ...profile.languageIds,
                    ...LANGUAGE_CATALOG.map((item) => item.id),
                  ]),
                ],
                languageId,
                setLanguageId,
              ],
              [
                "Platform",
                [...new Set([...profile.platformIds, ...platformOptions])],
                platformId,
                setPlatformId,
              ],
            ] as const
          ).map(([label, choices, value, setValue]) =>
            choices.length ? (
              <label key={label}>
                {label}{" "}
                <select
                  value={value}
                  onChange={(event) => setValue(event.target.value)}
                >
                  {choices.map((choice) => (
                    <option key={choice} value={choice}>
                      {taxonomyLabel(choice)}
                    </option>
                  ))}
                </select>
              </label>
            ) : null,
          )}
          {profile.audience.description && (
            <p>For {profile.audience.description}</p>
          )}
        </section>
      )}
      {!submitted && !loading && (
        <div>
          <p>
            Try a topic, question, or a challenge your audience wants to solve.
          </p>
          {profile?.nicheIds[0] && (
            <button
              type="button"
              onClick={() => {
                const suggestion = `A common mistake in ${taxonomyLabel(profile.nicheIds[0])}`;
                if (plannerMode === "own-topic") setTopicBrief(suggestion);
                else setQuery(suggestion);
              }}
            >
              A common mistake in {taxonomyLabel(profile.nicheIds[0])}
            </button>
          )}
        </div>
      )}
      {error && (
        <div className="error discovery-error" role="alert">
          {error}
        </div>
      )}
      {loading ? (
        <LoadingFeed />
      ) : items.length ? (
        <>
          <button
            type="button"
            className="button"
            onClick={() => void search(submitted, true)}
          >
            Find new angles
          </button>
          <div className="discovery-grid explore-grid">
            {items.map((idea) => (
              <IdeaCardView
                key={idea.id}
                idea={idea}
                onDismiss={(id) => {
                  setItems((current) =>
                    current.filter((item) => item.id !== id),
                  );
                  for (const [key, value] of cache.current)
                    cache.current.set(
                      key,
                      value.filter((item) => item.id !== id),
                    );
                }}
              />
            ))}
          </div>
        </>
      ) : error || !submitted ? null : (
        <EmptyDiscovery
          title="No close matches yet."
          message={
            submitted
              ? `Nothing matched “${submitted}”. Try a broader phrase or a different language.`
              : "Try a phrase from the kind of work you want to make."
          }
        />
      )}
    </DiscoveryShell>
  );
}
