"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type {
  SynthesisOptions,
  SynthesisTake,
  VideoProject,
} from "@creator-pulse/contracts";
import { getAccessToken } from "../../lib/api";
import { videoApi } from "../../lib/video-api";
import { videoError } from "../../lib/video-workspace";
export function AiVoice({
  project,
  disabled,
  onUse,
  onBusy,
  onMyVoice,
}: {
  project: VideoProject;
  disabled: boolean;
  onUse: (take: SynthesisTake) => Promise<void>;
  onBusy: (busy: boolean) => void;
  onMyVoice?: () => void;
}) {
  const [options, setOptions] = useState<SynthesisOptions | null>(null),
    [error, setError] = useState(""),
    [voice, setVoice] = useState(""),
    [speed, setSpeed] = useState(1),
    [consent, setConsent] = useState(false),
    [busy, setBusy] = useState(false),
    [take, setTake] = useState<SynthesisTake | null>(null),
    [audio, setAudio] = useState(""),
    [listened, setListened] = useState(false),
    [regenerate, setRegenerate] = useState(false);
  const lock = useRef(false),
    request = useRef<{ settings: string; key: string } | null>(null),
    alive = useRef(true),
    consentControl = useRef<HTMLInputElement>(null);
  const keyName = `creatorpulse.voice.${project.creatorId}.${project._id}`;
  async function refresh() {
    const next = await videoApi.voiceOptions(getAccessToken()!, project._id);
    if (alive.current) {
      setOptions(next);
      setVoice((v) => v || next.voices[0]?.id || "");
      setTake((t) =>
        t
          ? (next.takes.find((item) => item.id === t.id) ?? t)
          : (next.takes[0] ?? null),
      );
    }
  }
  useEffect(() => {
    alive.current = true;
    void refresh().catch((e) => setError(videoError(e)));
    return () => {
      alive.current = false;
    };
  }, [project._id]);
  useEffect(() => {
    let cancelled = false,
      url = "";
    setAudio("");
    setListened(false);
    if (take?.media)
      void videoApi
        .audio(getAccessToken()!, project._id, take.media._id)
        .then((blob) => {
          if (!cancelled) {
            url = URL.createObjectURL(blob);
            setAudio(url);
          }
        })
        .catch((e) => {
          if (!cancelled) setError(videoError(e));
        });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [take?.media?._id, project._id]);
  async function generate() {
    if (
      lock.current ||
      disabled ||
      !consent ||
      !options?.enabled ||
      (options.remainingCharacters !== null &&
        options.remainingCharacters < options.characters) ||
      (take && !regenerate)
    )
      return;
    lock.current = true;
    setBusy(true);
    onBusy(true);
    setError("");
    const settings = JSON.stringify([
      project.scriptRevisionId,
      voice,
      speed,
      regenerate,
    ]);
    try {
      if (!request.current) {
        try {
          request.current = JSON.parse(localStorage.getItem(keyName) ?? "null");
        } catch {
          /* Recovery is optional; the server also deduplicates identical requests. */
        }
      }
      if (request.current?.settings !== settings)
        request.current = { settings, key: crypto.randomUUID() };
      localStorage.setItem(keyName, JSON.stringify(request.current));
      const result = await videoApi.synthesize(getAccessToken()!, project._id, {
        schemaVersion: 1,
        expectedRevision: project.revision,
        idempotencyKey: request.current!.key,
        voiceId: voice,
        speed,
        consent: true,
        ...(regenerate ? { regenerate: true } : {}),
      });
      if (alive.current) {
        setTake(result);
        setRegenerate(false);
        await refresh();
      }
    } catch (e) {
      if (alive.current)
        setError(
          `${videoError(e)} Check saved takes before generating again; the request may already have used narration characters.`,
        );
    } finally {
      lock.current = false;
      if (alive.current) setBusy(false);
      onBusy(false);
    }
  }
  const selected = options?.voices.find((v) => v.id === voice);
  const providerQuota = options?.providerQuota;
  const providerShortfall =
    options &&
    providerQuota &&
    providerQuota.remainingCredits < options.characters;
  return (
    <section className="video-panel" aria-label="AI voice" aria-busy={busy}>
      <h2>Choose an AI voice</h2>
      <p>
        We’ll send your approved script to ElevenLabs to create narration. Your
        existing recording stays saved until you choose to replace it.
      </p>
      {error && !options?.enabled && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!options ? (
        <p role="status">Checking voices and narration allowance…</p>
      ) : (
        <>
          <p className="video-helper">{options.message}</p>
          {options.enabled && (
            <>
              <label className="video-field">
                Voice
                <select
                  value={voice}
                  disabled={busy || disabled}
                  onChange={(e) => setVoice(e.target.value)}
                >
                  {options.voices.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </label>
              {selected && (
                <div>
                  <p className="video-helper">
                    Voice sample · plays an existing sample, without generating
                    narration
                  </p>
                  <audio
                    controls
                    preload="none"
                    src={selected.previewUrl}
                    aria-label="Voice sample"
                    style={{ maxWidth: "100%" }}
                  />
                </div>
              )}
              <label className="video-field">
                Pace
                <select
                  value={speed}
                  disabled={busy || disabled}
                  onChange={(e) => setSpeed(Number(e.target.value))}
                >
                  <option value={0.9}>Slower</option>
                  <option value={1}>Natural</option>
                  <option value={1.1}>Faster</option>
                </select>
              </label>
              <p>
                {options.characters} characters per generation
                {options.remainingCharacters !== null
                  ? ` · ${options.remainingCharacters} app characters remaining`
                  : !providerQuota && ". Quota is managed by ElevenLabs."}
              </p>
              {providerQuota && (
                <div
                  className={
                    providerShortfall ? "video-notice" : "video-helper"
                  }
                  role="status"
                >
                  <p>
                    {providerShortfall
                      ? `This script needs ${options.characters.toLocaleString()} ElevenLabs credits. Only ${providerQuota.remainingCredits.toLocaleString()} are available.`
                      : `${providerQuota.remainingCredits.toLocaleString()} ElevenLabs credits available.`}
                    {providerQuota.resetsAt && (
                      <>
                        {" "}
                        Allowance resets on{" "}
                        {new Date(providerQuota.resetsAt).toLocaleDateString(
                          undefined,
                          { day: "numeric", month: "long", year: "numeric" },
                        )}
                        .
                      </>
                    )}
                  </p>
                  {providerShortfall && !take && onMyVoice && (
                    <button
                      className="button button-quiet"
                      type="button"
                      disabled={busy || disabled}
                      onClick={onMyVoice}
                    >
                      Record or upload my voice
                    </button>
                  )}
                </div>
              )}
              <p className="video-helper">
                Target: {project.script.durationSeconds} seconds. If speech does
                not fit, change pace or edit your script. We won’t cut it or
                automatically generate another take.
              </p>
              <label className="video-review">
                <input
                  type="checkbox"
                  ref={consentControl}
                  checked={consent}
                  disabled={busy || disabled}
                  onChange={(e) => setConsent(e.target.checked)}
                />{" "}
                I agree to send this script to ElevenLabs and use my narration
                allowance.
                {options.license === "noncommercial_test"
                  ? " This is a non-commercial test; I will include ElevenLabs attribution."
                  : ""}
              </label>
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
              {options.remainingCharacters !== null &&
                options.remainingCharacters < options.characters && (
                  <p className="video-notice" role="status">
                    AI voice allowance is too low for this script:{" "}
                    {options.characters} characters needed,{" "}
                    {options.remainingCharacters} remaining. Record or upload
                    your voice instead.
                  </p>
                )}
              {(!take || regenerate) && (
                <button
                  type="button"
                  className="button button-primary"
                  disabled={
                    disabled ||
                    busy ||
                    !consent ||
                    (options.remainingCharacters !== null &&
                      options.remainingCharacters < options.characters)
                  }
                  onClick={() => void generate()}
                >
                  {busy
                    ? "Preparing narration…"
                    : regenerate
                      ? "Generate a new take"
                      : "Generate narration"}
                </button>
              )}
              {busy && (
                <div role="status" aria-live="polite">
                  <div className="video-working-bar" aria-hidden="true" />
                  <p>
                    Generating your voice and synchronizing captions. Please
                    keep this page open. Your previous take is safe.
                  </p>
                </div>
              )}
            </>
          )}
        </>
      )}
      {take && (
        <div
          className="video-notice"
          role={
            take.status === "failed" || take.status === "unknown"
              ? "alert"
              : "status"
          }
        >
          <h3>
            {take.status === "failed"
              ? "Narration could not be prepared"
              : take.status === "unknown"
                ? "Narration status is unconfirmed"
                : take.status === "pending"
                  ? "Narration is being prepared"
                  : "Your AI narration is ready"}
          </h3>
          <p>{take.message}</p>
          {(take.status === "failed" || take.status === "unknown") && (
            <p>
              This is the saved result of your last attempt. Checking it does
              not generate another voice or use more characters.
            </p>
          )}
          {(take.status === "failed" || take.status === "unknown") && (
            <div className="video-recovery-actions">
              <Link
                className="button button-quiet"
                href={`/app/ideas/${project.script.ideaId}/script`}
              >
                Edit my script
              </Link>
              {onMyVoice && (
                <button
                  className="button button-quiet"
                  type="button"
                  disabled={busy || disabled}
                  onClick={onMyVoice}
                >
                  Record or upload my voice
                </button>
              )}
            </div>
          )}
          {take.media && (
            <p>
              Generated length: {take.media.durationSeconds.toFixed(1)} seconds
              · target: {project.script.durationSeconds} seconds. Choosing this
              take fits your video to its actual length.
            </p>
          )}
          {take.status === "ready" && take.media && (
            <>
              {audio ? (
                <audio
                  aria-label="Generated narration"
                  controls
                  src={audio}
                  onEnded={() => setListened(true)}
                  style={{ maxWidth: "100%" }}
                />
              ) : (
                <p>Loading saved narration…</p>
              )}
              {take.draft?.mode === "manual" && (
                <p>
                  Automatic timing was unavailable. You must check and correct
                  estimated caption timings in the editor.
                </p>
              )}
              <button
                className="button button-primary"
                type="button"
                disabled={disabled || busy || !listened}
                onClick={() => void onUse(take)}
              >
                {project.narrationMediaId
                  ? "Use AI voice instead"
                  : "Use this AI voice"}
              </button>
              {!listened && (
                <p className="video-helper">
                  Listen to the full take before using it.
                </p>
              )}
            </>
          )}
          <button
            className="button button-quiet"
            type="button"
            disabled={busy || disabled}
            onClick={() => void refresh().catch((e) => setError(videoError(e)))}
          >
            Check saved takes
          </button>
          {take.status !== "pending" && !regenerate && (
            <button
              className="button button-quiet"
              type="button"
              disabled={
                busy ||
                disabled ||
                !options?.enabled ||
                (options.remainingCharacters !== null &&
                  options.remainingCharacters < options.characters)
              }
              onClick={() => {
                request.current = null;
                try {
                  localStorage.removeItem(keyName);
                } catch {
                  /* Server deduplication remains authoritative. */
                }
                setRegenerate(true);
                setConsent(false);
                consentControl.current?.focus();
              }}
            >
              Prepare a new narration · uses more characters
            </button>
          )}
        </div>
      )}
      {options && options.takes.length > 1 && (
        <label className="video-field">
          Saved takes
          <select
            value={take?.id ?? ""}
            disabled={busy || disabled}
            onChange={(e) =>
              setTake(
                options.takes.find((t) => t.id === e.target.value) ?? null,
              )
            }
          >
            {options.takes.map((t) => (
              <option key={t.id} value={t.id}>
                {new Date(t.createdAt).toLocaleString()} · {t.status}
              </option>
            ))}
          </select>
        </label>
      )}
    </section>
  );
}
