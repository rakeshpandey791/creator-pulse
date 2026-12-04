"use client";
import { useRef, useState } from "react";
import { videoApi } from "../../lib/video-api";
import { getAccessToken } from "../../lib/api";
import { videoError } from "../../lib/video-workspace";
export function CreateVideo({
  generationId,
  assetId,
  content,
  duration,
}: {
  generationId: string;
  assetId: string;
  content: string;
  duration: number;
}) {
  const [open, setOpen] = useState(false),
    [approved, setApproved] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const projectKey = useRef("");
  const lock = useRef(false),
    revision = useRef<{ content: string; id: string } | null>(null);
  const eligible = Boolean(
    generationId &&
    assetId &&
    content.trim() &&
    duration >= 30 &&
    duration <= 60,
  );
  async function create() {
    if (lock.current || !approved || !eligible) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const token = getAccessToken();
      if (!token) {
        window.location.href = "/login";
        return;
      }
      if (revision.current?.content !== content) {
        const script = await videoApi.approve(token, {
          schemaVersion: 1,
          generationId,
          assetId,
          content,
          approved: true,
        });
        revision.current = { content, id: script._id };
        projectKey.current = crypto.randomUUID();
      }
      const project = await videoApi.create(
        token,
        revision.current!.id,
        projectKey.current,
      );
      window.location.href = `/app/videos/${project._id}`;
    } catch (cause) {
      setError(videoError(cause));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="video-entry">
      <button
        type="button"
        className="button button-quiet"
        disabled={!eligible || busy}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        Create video <span aria-hidden="true">→</span>
      </button>
      <p className="video-helper">
        Turn your reviewed 30–60-second script into diagrams and captions using
        your own voice.
      </p>
      {open && (
        <div className="video-notice">
          <label className="video-review">
            <input
              type="checkbox"
              checked={approved}
              onChange={(event) => setApproved(event.target.checked)}
            />
            I reviewed this script and want to use it for my video.
          </label>
          <p>
            Next: record or upload your voice, check the captions, then export.
            Successful videos use a separate free video allowance.
          </p>
          <button
            type="button"
            className="button button-primary"
            disabled={!approved || busy}
            onClick={() => void create()}
          >
            {busy ? "Preparing your video…" : "Add my voice →"}
          </button>
          {busy && (
            <p role="status">
              Preparing scenes from your script. Your words are safe.
            </p>
          )}
        </div>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
