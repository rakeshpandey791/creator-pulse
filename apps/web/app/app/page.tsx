"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ApiError,
  discoveryApi,
  getAccessToken,
  type DiscoveryFeed,
} from "../../lib/api";
import {
  DiscoveryShell,
  EmptyDiscovery,
  IdeaCardView,
  LoadingFeed,
  taxonomyLabel,
} from "../../components/discovery-ui";

import { TodayDashboard } from "../../components/today/today-dashboard";

const OWN_TOPIC = "/app/explore?compose=1&mode=own-topic";

export default function TodayPage() {
  const [feed, setFeed] = useState<DiscoveryFeed | null>(null);
  const [error, setError] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);
  const [composeMode, setComposeMode] = useState(false);
  const latestRequest = useRef(0);
  const loadFeed = useCallback(async () => {
    const token = getAccessToken();
    if (!token) {
      window.location.href = "/login";
      return;
    }
    const requestId = ++latestRequest.current;
    setError("");
    try {
      const next = await discoveryApi.dailyFeed(token, { limit: 20 });
      if (requestId === latestRequest.current) setFeed(next);
    } catch {
      if (requestId !== latestRequest.current) return;
      setError(
        "We couldn’t load your ideas. Try again or start with a topic of your own.",
      );
    }
  }, []);
  useEffect(() => {
    setComposeMode(
      new URLSearchParams(window.location.search).get("compose") === "1",
    );
    void loadFeed();
    const refresh = () => {
      if (!document.hidden) void loadFeed();
    };
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [loadFeed]);
  async function loadMore() {
    if (!feed?.nextCursor || loadingMore) return;
    const token = getAccessToken();
    if (!token) {
      window.location.href = "/login";
      return;
    }
    setLoadingMore(true);
    setError("");
    try {
      const next = await discoveryApi.dailyFeed(token, {
        limit: 20,
        cursor: feed.nextCursor,
      });
      setFeed((current) =>
        current
          ? current.profileVersion === next.profileVersion
            ? {
                ...next,
                items: [
                  ...current.items,
                  ...next.items.filter(
                    (idea) =>
                      !current.items.some((item) => item.id === idea.id),
                  ),
                ],
              }
            : next
          : next,
      );
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? cause.message
          : "We could not load more ideas.",
      );
    } finally {
      setLoadingMore(false);
    }
  }
  const context = [
    feed?.items[0]?.nicheId ?? feed?.context?.nicheIds[0],
    feed?.items[0]?.languageId ?? feed?.context?.languageIds[0],
  ]
    .filter((value): value is string => Boolean(value))
    .map(taxonomyLabel)
    .join(" · ");
  const needsProfile = feed?.fallback.kind === "profile_required";

  function dismissFromFeed(id: string) {
    if (feed?.items.length === 1) {
      void loadFeed();
      return;
    }
    setFeed(
      (current) =>
        current && {
          ...current,
          items: current.items.filter((idea) => idea.id !== id),
        },
    );
  }

  if (!composeMode)
    return (
      <DiscoveryShell active="today">
        <TodayDashboard
          feed={feed}
          error={error}
          onRetry={() => void loadFeed()}
          onMore={() => void loadMore()}
          loadingMore={loadingMore}
        />
      </DiscoveryShell>
    );

  return (
    <DiscoveryShell active="today">
      <header className="page-heading page-heading-today">
        <div>
          <div className="eyebrow">
            {composeMode
              ? "Tomorrow / one clear next step"
              : "Today / your next idea"}
          </div>
          <h1>
            {composeMode
              ? "Start with your best next idea."
              : "What should you create today?"}
          </h1>
          <p className="lead">
            {composeMode
              ? "We’ll use your audience and niche to help you choose one idea, then turn it into a script you can record tomorrow."
              : "Ideas you can film, matched to your creator profile."}
          </p>
          {context && <p className="muted-copy">For {context}</p>}
        </div>
      </header>
      {error && feed && (
        <div className="error discovery-error" role="alert">
          {error}
        </div>
      )}
      {!feed && !error && <LoadingFeed />}
      {!feed && error && (
        <EmptyDiscovery
          title="Your ideas couldn’t load"
          message={error}
          action={
            <div className="tomorrow-plan-actions">
              <button
                className="button button-primary"
                type="button"
                onClick={() => void loadFeed()}
              >
                Try again
              </button>
              <Link className="button button-quiet" href={OWN_TOPIC}>
                Explore your own topic
              </Link>
            </div>
          }
        />
      )}
      {feed && !feed.items.length && (
        <EmptyDiscovery
          title={
            needsProfile
              ? "Finish your creator profile"
              : "No new ideas for your picks right now"
          }
          message={
            needsProfile
              ? "Choose your niche, language and platform so we can find ideas that fit."
              : "Start with a topic of your own or return to an idea you’ve already saved."
          }
          action={
            needsProfile ? (
              <Link className="button button-primary" href="/onboarding">
                Finish setup
              </Link>
            ) : (
              <div className="tomorrow-plan-actions">
                <Link className="button button-primary" href={OWN_TOPIC}>
                  Explore your own topic
                </Link>
                <Link className="button button-quiet" href="/app/library">
                  Open Library
                </Link>
              </div>
            )
          }
        />
      )}
      {feed?.items.length ? (
        <>
          {composeMode ? (
            <section
              className="tomorrow-plan"
              aria-labelledby="tomorrow-plan-title"
            >
              <div className="section-kicker">
                {feed.items[0].starter
                  ? "Starter idea"
                  : "Your recommended starting point"}
              </div>
              <h2 id="tomorrow-plan-title">Plan your next post.</h2>
              <strong>{feed.items[0].title}</strong>
              <p>{feed.items[0].summary}</p>
              <div
                className="tomorrow-plan-steps"
                aria-label="What happens next"
              >
                <span>
                  <b>1</b> Choose the idea
                </span>
                <span>
                  <b>2</b> Tell us your message
                </span>
                <span>
                  <b>3</b> Make, edit and save
                </span>
              </div>
              <div className="tomorrow-plan-actions">
                <Link
                  className="button button-primary"
                  href={`/app/ideas/${encodeURIComponent(feed.items[0].id)}`}
                >
                  Review this idea <span aria-hidden="true">→</span>
                </Link>
                <Link className="text-action" href={OWN_TOPIC}>
                  I have my own topic
                </Link>
              </div>
            </section>
          ) : (
            <div className="feed-section-heading">
              <div>
                <div className="section-kicker">
                  {feed.items[0].starter
                    ? "A place to start"
                    : "Featured recommendation"}
                </div>
                <p>Top pick for today</p>
              </div>
              <Link className="text-action" href={OWN_TOPIC}>
                Bring your own topic →
              </Link>
            </div>
          )}
          {!composeMode && (
            <div className="discovery-grid">
              {feed.items.map((idea, index) => (
                <IdeaCardView
                  key={idea.id}
                  idea={idea}
                  featured={index === 0}
                  onDismiss={dismissFromFeed}
                />
              ))}
            </div>
          )}
          {composeMode && (
            <Link className="text-action tomorrow-more" href="/app/explore">
              See more ideas
            </Link>
          )}
        </>
      ) : null}
      {feed?.nextCursor && (
        <button
          className="button button-quiet load-more"
          type="button"
          onClick={() => void loadMore()}
          disabled={loadingMore}
        >
          {loadingMore ? "Loading ideas…" : "Load more ideas"}
        </button>
      )}
    </DiscoveryShell>
  );
}
