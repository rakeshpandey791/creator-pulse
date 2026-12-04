"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  VIDEO_TEMPLATES,
  EDITORIAL_VIDEO_STYLE,
  type VideoWorkspace as Workspace,
  type VideoProject,
  type VideoAllowance,
  type VideoJobResponse,
} from "@creator-pulse/contracts";
import { getAccessToken, ApiError } from "../../lib/api";
import { videoApi } from "../../lib/video-api";
import {
  applyRecording,
  applyNarration,
  downloadBlob,
  splitCaption,
  validateVideoEdit,
  videoError,
  videoPhase,
  videoTime,
  videoWorking,
} from "../../lib/video-workspace";
import { taxonomyLabel } from "../discovery-ui";
import { ReviseVideoScript } from "./revise-script";
import { AiVoice } from "./ai-voice";
import { VoiceRecorder } from "./voice-recorder";
import { VideoPreview } from "./video-preview";
import { ExportPlayer } from "./export-player";
import { InstagramPublish } from "./instagram-publish";

const editHash = (p: VideoProject) =>
  JSON.stringify([p.scenes, p.captions, p.narrationMediaId]);
const localKey = (p: VideoProject) =>
  `creatorpulse.video.${p.creatorId}.${p._id}`;

export function VideoWorkspace({
  projectId,
  instagramExport = null,
}: {
  projectId: string;
  instagramExport?: string | null;
}) {
  const [selectedExport, setSelectedExport] = useState(instagramExport);
  const [voiceSource, setVoiceSource] = useState<"creator" | "ai">("creator");
  const [synthesizing, setSynthesizing] = useState(false);
  const [data, setData] = useState<Workspace | null>(null),
    [draft, setDraft] = useState<VideoProject | null>(null),
    [allowance, setAllowance] = useState<VideoAllowance | null>(null);
  const [step, setStep] = useState(1),
    [tab, setTab] = useState<"captions" | "scenes">("captions"),
    [busy, setBusy] = useState(false),
    [saving, setSaving] = useState(false),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [saveError, setSaveError] = useState(""),
    [conflict, setConflict] = useState(false),
    [reviewed, setReviewed] = useState(false),
    [seek, setSeek] = useState(0),
    [retryPoll, setRetryPoll] = useState(0),
    [pollPaused, setPollPaused] = useState(false),
    [savedMessage, setSavedMessage] = useState("All edits saved");
  const lock = useRef(false),
    server = useRef<VideoProject | null>(null),
    current = useRef<VideoProject | null>(null),
    uploadKey = useRef(""),
    uploadFile = useRef<Blob | null>(null),
    alive = useRef(true);
  current.current = draft;
  const active = data?.jobs.find(videoWorking),
    latest = data?.jobs[0];
  const narrationJob = data?.jobs.find(
    (job) =>
      job.kind === "narration" &&
      job.status === "review_required" &&
      job.output &&
      job.output.expiresAt > new Date().toISOString(),
  );
  const unapplied =
    narrationJob &&
    narrationJob.output?._id !== draft?.narrationMediaId &&
    (!data?.narration ||
      narrationJob.output!.createdAt > data.narration.createdAt)
      ? narrationJob
      : null;
  const output = data?.exports.find(
    (item) =>
      item.status === "succeeded" &&
      (selectedExport === null || item._id === selectedExport),
  );
  const exportMedia = data?.exportMedia.find(
    (item) => item._id === output?.outputMediaId,
  );
  const duration =
    data?.narration?.durationSeconds ?? draft?.script.durationSeconds ?? 30;
  const dirty = Boolean(
    draft && data && editHash(draft) !== editHash(data.project),
  );
  const expired = Boolean(
    output &&
    (!exportMedia || exportMedia.expiresAt <= new Date().toISOString()),
  );
  async function refreshAllowance() {
    try {
      setAllowance(await videoApi.allowance(getAccessToken()!));
    } catch {
      setAllowance(null);
    }
  }
  async function load() {
    const token = getAccessToken();
    if (!token) {
      window.location.href = "/login";
      return;
    }
    setLoading(true);
    setError("");
    try {
      const next = await videoApi.workspace(token, projectId);
      if (!alive.current) return;
      server.current = next.project;
      setData(next);
      let nextDraft = next.project;
      try {
        const raw = localStorage.getItem(localKey(next.project));
        if (raw) {
          const local = JSON.parse(raw);
          if (
            local.project?._id === projectId &&
            local.project.creatorId === next.project.creatorId
          ) {
            nextDraft = local.project;
            if (local.baseRevision !== next.project.revision) {
              setConflict(true);
              setSaveError(
                "These local edits are from an older revision. Copy any text you need, then reload the saved version.",
              );
            } else setSavedMessage("Recovered your unsaved edits");
          }
        }
      } catch {
        setSaveError(
          "Local edit recovery is unavailable. Your saved video is still available.",
        );
      }
      setDraft(nextDraft);
      const job = next.jobs.find(videoWorking);
      setStep(
        selectedExport !== null ||
          job?.kind === "export" ||
          next.exports.some((item) => item.status === "succeeded")
          ? 3
          : next.narration
            ? 2
            : 1,
      );
      await refreshAllowance();
    } catch (cause) {
      if (alive.current) {
        setError(videoError(cause));
        if (cause instanceof ApiError && cause.status === 401)
          window.location.href = "/login";
      }
    } finally {
      if (alive.current) setLoading(false);
    }
  }
  useEffect(() => {
    alive.current = true;
    void load();
    return () => {
      alive.current = false;
    };
  }, [projectId]);
  useEffect(() => {
    if (!draft || !dirty) return;
    try {
      localStorage.setItem(
        localKey(draft),
        JSON.stringify({
          baseRevision: server.current?.revision,
          project: draft,
        }),
      );
    } catch {
      setSaveError(
        "Your device could not keep a backup. Save your edits before leaving.",
      );
    }
  }, [draft, dirty]);
  async function run(action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (cause) {
      setError(videoError(cause));
    } finally {
      lock.current = false;
      if (alive.current) setBusy(false);
    }
  }
  async function persist(snapshot: VideoProject) {
    setSaving(true);
    const base = server.current!;
    try {
      const saved = await videoApi.save(
        getAccessToken()!,
        projectId,
        validateVideoEdit({ ...snapshot, revision: base.revision }, duration),
      );
      server.current = saved;
      setData((value) => ({ ...value!, project: saved }));
      setDraft((value) =>
        value ? { ...value, revision: saved.revision } : saved,
      );
      setSavedMessage("All edits saved");
      setSaveError("");
      if (current.current && editHash(current.current) === editHash(snapshot)) {
        try {
          localStorage.removeItem(localKey(saved));
        } catch {
          /* Server copy is authoritative. */
        }
      }
    } catch (cause) {
      setSaveError(videoError(cause));
      if (cause instanceof ApiError && cause.status === 409) setConflict(true);
      throw cause;
    } finally {
      setSaving(false);
    }
  }
  useEffect(() => {
    if (!dirty || busy || active || conflict || saveError || !draft) return;
    const timer = setTimeout(() => void run(() => persist(draft)), 800);
    return () => clearTimeout(timer);
  }, [draft, dirty, busy, active?._id, conflict, saveError]);
  useEffect(() => {
    if (!active) return;
    let cancelled = false,
      timer: ReturnType<typeof setTimeout>,
      polls = 0,
      failures = 0;
    setPollPaused(false);
    async function poll() {
      if (cancelled) return;
      if (document.hidden) {
        timer = setTimeout(() => void poll(), 5000);
        return;
      }
      try {
        const job = await videoApi.status(
          getAccessToken()!,
          projectId,
          active!._id,
        );
        if (cancelled) return;
        failures = 0;
        if (!videoWorking(job)) {
          const next = await videoApi.workspace(getAccessToken()!, projectId);
          if (cancelled) return;
          setData(next);
          await refreshAllowance();
          return;
        }
        setData((value) => ({
          ...value!,
          jobs: value!.jobs.map((item) => (item._id === job._id ? job : item)),
        }));
      } catch (cause) {
        if (cancelled) return;
        failures++;
        if (failures >= 3) {
          setError(`We couldn’t check progress. ${videoError(cause)}`);
          setPollPaused(true);
          return;
        }
      }
      if (++polls >= 60) {
        setPollPaused(true);
        return;
      }
      timer = setTimeout(
        () => void poll(),
        Math.min(10000, 3000 + polls * 250),
      );
    }
    timer = setTimeout(() => void poll(), 1500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [active?._id, projectId, retryPoll]);
  function change(update: (value: VideoProject) => VideoProject) {
    setReviewed(false);
    setSavedMessage("Unsaved edits");
    if (!conflict) setSaveError("");
    setDraft((value) => update(value!));
  }
  function registerJob(job: VideoJobResponse) {
    setData((value) => ({
      ...value!,
      jobs: [job, ...value!.jobs.filter((item) => item._id !== job._id)],
    }));
  }
  async function upload(file: Blob) {
    if (lock.current) return;
    if (
      file !== uploadFile.current ||
      latest?.status === "failed" ||
      latest?.status === "cancelled"
    ) {
      uploadKey.current = crypto.randomUUID();
      uploadFile.current = file;
    }
    // The recorder keeps the take after a transport failure, so this same key can safely be retried.
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      registerJob(
        await videoApi.upload(
          getAccessToken()!,
          projectId,
          server.current!.revision,
          uploadKey.current,
          file,
        ),
      );
    } catch (cause) {
      setError(videoError(cause));
      throw cause;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function useRecording() {
    if (!unapplied) return;
    await run(async () => {
      const next = applyRecording(server.current!, unapplied);
      const saved = await videoApi.save(
        getAccessToken()!,
        projectId,
        validateVideoEdit(next, unapplied.output!.durationSeconds),
      );
      server.current = saved;
      setDraft(saved);
      setData((value) => ({
        ...value!,
        project: saved,
        narration: unapplied.output!,
      }));
      setStep(2);
      setReviewed(false);
    });
  }
  async function exportVideo() {
    if (!draft || dirty || !reviewed || conflict) return;
    await run(async () => {
      const keyName = `${localKey(draft)}.export.${draft.revision}`;
      let key = localStorage.getItem(keyName);
      if (!key || ["failed", "cancelled"].includes(latest?.status ?? "")) {
        key = crypto.randomUUID();
        localStorage.setItem(keyName, key);
      }
      const prepared = await videoApi.prepare(
        getAccessToken()!,
        projectId,
        draft.revision,
        key,
      );
      setData((value) => ({
        ...value!,
        exports: [
          prepared,
          ...value!.exports.filter((item) => item._id !== prepared._id),
        ],
      }));
      const job = await videoApi.start(
        getAccessToken()!,
        projectId,
        prepared._id,
      );
      registerJob(job);
      if (selectedExport !== null) {
        setSelectedExport(null);
        const url = new URL(window.location.href);
        url.searchParams.delete("instagramExport");
        window.history.replaceState(window.history.state, "", url);
      }
      setStep(3);
      await refreshAllowance();
    });
  }
  async function download() {
    if (!output) return;
    await run(async () =>
      downloadBlob(
        await videoApi.download(getAccessToken()!, projectId, output._id),
      ),
    );
  }
  function discardLocal() {
    if (!data) return;
    localStorage.removeItem(localKey(data.project));
    setDraft(data.project);
    server.current = data.project;
    setConflict(false);
    setSaveError("");
    setReviewed(false);
  }
  if (loading)
    return (
      <div className="video-loading" role="status" aria-busy="true">
        Loading your video workspace…
        <div className="detail-skeleton" />
      </div>
    );
  if (!data || !draft)
    return (
      <div className="video-panel">
        <h1>Your video couldn’t be opened.</h1>
        <p role="alert" className="error">
          {error}
        </p>
        <button
          type="button"
          className="button button-quiet"
          onClick={() => void load()}
        >
          Try again
        </button>
        <Link href="/app/library" className="button button-quiet">
          Back to Library
        </Link>
      </div>
    );
  const failed =
    !active && latest && ["failed", "cancelled"].includes(latest.status);
  const disabled = busy || Boolean(active) || !data.processingEnabled;
  const existingCurrentDownload = Boolean(
    output && !expired && output.projectRevision === draft.revision && !dirty,
  );
  const allowanceEmpty = allowance?.available === 0 && !existingCurrentDownload;
  return (
    <div className="video-workspace">
      <div className="video-topline">
        <Link href={`/app/ideas/${draft.script.ideaId}/script`}>
          ← Back to script
        </Link>
        <Link href="/app/library">Library</Link>
        <div className="video-badges">
          <span>{taxonomyLabel(draft.script.language)}</span>
          <span>{duration.toFixed(duration % 1 ? 1 : 0)} sec</span>
          <span>Vertical (9:16)</span>
        </div>
      </div>
      <nav className="video-stepper" aria-label="Video steps">
        {["Choose voice", "Preview & edit", "Download"].map((label, index) => (
          <button
            type="button"
            key={label}
            aria-current={step === index + 1 ? "step" : undefined}
            disabled={
              busy ||
              synthesizing ||
              (index === 1 && !data.narration) ||
              (index === 2 &&
                !output &&
                active?.kind !== "export" &&
                latest?.kind !== "export")
            }
            onClick={() => setStep(index + 1)}
          >
            {index + 1}. {label}
          </button>
        ))}
      </nav>
      <header className="video-heading">
        <div className="section-kicker">
          Step {step} of 3 ·{" "}
          {step === 1
            ? "Choose voice"
            : step === 2
              ? "Preview & edit"
              : "Your video"}
        </div>
        <h1>
          {step === 1
            ? "Make it your video."
            : step === 2
              ? "Your words, brought to life."
              : active
                ? "Making your video"
                : output
                  ? output.projectRevision === data.project.revision
                    ? "Your video is ready."
                    : "Your last video is available."
                  : "Let’s finish your video."}
        </h1>
        <p>
          {step === 1
            ? "Record your voice or choose an AI voice. We’ll add diagrams and captions."
            : step === 2
              ? "Listen to your recording. Correct the captions and diagrams before you export."
              : "Keep a copy of your vertical video, ready for Shorts and Reels."}
        </p>
      </header>
      {!data.processingEnabled && (
        <p className="video-notice" role="status">
          Video processing is not enabled in this environment yet. Your saved
          script and existing downloads are available.
        </p>
      )}
      {data.narration?.synthesis && (
        <p className="video-notice" role="note">
          AI-generated voice.{" "}
          {data.narration.synthesis.license === "noncommercial_test"
            ? "Non-commercial testing only. Include ElevenLabs attribution; this narration is not licensed for monetized or client videos."
            : "Review pronunciation and captions before sharing."}
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {active && (
        <section
          className="video-panel video-job"
          aria-label="Video processing"
        >
          <h2 role="status" aria-live="polite">
            {videoPhase(active)}
          </h2>
          {active.progress ? (
            <>
              <progress
                aria-label="Rendering progress"
                max={active.progress.total}
                value={active.progress.completed}
              />
              <p>
                {Math.round(
                  (active.progress.completed / active.progress.total) * 100,
                )}
                % rendered
              </p>
            </>
          ) : (
            <div className="video-working-bar" aria-hidden="true" />
          )}
          <p>
            Your script and edits are saved. You can return to this video from
            Library.
          </p>
          {pollPaused && (
            <>
              <p>Progress checks are paused. Your job may still be running.</p>
              <button
                type="button"
                className="button button-quiet"
                onClick={() => setRetryPoll((value) => value + 1)}
              >
                Check progress
              </button>
            </>
          )}
          <button
            className="button button-quiet"
            type="button"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                registerJob(
                  await videoApi.cancel(
                    getAccessToken()!,
                    projectId,
                    active._id,
                  ),
                );
                await refreshAllowance();
              })
            }
          >
            Cancel preparation
          </button>
        </section>
      )}
      {failed && (
        <div className="video-notice" role="status">
          <strong>{videoPhase(latest)}</strong>
          <p>
            {latest.error?.message ??
              "Your script and edits are saved. This attempt did not use a successful video export."}
          </p>
          <button
            type="button"
            className="button button-quiet"
            onClick={() => setStep(latest.kind === "export" ? 2 : 1)}
          >
            {latest.kind === "export"
              ? "Review and try again"
              : "Choose another recording"}
          </button>
        </div>
      )}
      {step === 1 && (
        <div className="video-voice-grid">
          <section className="video-panel video-script">
            <h2>Script teleprompter</h2>
            <p className="video-helper">
              Read naturally · {draft.script.durationSeconds} seconds
            </p>
            <div lang={draft.script.language}>
              {draft.script.content.split(/\n+/u).map((text, index) => (
                <p key={index}>{text}</p>
              ))}
            </div>
          </section>
          <div>
            <ReviseVideoScript
              project={data.project}
              disabled={disabled || dirty || conflict || synthesizing}
              onBusy={setSynthesizing}
              onOpen={(id) => {
                window.location.href = `/app/videos/${id}`;
              }}
            />
            <fieldset
              disabled={busy || Boolean(active) || synthesizing}
              className="video-panel"
            >
              <legend>Voice source</legend>
              <label className="video-review">
                <input
                  type="radio"
                  name="voice-source"
                  value="creator"
                  checked={voiceSource === "creator"}
                  onChange={() => setVoiceSource("creator")}
                />{" "}
                My voice
              </label>
              <label className="video-review">
                <input
                  type="radio"
                  name="voice-source"
                  value="ai"
                  checked={voiceSource === "ai"}
                  onChange={() => setVoiceSource("ai")}
                />{" "}
                AI voice
              </label>
            </fieldset>
            {voiceSource === "ai" ? (
              <AiVoice
                project={server.current ?? draft}
                disabled={disabled || dirty || conflict || synthesizing}
                onBusy={setSynthesizing}
                onMyVoice={() => setVoiceSource("creator")}
                onUse={async (take) => {
                  if (!take.media) return;
                  await run(async () => {
                    const next = applyNarration(
                      server.current!,
                      take.media!,
                      take.draft,
                    );
                    const saved = await videoApi.save(
                      getAccessToken()!,
                      projectId,
                      validateVideoEdit(next, take.media!.durationSeconds),
                    );
                    server.current = saved;
                    setDraft(saved);
                    setData((value) => ({
                      ...value!,
                      project: saved,
                      narration: take.media!,
                    }));
                    setReviewed(false);
                    setStep(2);
                  });
                }}
              />
            ) : unapplied ? (
              <div className="video-panel">
                <h2>Your recording is ready.</h2>
                <p>
                  Next, check the words against your recording. You can correct
                  captions and diagrams before exporting.
                </p>
                <button
                  className="button button-primary"
                  type="button"
                  disabled={busy || Boolean(active)}
                  onClick={() => void useRecording()}
                >
                  Review recording & captions →
                </button>
              </div>
            ) : (
              <VoiceRecorder
                target={draft.script.durationSeconds}
                disabled={disabled}
                onConfirm={upload}
              />
            )}
          </div>
        </div>
      )}
      {step === 2 && (
        <div className="video-editor-grid">
          <div>
            <VideoPreview
              project={data.project}
              duration={duration}
              seek={seek}
              saved={!dirty}
            />
            <button
              type="button"
              className="button button-quiet video-wide"
              disabled={busy || Boolean(active) || dirty}
              onClick={() => setStep(1)}
            >
              Replace recording
            </button>
          </div>
          <section
            className="video-panel video-editor"
            aria-label="Video editor"
          >
            {draft.storyboard && (
              <div className="video-notice">
                <p>
                  Rebuild diagrams from your saved script. Your recording and
                  previous downloads stay available.
                </p>
                <button
                  type="button"
                  className="button button-quiet"
                  disabled={busy || dirty || saving || Boolean(active)}
                  onClick={() =>
                    void run(async () => {
                      const saved = await videoApi.save(
                        getAccessToken()!,
                        projectId,
                        {
                          ...validateVideoEdit(server.current!, duration),
                          templateVersion: EDITORIAL_VIDEO_STYLE,
                          refreshVisuals: true,
                        },
                      );
                      server.current = saved;
                      setDraft(saved);
                      setData((value) => ({ ...value!, project: saved }));
                      setReviewed(false);
                      setSavedMessage("Updated visuals saved");
                    })
                  }
                >
                  {draft.templateVersion === "saffron-v1"
                    ? "Use updated visuals"
                    : "Refresh visuals"}
                </button>
              </div>
            )}
            <div className="video-tabs">
              {(["captions", "scenes"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={tab === value}
                  onClick={() => setTab(value)}
                >
                  {value === "captions"
                    ? `Captions (${draft.captions.length})`
                    : "Scenes & diagrams"}
                </button>
              ))}
            </div>
            <p className="video-helper" role="status">
              {dirty ? "Saving your edits…" : savedMessage}
            </p>
            {narrationJob?.draft?.mode === "manual" && (
              <p className="video-notice">
                Automatic captions need manual correction. These starting
                captions use your saved script, not a verified transcript.
                Listen and correct the spoken words and timings.
              </p>
            )}
            {narrationJob?.draft?.warnings.map((warning) => (
              <p key={warning} className="video-helper">
                {warning}
              </p>
            ))}
            {saveError && (
              <div className="error" role="alert">
                <p>{saveError}</p>
                {conflict ? (
                  <button
                    className="button button-quiet"
                    type="button"
                    onClick={discardLocal}
                  >
                    Reload saved version
                  </button>
                ) : (
                  <button
                    className="button button-quiet"
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setSaveError("");
                      void run(() => persist(draft));
                    }}
                  >
                    Save edits again
                  </button>
                )}
              </div>
            )}
            <fieldset
              disabled={(busy && !saving) || Boolean(active) || conflict}
              className="video-edit-fields"
            >
              <legend className="sr-only">
                {tab === "captions"
                  ? "Edit captions"
                  : "Edit scene text and diagrams"}
              </legend>
              {tab === "captions"
                ? draft.captions.map((caption, index) => (
                    <article className="video-edit-row" key={caption.id}>
                      <button
                        type="button"
                        className="video-time-link"
                        onClick={() => setSeek(caption.start)}
                      >
                        Caption {index + 1} · {videoTime(caption.start)}–
                        {videoTime(caption.end)}
                      </button>
                      <label>
                        Words for caption {index + 1}
                        <textarea
                          maxLength={160}
                          value={caption.text}
                          onChange={(event) =>
                            change((value) => ({
                              ...value,
                              captions: value.captions.map((item, i) =>
                                i === index
                                  ? { ...item, text: event.target.value }
                                  : item,
                              ),
                            }))
                          }
                        />
                      </label>
                      <div className="video-timings">
                        <label>
                          Start (seconds)
                          <input
                            type="number"
                            min="0"
                            max={duration}
                            step="0.1"
                            value={Number(caption.start.toFixed(2))}
                            onChange={(event) =>
                              change((value) => ({
                                ...value,
                                captions: value.captions.map((item, i) =>
                                  i === index
                                    ? {
                                        ...item,
                                        start: Number(event.target.value),
                                      }
                                    : item,
                                ),
                              }))
                            }
                          />
                        </label>
                        <label>
                          End (seconds)
                          <input
                            type="number"
                            min="0"
                            max={duration}
                            step="0.1"
                            value={Number(caption.end.toFixed(2))}
                            onChange={(event) =>
                              change((value) => ({
                                ...value,
                                captions: value.captions.map((item, i) =>
                                  i === index
                                    ? {
                                        ...item,
                                        end: Number(event.target.value),
                                      }
                                    : item,
                                ),
                              }))
                            }
                          />
                        </label>
                      </div>
                      <button
                        type="button"
                        className="button button-quiet"
                        onClick={() => {
                          try {
                            const captions = splitCaption(
                              draft.captions,
                              index,
                            );
                            change((value) => ({ ...value, captions }));
                          } catch (cause) {
                            setError(videoError(cause));
                          }
                        }}
                      >
                        Split caption {index + 1}
                      </button>
                    </article>
                  ))
                : draft.scenes.map((scene, index) => (
                    <article key={scene.id} className="video-edit-row">
                      <h3>
                        Scene {index + 1} · {videoTime(scene.start)}–
                        {videoTime(scene.end)}
                      </h3>
                      <label>
                        Diagram for scene {index + 1}
                        <select
                          value={scene.template}
                          onChange={(event) =>
                            change((value) => ({
                              ...value,
                              scenes: value.scenes.map((item, i) =>
                                i === index
                                  ? {
                                      ...item,
                                      template: event.target
                                        .value as typeof item.template,
                                    }
                                  : item,
                              ),
                            }))
                          }
                        >
                          {VIDEO_TEMPLATES.map((template) => (
                            <option value={template} key={template}>
                              {
                                {
                                  opening: "Opening",
                                  steps: "Steps",
                                  comparison: "Comparison",
                                  timeline: "Timeline",
                                  closing: "Closing",
                                }[template]
                              }
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Scene {index + 1} heading
                        <input
                          maxLength={120}
                          value={scene.title}
                          onChange={(event) =>
                            change((value) => ({
                              ...value,
                              scenes: value.scenes.map((item, i) =>
                                i === index
                                  ? { ...item, title: event.target.value }
                                  : item,
                              ),
                            }))
                          }
                        />
                      </label>
                      <label>
                        Scene {index + 1} labels (one per line)
                        <textarea
                          value={scene.labels.join("\n")}
                          onChange={(event) =>
                            change((value) => ({
                              ...value,
                              scenes: value.scenes.map((item, i) =>
                                i === index
                                  ? {
                                      ...item,
                                      labels: event.target.value.split("\n"),
                                    }
                                  : item,
                              ),
                            }))
                          }
                        />
                      </label>
                    </article>
                  ))}
            </fieldset>
            <div className="video-export-confirm">
              <p>
                <strong>
                  {duration.toFixed(duration % 1 ? 1 : 0)} seconds · 720p ·
                  Vertical MP4 (9:16)
                </strong>
              </p>
              <p>
                {allowance
                  ? `${allowance.available} of ${allowance.limit} free exports available this month.`
                  : "Video allowance will be checked when processing is enabled."}{" "}
                One successful new export uses one slot. Downloads of the same
                file are free.
              </p>
              {allowanceEmpty && (
                <div
                  className="video-notice"
                  id="video-export-allowance"
                  role="status"
                >
                  <strong>
                    Your monthly video export allowance is used up.
                  </strong>
                  <p>
                    {allowance?.used} completed exports
                    {allowance?.reserved
                      ? ` and ${allowance.reserved} in progress`
                      : ""}
                    . Your script credits are separate. New slots become
                    available on{" "}
                    {new Date(allowance!.resetsAt).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                      timeZone: "UTC",
                    })}
                    .
                  </p>
                  <button
                    type="button"
                    className="button button-secondary"
                    disabled={busy}
                    onClick={() => void refreshAllowance()}
                  >
                    Check allowance again
                  </button>
                  {output && !expired && (
                    <button
                      type="button"
                      className="button button-secondary"
                      onClick={() => setStep(3)}
                    >
                      Download previous version
                    </button>
                  )}
                  <Link href="/app/library">Open saved videos in Library</Link>
                </div>
              )}
              <label className="video-review">
                <input
                  type="checkbox"
                  checked={reviewed}
                  disabled={dirty || busy || Boolean(active) || conflict}
                  onChange={(event) => setReviewed(event.target.checked)}
                />
                I listened and checked the captions and diagrams.
              </label>
              <button
                type="button"
                className="button button-primary video-wide"
                disabled={
                  disabled ||
                  dirty ||
                  !reviewed ||
                  conflict ||
                  Boolean(saveError) ||
                  !data.narration ||
                  allowanceEmpty
                }
                aria-describedby={
                  allowanceEmpty ? "video-export-allowance" : undefined
                }
                onClick={() =>
                  existingCurrentDownload ? setStep(3) : void exportVideo()
                }
              >
                {existingCurrentDownload
                  ? "View saved export →"
                  : "Export video →"}
              </button>
            </div>
          </section>
        </div>
      )}
      {step === 3 && (!active || selectedExport !== null) && output && (
        <div className="video-export-grid">
          {!expired && (
            <div id="exported-video" tabIndex={-1}>
              <ExportPlayer
                key={output._id}
                projectId={projectId}
                exportId={output._id}
              />
            </div>
          )}
          <div className="video-panel">
            <h2>Export complete</h2>
            {output.projectRevision !== data.project.revision && (
              <p className="video-notice">
                This download is your last completed version. Your latest edits
                need a new export.
              </p>
            )}
            <p>Exported {new Date(output.createdAt).toLocaleString()}</p>
            <dl className="video-file-details">
              <div>
                <dt>Duration</dt>
                <dd>{exportMedia?.durationSeconds ?? duration} seconds</dd>
              </div>
              <div>
                <dt>Resolution</dt>
                <dd>720 × 1280 (9:16)</dd>
              </div>
              <div>
                <dt>Format</dt>
                <dd>MP4 · H.264 / AAC</dd>
              </div>
              {exportMedia && (
                <div>
                  <dt>File size</dt>
                  <dd>{(exportMedia.bytes / 1024 / 1024).toFixed(1)} MB</dd>
                </div>
              )}
            </dl>
            <p className="video-notice">
              {expired
                ? data.narration
                  ? "This download has expired. Create a new export to download it."
                  : "This download has expired. Add a recording to make a new export."
                : `Download by ${new Date(exportMedia!.expiresAt).toLocaleDateString()}. Keep a copy on your device.`}
            </p>
            <p className="video-helper">
              {data.narration
                ? `Current recording available until ${new Date(data.narration.expiresAt).toLocaleDateString()}.`
                : "Recording unavailable. Add a recording to make a new export."}
            </p>
            <button
              className="button button-primary video-wide"
              type="button"
              disabled={busy || expired}
              onClick={() => void download()}
            >
              {busy ? "Preparing download…" : "Download video (MP4)"}
            </button>
            <p className="video-helper">
              Downloading this file again won’t use another video export.
            </p>
            <InstagramPublish
              key={output._id}
              output={output}
              media={exportMedia}
              previewAnchor="exported-video"
              startInReview={selectedExport !== null}
            />
            <Link
              href="/app/library"
              className="button button-quiet video-wide"
            >
              Back to Library
            </Link>
            <button
              type="button"
              className="button button-quiet video-wide"
              onClick={() => {
                setReviewed(false);
                setStep(data.narration ? 2 : 1);
              }}
            >
              Edit video
            </button>
          </div>
        </div>
      )}
      {step === 3 && selectedExport !== null && !output && (
        <div className="video-notice">
          <p>This saved export is unavailable.</p>
          <Link href={`/app/videos/${projectId}`}>
            Open the video workspace
          </Link>
        </div>
      )}
      {step === 3 &&
        selectedExport === null &&
        !active &&
        !output &&
        !failed && (
          <p className="video-notice">
            Review your captions and diagrams, then choose Export video.
          </p>
        )}
    </div>
  );
}
