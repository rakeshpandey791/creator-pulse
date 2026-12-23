"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  hasInstagramTestNarrationCredit,
  instagramExportPath,
  instagramReelPermalink,
  instagramTestNarrationCredit,
  type ConfirmInstagramPublish,
  type InstagramPublishFailure,
  type InstagramPublishHistory,
  type InstagramPublishResponse,
  type InstagramPublishStatus,
  type VideoExportSummary,
  type VideoMediaResponse,
} from "@creator-pulse/contracts";
import { ApiError, getAccessToken } from "../../lib/api";
import {
  beginInstagramConnection,
  instagramPublishApi,
  instagramRequest,
  type InstagramStatus,
} from "../../lib/instagram-api";
import { videoError } from "../../lib/video-workspace";

const labels: Record<InstagramPublishStatus, string> = {
  queued: "Preparing your Reel",
  creating: "Sending the video to Instagram",
  processing: "Instagram is processing the video",
  publishing: "Publishing your Reel",
  checking: "Checking Instagram",
  published: "Published to Instagram",
  failed: "Instagram couldn’t publish this Reel",
  expired: "Instagram’s upload expired",
  reconnect_required: "Reconnect Instagram",
};

const failures: Record<InstagramPublishFailure, string> = {
  connection_changed: "Reconnect the original Instagram account to continue.",
  export_unavailable:
    "This export is unavailable. Open a ready export to publish.",
  quota_reached:
    "Your Instagram account has reached its publishing limit. Try later.",
  rate_limited: "Instagram is limiting requests. Check again later.",
  integration_unavailable: "Instagram publishing is temporarily unavailable.",
  container_failed:
    "Instagram couldn’t process this video. You can confirm a fresh attempt.",
  container_unknown:
    "Instagram couldn’t confirm the upload. You can confirm a fresh attempt.",
  container_expired: "Confirm a fresh attempt to upload the saved video again.",
  processing_timeout: "Instagram didn’t finish preparing the video in time.",
  checking_needed: "Instagram hasn’t confirmed the outcome yet.",
};

function followsJob(job: InstagramPublishResponse) {
  if (job.retryable) return false;
  if (job.status === "published")
    return !!job.receipt?.mediaId && !job.receipt.permalink && !job.canCheck;
  return !job.canCheck;
}

function suggestedCaption(text?: string) {
  const sentences = (text ?? "")
    .trim()
    .split(/(?<=[.!?।])\s+|\n+/u)
    .filter(Boolean);
  const chosen: string[] = [];
  for (const sentence of sentences) {
    if (chosen.length && [...chosen.join(" "), " ", ...sentence].length > 400)
      break;
    chosen.push(sentence);
    if (chosen.length === 2) break;
  }
  return [...chosen.join(" ")].slice(0, 400).join("").trim();
}

const progressSteps = ["Preparing", "Uploading", "Processing", "Publishing"];
const progressIndex: Partial<Record<InstagramPublishStatus, number>> = {
  queued: 0,
  creating: 1,
  processing: 2,
  publishing: 3,
};

