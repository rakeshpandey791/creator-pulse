"use client";
import { useEffect, useRef, useState } from "react";
import {
  composeSpokenScript,
  type VideoProject,
} from "@creator-pulse/contracts";
import {
  generationApi,
  getAccessToken,
  type GenerationOperation,
} from "../../lib/api";
import { SCRIPT_CREDIT_COST } from "../../lib/script-workspace";
import { videoApi } from "../../lib/video-api";
import { videoError } from "../../lib/video-workspace";
export function ReviseVideoScript({
  project,
  disabled,
  onBusy,
  onOpen,
}: {
  project: VideoProject;
  disabled: boolean;
  onBusy: (busy: boolean) => void;
  onOpen: (id: string) => void;
}) {
  const [open, setOpen] = useState(false),
    [text, setText] = useState(project.script.content),
    [instructions, setInstructions] = useState(
      "Keep the same topic. Make it simple, concise and natural to speak.",
    ),
    [duration, setDuration] = useState(project.script.durationSeconds),
    [approved, setApproved] = useState(false),
    [operation, setOperation] = useState<GenerationOperation | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [paused, setPaused] = useState(false);
  const lock = useRef(false),
    request = useRef<{ settings: string; key: string } | null>(null),
    revision = useRef<{ signature: string; id: string; key: string } | null>(
      null,
    );
  const recoveryKey = `creatorpulse.video.rewrite.${project.creatorId}.${project._id}`;
  const working =
    operation?.status === "queued" || operation?.status === "running";
  const source =
    operation?.status === "succeeded"
      ? operation.assets?.find((a) => a.assetType === "script")
      : null;
  useEffect(() => {
    onBusy(busy || Boolean(working));
    return () => onBusy(false);
  }, [busy, working]);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(recoveryKey);
      if (saved)
        void generationApi
          .status(getAccessToken()!, saved)
          .then((next) => {
            setOperation(next);
            setOpen(true);
          })
          .catch(() => {
            /* A missing previous operation must not start another generation. */
          });
    } catch {
      /* Optional local recovery. */
    }
  }, [project._id]);
  useEffect(() => {
    if (!working || paused) return;
    let cancelled = false,
      timer: ReturnType<typeof setTimeout>,
      count = 0;
    const poll = async () => {
      try {
        const next = await generationApi.status(
          getAccessToken()!,
          operation!.operationId,
        );
        if (cancelled) return;
        setOperation(next);
        if (next.status !== "running" && next.status !== "queued") return;
        if (++count >= 40) {
          setPaused(true);
          return;
        }
      } catch (e) {
        if (!cancelled) {
          setError(videoError(e));
          setPaused(true);
        }
        return;
      }
      if (!cancelled) timer = setTimeout(() => void poll(), 3000);
    };
    timer = setTimeout(() => void poll(), 1500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [operation?.operationId, working, paused]);
  useEffect(() => {
    if (source) {
      setText(
        composeSpokenScript(
          operation?.assets?.find((asset) => asset.assetType === "hook")
            ?.content,
          source.content,
          operation?.assets?.find((asset) => asset.assetType === "cta")
            ?.content ?? "",
        ),
      );
      setApproved(false);
    }
  }, [source?._id]);
  async function regenerate() {
    if (lock.current || disabled || working) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setApproved(false);
    try {
      const original = await generationApi.status(
        getAccessToken()!,
        project.script.generationId,
      );
      const asset = original.assets?.find(
        (a) => a._id === project.script.assetId,
      );
      if (operation && !["queued", "running"].includes(operation.status))
        request.current = null;
      const settings = JSON.stringify([duration, instructions]);
      if (request.current?.settings !== settings)
        request.current = { settings, key: crypto.randomUUID() };
      const next = await generationApi.start(
        getAccessToken()!,
        project.script.ideaId,
        {
          language: project.script.language,
          platform: original.platformId,
          outputs: ["script"],
          durationSeconds: duration,
          tone: asset?.tone ?? "friendly",
          creatorContext:
            `Rewrite the approved topic for a ${duration}-second spoken video. ${instructions.trim().slice(0, 300)}\nApproved text:\n${project.script.content.slice(0, 750)}`.slice(
              0,
              1200,
            ),
        },
        request.current!.key,
      );
      setOperation(next);
      setPaused(false);
      try {
        localStorage.setItem(recoveryKey, next.operationId);
      } catch {
        /* The returned operation stays available during this session. */
      }
    } catch (e) {
      setError(videoError(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function useScript() {
    if (lock.current || disabled || working || !approved || !text.trim())
      return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const generationId = source
          ? operation!.operationId
          : project.script.generationId,
        assetId = source?._id ?? project.script.assetId;
      const signature = JSON.stringify([generationId, assetId, text]);
      if (revision.current?.signature !== signature) {
        const saved = await videoApi.approve(getAccessToken()!, {
          schemaVersion: 1,
          generationId,
          assetId,
          content: text,
          approved: true,
        });
        revision.current = {
          signature,
          id: saved._id,
          key: crypto.randomUUID(),
        };
      }
      const next = await videoApi.create(
        getAccessToken()!,
        revision.current!.id,
        revision.current!.key,
      );
      onOpen(next._id);
    } catch (e) {
      setError(videoError(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <section className="video-panel" aria-label="Revise video script">
      <h2>Your script</h2>
      <p>
        Edit the words here or generate a new version before making narration.
        Existing recordings and downloads stay with this video.
      </p>
      <button
        className="button button-quiet"
        type="button"
        disabled={disabled || busy || Boolean(working)}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? "Hide script editor" : "Edit or regenerate script"}
      </button>
      {open && (
        <>
          <label className="video-field">
            Script
            <textarea
              aria-label="Video script"
              rows={9}
              maxLength={12000}
              value={text}
              disabled={disabled || busy || Boolean(working)}
              onChange={(e) => {
                setText(e.target.value);
                setApproved(false);
              }}
            />
          </label>
          <p className="video-helper">
            {text.length} characters · Manual edits are free. A new video copy
            will use the approved script; audio is generated separately.
          </p>
          <label className="video-field">
            What should change?
            <input
              maxLength={300}
              value={instructions}
              disabled={disabled || busy || Boolean(working)}
              onChange={(e) => setInstructions(e.target.value)}
            />
          </label>
          <label className="video-field">
            New script length
            <select
              value={duration}
              disabled={disabled || busy || Boolean(working)}
              onChange={(e) => setDuration(Number(e.target.value))}
            >
              {[30, 45, 60].map((d) => (
                <option key={d} value={d}>
                  {d} seconds
                </option>
              ))}
            </select>
          </label>
          <p>
            Regenerating uses {SCRIPT_CREDIT_COST} script credits. It does not
            generate narration or refill the AI voice allowance.
          </p>
          <button
            className="button button-quiet"
            type="button"
            disabled={disabled || busy || Boolean(working)}
            onClick={() => void regenerate()}
          >
            Regenerate script · {SCRIPT_CREDIT_COST} credits
          </button>
          {(working || busy) && (
            <div role="status" aria-live="polite">
              <div className="video-working-bar" aria-hidden="true" />
              <p>
                {working
                  ? "Writing your new script. Your current video is safe."
                  : "Saving your request…"}
              </p>
            </div>
          )}
          {working && paused && (
            <button
              type="button"
              className="button button-quiet"
              onClick={() => {
                setError("");
                setPaused(false);
              }}
            >
              Check script progress
            </button>
          )}
          {operation?.status === "failed" && (
            <p className="error" role="alert">
              {operation.error?.message ??
                "The new script could not be completed. Your current script is safe."}
            </p>
          )}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {!working && (
            <>
              <label className="video-review">
                <input
                  type="checkbox"
                  checked={approved}
                  disabled={disabled || busy}
                  onChange={(e) => setApproved(e.target.checked)}
                />{" "}
                I reviewed these words and want to use this script.
              </label>
              <button
                type="button"
                className="button button-primary"
                disabled={disabled || busy || !approved || !text.trim()}
                onClick={() => void useScript()}
              >
                Use this script for a new video
              </button>
            </>
          )}
        </>
      )}
    </section>
  );
}
