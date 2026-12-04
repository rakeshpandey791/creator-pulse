"use client";
import { useEffect, useRef, useState } from "react";
import { VIDEO_LIMITS } from "@creator-pulse/contracts";
import { videoError, videoTime } from "../../lib/video-workspace";

export function VoiceRecorder({
  target,
  disabled,
  onConfirm,
}: {
  target: number;
  disabled: boolean;
  onConfirm(file: Blob): Promise<void>;
}) {
  const [mode, setMode] = useState<"record" | "upload">("record");
  const [file, setFile] = useState<Blob | null>(null),
    [url, setUrl] = useState("");
  const [recording, setRecording] = useState(false),
    [requesting, setRequesting] = useState(false),
    [confirming, setConfirming] = useState(false),
    [takeDuration, setTakeDuration] = useState<number | null>(null),
    [seconds, setSeconds] = useState(0),
    [error, setError] = useState("");
  const stream = useRef<MediaStream | null>(null),
    recorder = useRef<MediaRecorder | null>(null),
    mounted = useRef(true),
    busy = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (recorder.current?.state === "recording") recorder.current.stop();
      stream.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);
  useEffect(() => {
    if (!file) {
      setUrl("");
      return;
    }
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  useEffect(() => {
    if (!recording) return;
    const started = performance.now();
    const timer = setInterval(() => {
      const value = (performance.now() - started) / 1000;
      setSeconds(value);
      if (value >= Math.min(59, target + 1)) recorder.current?.stop();
    }, 100);
    return () => clearInterval(timer);
  }, [recording, target]);
  async function start() {
    if (busy.current || disabled || recording) return;
    busy.current = true;
    setRequesting(true);
    setError("");
    try {
      if (
        !navigator.mediaDevices?.getUserMedia ||
        typeof MediaRecorder === "undefined"
      )
        throw new Error(
          "Recording isn’t supported on this device. Upload an audio file instead.",
        );
      const next = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mounted.current) {
        next.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = next;
      const mime = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"].find(
        (type) => MediaRecorder.isTypeSupported(type),
      );
      const capture = new MediaRecorder(
        next,
        mime ? { mimeType: mime } : undefined,
      );
      recorder.current = capture;
      const chunks: Blob[] = [];
      let total = 0;
      const startedAt = performance.now();
      capture.ondataavailable = (event) => {
        if (event.data.size) {
          total += event.data.size;
          chunks.push(event.data);
          if (
            total > VIDEO_LIMITS.maxUploadBytes &&
            capture.state === "recording"
          )
            capture.stop();
        }
      };
      capture.onstop = () => {
        next.getTracks().forEach((track) => track.stop());
        if (mounted.current) {
          setRecording(false);
          const duration = (performance.now() - startedAt) / 1000;
          setSeconds(duration);
          setTakeDuration(duration);
          if (total > VIDEO_LIMITS.maxUploadBytes) {
            setError("This recording is too large. Try a shorter take.");
            return;
          }
          if (duration < 30) {
            setError(
              "Record at least 30 seconds, or upload a complete recording.",
            );
            return;
          }
          setFile(
            new Blob(chunks, {
              type: capture.mimeType || mime || "audio/webm",
            }),
          );
        }
      };
      capture.onerror = () => {
        next.getTracks().forEach((track) => track.stop());
        if (mounted.current) {
          setRecording(false);
          setError(
            "Recording stopped unexpectedly. Try again or upload audio.",
          );
        }
      };
      setFile(null);
      setTakeDuration(null);
      setSeconds(0);
      capture.start(250);
      setRecording(true);
    } catch (cause) {
      stream.current?.getTracks().forEach((track) => track.stop());
      if (mounted.current) {
        setMode("upload");
        setError(
          cause instanceof DOMException && cause.name === "NotAllowedError"
            ? "Microphone access was blocked. You can upload audio instead."
            : videoError(cause),
        );
      }
    } finally {
      busy.current = false;
      if (mounted.current) setRequesting(false);
    }
  }
  async function confirm() {
    if (!file || busy.current || disabled) return;
    if (
      takeDuration !== null &&
      (takeDuration < 30 ||
        takeDuration > 60 ||
        Math.abs(takeDuration - target) > 2)
    ) {
      setError(
        `This recording is ${Math.round(takeDuration)} seconds; your script is ${target} seconds. Record again within 2 seconds of the target. Your take has not been trimmed.`,
      );
      return;
    }
    busy.current = true;
    setConfirming(true);
    setError("");
    try {
      await onConfirm(file);
    } catch (cause) {
      setError(videoError(cause));
    } finally {
      busy.current = false;
      if (mounted.current) setConfirming(false);
    }
  }
  return (
    <section aria-label="Your recording" className="video-voice-controls">
      <div className="video-tabs" aria-label="Recording method">
        {(["record", "upload"] as const).map((value) => (
          <button
            type="button"
            key={value}
            aria-pressed={mode === value}
            disabled={disabled || confirming || recording || requesting}
            onClick={() => setMode(value)}
          >
            {value === "record" ? "Record my voice" : "Upload audio"}
          </button>
        ))}
      </div>
      <div className="video-panel video-capture">
        <div className="video-meta">
          <span role="status">
            {recording
              ? "Recording in progress"
              : requesting
                ? "Waiting for microphone access"
                : file
                  ? "Audio take ready"
                  : "Ready when you are"}
          </span>
          <span>Target: {videoTime(target)}</span>
        </div>
        {mode === "record" ? (
          <div className="video-record-center">
            <div
              className={`video-wave ${recording ? "is-recording" : ""}`}
              aria-hidden="true"
            >
              {Array.from({ length: 19 }, (_, i) => (
                <i key={i} style={{ height: `${12 + (i % 5) * 8}px` }} />
              ))}
            </div>
            <output className="video-timer" aria-label="Recording time">
              {videoTime(seconds)}
            </output>
            <button
              className="video-mic"
              type="button"
              aria-label={recording ? "Stop recording" : "Start recording"}
              onClick={() =>
                recording ? recorder.current?.stop() : void start()
              }
              disabled={disabled || confirming || requesting}
            >
              {recording ? (
                <span aria-hidden="true">■</span>
              ) : (
                <svg
                  aria-hidden="true"
                  width="30"
                  height="30"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                >
                  <rect x="9" y="2" width="6" height="13" rx="3" />
                  <path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8" />
                </svg>
              )}
            </button>
            <strong>{recording ? "Stop recording" : "Start recording"}</strong>
          </div>
        ) : (
          <label className="video-upload">
            Choose your recording
            <input
              aria-label="Choose your recording"
              type="file"
              accept="audio/wav,audio/x-wav,audio/mpeg,audio/mp4,audio/webm,.mp3,.wav,.m4a,.webm"
              disabled={disabled || confirming}
              onChange={(event) => {
                const next = event.target.files?.[0];
                setError("");
                if (!next) return;
                if (next.size > VIDEO_LIMITS.maxUploadBytes || !next.size) {
                  setError("Choose an audio file up to 10 MB.");
                  return;
                }
                if (
                  !/^(audio\/(wav|x-wav|mpeg|mp4|webm))$/u.test(
                    next.type.split(";")[0],
                  ) &&
                  !/\.(mp3|wav|m4a|webm)$/iu.test(next.name)
                ) {
                  setError("Choose MP3, WAV, M4A or WebM audio.");
                  return;
                }
                const extension = next.name.split(".").pop()?.toLowerCase();
                const mime =
                  next.type === "audio/x-wav"
                    ? "audio/wav"
                    : next.type ||
                      {
                        mp3: "audio/mpeg",
                        wav: "audio/wav",
                        m4a: "audio/mp4",
                        webm: "audio/webm",
                      }[extension ?? ""];
                setFile(new Blob([next], { type: mime }));
                setTakeDuration(null);
                setSeconds(0);
              }}
            />
            <small>MP3, WAV, M4A or WebM · up to 10 MB · 30–60 seconds</small>
          </label>
        )}
        <p className="video-helper">
          Your recording stays on your device until you choose Use this
          recording. Match the script’s {target}-second length (within 2
          seconds).
        </p>
        {file && (
          <div className="video-audio-take">
            <audio
              aria-label="Listen to your take"
              controls
              src={url || undefined}
              onLoadedMetadata={(event) => {
                const duration = event.currentTarget.duration;
                if (Number.isFinite(duration) && duration > 0)
                  setTakeDuration(duration);
              }}
            />
            <button
              type="button"
              className="button button-quiet"
              disabled={disabled || confirming}
              onClick={() => {
                setFile(null);
                setSeconds(0);
                setTakeDuration(null);
                setError("");
              }}
            >
              Discard take
            </button>
          </div>
        )}
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button
        className="button button-primary video-wide"
        type="button"
        disabled={!file || disabled || confirming || recording || requesting}
        aria-busy={confirming}
        onClick={() => void confirm()}
      >
        {confirming
          ? "Uploading your recording…"
          : disabled
            ? "Preparing your recording…"
            : "Use this recording"}
        <span aria-hidden="true"> →</span>
      </button>
      {confirming && (
        <p role="status">
          Uploading your voice. Please wait; captions will be prepared next.
        </p>
      )}
      <p className="video-helper">
        Microphone blocked? Choose Upload audio above. Listen to your take
        before continuing.
      </p>
    </section>
  );
}