export function InstagramPublish({
  output,
  media,
  previewAnchor,
  startInReview,
}: {
  output: VideoExportSummary;
  media?: VideoMediaResponse;
  previewAnchor: string;
  startInReview: boolean;
}) {
  const { projectId, _id: exportId } = output;
  const heading = useId();
  const captionField = useRef<HTMLTextAreaElement>(null);
  const action = useRef(false);
  const pending = useRef<{ key: string; body: ConfirmInstagramPublish } | null>(
    null,
  );
  const live = useRef(true);
  const [history, setHistory] = useState<InstagramPublishHistory>();
  const [historyError, setHistoryError] = useState("");
  const [connection, setConnection] = useState<InstagramStatus>();
  const [connectionError, setConnectionError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState(startInReview);
  const [captionEdit, setCaption] = useState<string>();
  const [captionLoaded, setCaptionLoaded] = useState(false);
  const [feedEdit, setShareToFeed] = useState<boolean>();
  const [copyStatus, setCopyStatus] = useState("");
  const [expired, setExpired] = useState(false);
  const [nonCommercialConfirmed, setNonCommercialConfirmed] = useState(false);

  const available =
    !!media && !expired && Date.parse(media.expiresAt) > Date.now();
  const testNarration = !!output.nonCommercialNarration;
  const allowTestPost = testNarration && history?.allowsNonCommercialTest;
  const eligible = available && (!testNarration || allowTestPost);
  const jobs = history?.items ?? [];
  const latest = jobs[0];
  const active = jobs.some((job) => !job.retryable);
  const suggestion = suggestedCaption(output.captionSource);
  const suggested =
    testNarration && !hasInstagramTestNarrationCredit(suggestion)
      ? [instagramTestNarrationCredit, suggestion].filter(Boolean).join("\n")
      : suggestion;
  const caption =
    (active
      ? latest?.caption
      : (captionEdit ?? latest?.caption ?? suggested)) ?? "";
  const missingTestCredit =
    testNarration && !hasInstagramTestNarrationCredit(caption);
  const testConfirmationRequired =
    testNarration && (!nonCommercialConfirmed || missingTestCredit);
  const shareToFeed = feedEdit ?? latest?.shareToFeed ?? false;
  const captionLength = [...caption].length;
  const status = connection?.status;
  const destination = status === "connected" ? connection.connection : null;
  const reconnect =
    status === "reconnect_required" ||
    jobs.some((job) => job.failure === "connection_changed");
  const needsConnection =
    !destination || (reconnect && destination.id === latest?.connectionId);
  const publishing = !!history?.enabled && connection?.enabled;
  const canReview = publishing && eligible && !active && !needsConnection;
  const manualSharing =
    eligible &&
    history &&
    (!history.enabled || connection?.enabled === false) &&
    !active;

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(
        `creatorpulse.instagram.caption.${output.creatorId}.${exportId}`,
      );
      if (saved !== null) setCaption(saved);
    } catch {
      /* The caption remains editable for this session. */
    }
    setCaptionLoaded(true);
  }, [exportId, output.creatorId]);

  useEffect(() => {
    if (!captionLoaded || captionEdit === undefined) return;
    try {
      sessionStorage.setItem(
        `creatorpulse.instagram.caption.${output.creatorId}.${exportId}`,
        captionEdit,
      );
    } catch {
      /* Browser storage may be unavailable. */
    }
  }, [captionLoaded, captionEdit, exportId, output.creatorId]);

  const readHistory = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    try {
      const result = await instagramPublishApi.history(
        token,
        projectId,
        exportId,
      );
      if (live.current) {
        setHistory(result);
        setHistoryError("");
      }
    } catch (cause) {
      if (!live.current) return;
      if (cause instanceof ApiError && cause.status === 404) {
        // An older API or an environment without durable publishing still supports sharing the file.
        setHistory((value) => ({ enabled: false, items: value?.items ?? [] }));
        setHistoryError("");
      } else setHistoryError(videoError(cause));
    }
  }, [projectId, exportId]);

  const readConnection = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    setConnectionError("");
    try {
      const result = await instagramRequest<InstagramStatus>(token);
      if (live.current) setConnection(result);
    } catch (cause) {
      if (live.current) {
        setConnection(undefined);
        setConnectionError(videoError(cause));
      }
    }
  }, []);

  useEffect(() => {
    live.current = true;
    void readHistory();
    return () => {
      live.current = false;
    };
  }, [readHistory]);

  useEffect(() => {
    if (history?.enabled) void readConnection();
  }, [history?.enabled, readConnection]);

  useEffect(() => {
    if (busy || historyError || !history?.items.some(followsJob)) return;
    const timer = window.setTimeout(() => void readHistory(), 5000);
    return () => window.clearTimeout(timer);
  }, [busy, history, historyError, readHistory]);

  useEffect(() => {
    if (!media) return;
    const remaining = Date.parse(media.expiresAt) - Date.now();
    setExpired(remaining <= 0);
    if (remaining <= 0 || remaining > 2_147_483_647) return;
    const timer = window.setTimeout(() => setExpired(true), remaining);
    return () => window.clearTimeout(timer);
  }, [media]);

  async function run(work: (token: string) => Promise<void>) {
    const token = getAccessToken();
    if (!token || action.current) return;
    action.current = true;
    setBusy(true);
    setError("");
    try {
      await work(token);
    } catch (cause) {
      if (live.current) setError(videoError(cause));
    } finally {
      action.current = false;
      if (live.current) setBusy(false);
    }
  }

  function receive(job: InstagramPublishResponse) {
    setHistory(
      (value) =>
        value && {
          ...value,
          items: [
            job,
            ...value.items.filter((previous) => previous.id !== job.id),
          ],
        },
    );
  }

  async function confirm(token: string) {
    if (
      !canReview ||
      !review ||
      !destination ||
      !media ||
      captionLength > 2200 ||
      testConfirmationRequired ||
      historyError
    )
      return;
    const body: ConfirmInstagramPublish = {
      confirmed: true,
      connectionId: destination.id,
      sourceSha256: media.sha256,
      caption,
      shareToFeed,
      ...(testNarration && { nonCommercialTestConfirmed: true as const }),
    };
    if (
      !pending.current ||
      JSON.stringify(pending.current.body) !== JSON.stringify(body)
    )
      pending.current = { key: crypto.randomUUID(), body };
    try {
      const job = await instagramPublishApi.submit(
        token,
        projectId,
        exportId,
        pending.current.key,
        body,
      );
      pending.current = null;
      if (!live.current) return;
      receive(job);
      setCaption(undefined);
      setShareToFeed(undefined);
      setReview(false);
      setNonCommercialConfirmed(false);
    } catch (cause) {
      if (!live.current) return;
      // A lost response can follow a saved confirmation. Recover it before offering another action.
      await readHistory();
      if (cause instanceof ApiError && [403, 409].includes(cause.status))
        await readConnection();
      throw cause;
    }
  }

  async function copyCaption() {
    try {
      await navigator.clipboard.writeText(caption);
      setCopyStatus("Caption copied.");
    } catch {
      captionField.current?.focus();
      captionField.current?.select();
      setCopyStatus("Caption selected. Use your device’s copy command.");
    }
  }

  return (
    <section className="instagram-publish" aria-labelledby={heading}>
      <header className="instagram-sharing-header">
        <h3 id={heading}>Instagram sharing</h3>
      </header>
      {!history && !historyError && (
        <p role="status">Loading Instagram status…</p>
      )}
      {historyError && (
        <div className="video-notice">
          <p role="alert">{historyError}</p>
          <button
            className="button button-quiet"
            type="button"
            onClick={() => void readHistory()}
          >
            Reload publishing status
          </button>
        </div>
      )}
      {jobs.map((job) => {
        const link = instagramReelPermalink(job.receipt?.permalink);
        return (
          <div key={job.id} className="video-notice instagram-publish-status">
            <p role="status">
              <strong>{labels[job.status]}</strong> · @{job.username}
            </p>
            {job.failure && <p>{failures[job.failure]}</p>}
            {progressIndex[job.status] !== undefined && (
              <div
                className="instagram-progress"
                aria-label="Instagram publishing progress"
              >
                <progress aria-label={labels[job.status]} />
                <ol>
                  {progressSteps.map((step, index) => (
                    <li
                      key={step}
                      className={
                        index < progressIndex[job.status]!
                          ? "done"
                          : index === progressIndex[job.status]
                            ? "current"
                            : ""
                      }
                      aria-current={
                        index === progressIndex[job.status] ? "step" : undefined
                      }
                    >
                      {step}
                    </li>
                  ))}
                </ol>
              </div>
            )}
            {job.status === "checking" && (
              <p>
                Check your Instagram profile before uploading the video again.
              </p>
            )}
            {job.receipt && (
              <p>
                {new Date(job.receipt.confirmedAt).toLocaleString()} ·{" "}
                {job.shareToFeed ? "Reel and profile feed" : "Reel only"}
              </p>
            )}
            {link ? (
              <a
                className="button button-primary"
                href={link}
                target="_blank"
                rel="noopener noreferrer"
              >
                View Reel on Instagram
              </a>
            ) : (
              job.status === "published" && (
                <p>
                  Instagram confirmed publication.{" "}
                  {job.receipt?.mediaId
                    ? "The Reel link is being retrieved."
                    : "Open your Instagram profile to find the Reel."}
                </p>
              )
            )}
            {job.canCheck && (
              <button
                className="button button-quiet"
                type="button"
                disabled={busy}
                onClick={() =>
                  void run(async (token) => {
                    receive(await instagramPublishApi.check(token, job.id));
                  })
                }
              >
                Check Instagram status
              </button>
            )}
          </div>
        );
      })}
      {available && testNarration && (
        <p className="video-notice">
          {allowTestPost
            ? "You can publish this as a non-commercial test. Keep elevenlabs.io or 11.ai in the first line of the caption."
            : "This export uses AI narration licensed for non-commercial testing. Direct posting for these tests is disabled here."}
        </p>
      )}
      {manualSharing && (
        <div className="instagram-sharing-notice" role="note">
          <strong>Share from Instagram</strong>
          <p>
            Direct posting is currently unavailable. Download your video above
            and copy a caption below to share it manually.
          </p>
        </div>
      )}
      {history?.enabled && connectionError && (
        <div>
          <p role="alert">{connectionError}</p>
          <button
            className="button button-quiet"
            type="button"
            onClick={() => void readConnection()}
          >
            Retry Instagram connection check
          </button>
        </div>
      )}
      {publishing &&
        needsConnection &&
        (eligible || active) &&
        (connection.revocationPending ? (
          <p>
            Finish disconnecting Instagram in{" "}
            <a href="/app/settings/profile">Settings</a>.
          </p>
        ) : (
          <button
            className="button button-quiet"
            type="button"
            disabled={busy}
            onClick={() =>
              void run((token) =>
                beginInstagramConnection(
                  token,
                  instagramExportPath(projectId, exportId),
                ),
              )
            }
          >
            {reconnect || connection.connection
              ? "Reconnect Instagram"
              : "Connect Instagram"}
          </button>
        ))}
      {canReview && review && (
        <div className="video-notice">
          <strong>Review your Reel</strong>
          <p>
            Publishing to <strong>@{destination.username}</strong>
          </p>
          <a href={`#${previewAnchor}`}>Review the exact exported video</a>
        </div>
      )}
      {(available || latest) && (
        <div className="instagram-caption">
          <div className="instagram-caption-heading">
            <label htmlFor={`${heading}-caption`}>Instagram post caption</label>
            {!active && !testNarration && <span>Optional</span>}
          </div>
          {!active && captionEdit === undefined && !latest && caption && (
            <p className="video-helper">
              Suggested from your video script. Edit it before sharing.
            </p>
          )}
          <textarea
            id={`${heading}-caption`}
            ref={captionField}
            rows={4}
            placeholder="Add a hook, a little context, or a question for your viewers…"
            value={caption}
            maxLength={4400}
            readOnly={active || busy}
            onChange={(event) => {
              setCaption(event.target.value);
              setCopyStatus("");
            }}
            aria-describedby={`${heading}-caption-length`}
          />
          <div className="instagram-caption-footer">
            <p
              id={`${heading}-caption-length`}
              className={captionLength > 2200 ? "error" : "video-helper"}
            >
              {captionLength
                ? `${captionLength.toLocaleString()} / 2,200`
                : "Up to 2,200 characters"}
            </p>
            {caption.trim().length > 0 && (
              <button
                type="button"
                className="button button-quiet"
                onClick={() => void copyCaption()}
              >
                Copy caption
              </button>
            )}
          </div>
          {copyStatus && <p role="status">{copyStatus}</p>}
        </div>
      )}
      {canReview && !review && (
        <button
          className="button button-primary video-wide"
          type="button"
          onClick={() => setReview(true)}
        >
          Publish to Instagram
        </button>
      )}
      {canReview && review && (
        <>
          {testNarration && (
            <label className="video-review">
              <input
                type="checkbox"
                checked={nonCommercialConfirmed}
                disabled={busy}
                onChange={(event) =>
                  setNonCommercialConfirmed(event.target.checked)
                }
              />
              This public Reel is a non-commercial test. It is for personal
              testing without monetization, promotion, ads, or client work.
            </label>
          )}
          {missingTestCredit && (
            <p className="error">
              Add elevenlabs.io or 11.ai to the first line of the caption.
            </p>
          )}
          <label className="video-review">
            <input
              type="checkbox"
              checked={shareToFeed}
              disabled={busy}
              onChange={(event) => setShareToFeed(event.target.checked)}
            />
            Also share to the profile feed
          </label>
          <div className="instagram-actions">
            <button
              className="button button-primary"
              type="button"
              disabled={
                busy ||
                captionLength > 2200 ||
                !!historyError ||
                testConfirmationRequired
              }
              onClick={() => void run(confirm)}
            >
              {busy ? "Confirming…" : "Publish Reel"}
            </button>
            <button
              className="button button-quiet"
              type="button"
              disabled={busy}
              onClick={() => {
                setReview(false);
                setNonCommercialConfirmed(false);
              }}
            >
              Cancel review
            </button>
          </div>
        </>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </section>
  );
}
