"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  instagramExportPath,
  type VideoWorkspace,
} from "@creator-pulse/contracts";
import { getAccessToken } from "../../lib/api";
import { videoApi } from "../../lib/video-api";
import {
  downloadBlob,
  videoError,
  videoPhase,
  videoWorking,
} from "../../lib/video-workspace";

export function VideoLibrary() {
  const [items, setItems] = useState<VideoWorkspace[]>([]),
    [cursor, setCursor] = useState<string | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [busy, setBusy] = useState("");
  useEffect(() => {
    let cancelled = false;
    const token = getAccessToken();
    if (!token) return;
    videoApi
      .library(token)
      .then((result) => {
        if (!cancelled) {
          setItems(result.items);
          setCursor(result.nextCursor);
        }
      })
      .catch((cause) => {
        if (!cancelled) setError(videoError(cause));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  async function more() {
    if (busy || !cursor) return;
    setBusy("more");
    try {
      const result = await videoApi.library(getAccessToken()!, cursor);
      setItems((value) => [...value, ...result.items]);
      setCursor(result.nextCursor);
    } catch (cause) {
      setError(videoError(cause));
    } finally {
      setBusy("");
    }
  }
  async function download(item: VideoWorkspace, id: string) {
    if (busy) return;
    setBusy(item.project._id);
    setError("");
    try {
      downloadBlob(
        await videoApi.download(getAccessToken()!, item.project._id, id),
      );
    } catch (cause) {
      setError(videoError(cause));
    } finally {
      setBusy("");
    }
  }
  return (
    <section className="video-library" aria-label="Your videos">
      <header>
        <div className="section-kicker">Your videos</div>
        <h2>Pick up where you left off.</h2>
        <p>
          Keep a downloaded copy. Availability dates appear below each video.
        </p>
      </header>
      {loading && <p role="status">Loading your videos…</p>}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {!loading && !error && !items.length && (
        <p>Open a saved script and choose Create video to add your voice.</p>
      )}
      <div className="video-library-grid">
        {items.map((item) => {
          const active = item.jobs.find(videoWorking),
            latest = item.jobs[0],
            [output, ...olderExports] = item.exports.filter(
              (value) => value.status === "succeeded",
            ),
            media = item.exportMedia.find(
              (value) => value._id === output?.outputMediaId,
            );
          const available = media && media.expiresAt > new Date().toISOString();
          return (
            <article key={item.project._id} className="video-panel">
              <span className="section-kicker">
                {active
                  ? videoPhase(active)
                  : available
                    ? "Ready to download"
                    : output
                      ? "Video expired"
                      : latest?.status === "failed"
                        ? "Needs attention"
                        : item.narration
                          ? "Preview & edit"
                          : "Add your voice"}
              </span>
              <h3>{item.project.script.content.split(/\n|[.!?।]/u)[0]}</h3>
              <p>
                {item.project.script.durationSeconds} seconds · Vertical video ·
                720p
              </p>
              {media && (
                <p className="video-helper">
                  Download by {new Date(media.expiresAt).toLocaleDateString()}
                </p>
              )}
              {item.narration ? (
                <p className="video-helper">
                  Recording available until{" "}
                  {new Date(item.narration.expiresAt).toLocaleDateString()}
                </p>
              ) : output ? (
                <p className="video-helper">
                  Recording unavailable. Add a recording to create a new export.
                </p>
              ) : null}
              <Link
                className="button button-quiet"
                href={`/app/videos/${item.project._id}`}
              >
                {active ? "View progress" : "Open video"}
              </Link>
              {available && output && (
                <button
                  className="button button-primary"
                  type="button"
                  disabled={Boolean(busy)}
                  onClick={() => void download(item, output._id)}
                >
                  {busy === item.project._id
                    ? "Preparing download…"
                    : "Download MP4"}
                </button>
              )}
              {output && (
                <Link
                  className="button button-quiet"
                  href={instagramExportPath(item.project._id, output._id)}
                >
                  Instagram sharing
                </Link>
              )}
              {olderExports.length > 0 && (
                <details>
                  <summary>Earlier exports</summary>
                  <ul>
                    {olderExports.map((previous) => (
                      <li key={previous._id}>
                        <Link
                          href={instagramExportPath(
                            item.project._id,
                            previous._id,
                          )}
                        >
                          Export from{" "}
                          {new Date(previous.createdAt).toLocaleString()}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </article>
          );
        })}
      </div>
      {cursor && (
        <button
          type="button"
          className="button button-quiet"
          disabled={Boolean(busy)}
          onClick={() => void more()}
        >
          {busy === "more" ? "Loading…" : "More videos"}
        </button>
      )}
    </section>
  );
}
