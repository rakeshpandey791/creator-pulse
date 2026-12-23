"use client";
import {
  editorialFrameSvg,
  timedEditorialScene,
} from "@creator-pulse/video/editorial-motion";
import { useEffect, useRef, useState } from "react";
import {
  motionFrameSvg,
  sceneAsset,
  visualScene,
} from "@creator-pulse/video/motion";
import {
  isEditorialVideoStyle,
  type VideoProject,
} from "@creator-pulse/contracts";
import { getAccessToken } from "../../lib/api";
import { videoApi } from "../../lib/video-api";
import { videoError, videoTime } from "../../lib/video-workspace";

export function VideoPreview({
  project,
  duration,
  seek,
  saved,
  seekToken,
  selectionEnd,
  replay = false,
  onTimeChange,
  onNavigate,
}: {
  project: VideoProject;
  duration: number;
  seek: number;
  saved: boolean;
  seekToken?: number;
  selectionEnd?: number;
  replay?: boolean;
  onTimeChange?(time: number): void;
  onNavigate?(direction: -1 | 1): void;
}) {
  const [time, setTime] = useState(0),
    [image, setImage] = useState(""),
    [audio, setAudio] = useState(""),
    [error, setError] = useState(""),
    [reducedMotion, setReducedMotion] = useState(false),
    [playing, setPlaying] = useState(false);
  const modern = project.templateVersion !== "saffron-v1";
  useEffect(() => {
    const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!media) return;
    const update = () => setReducedMotion(media.matches);
    update();
    media.addEventListener?.("change", update);
    return () => media.removeEventListener?.("change", update);
  }, []);
  const stopAt = useRef<number | undefined>(undefined);
  const animation = useRef<number>(0);
  useEffect(() => {
    let disposed = false,
      last = 0;
    const tick = (now: number) => {
      if (disposed) return;
      if (
        modern &&
        player.current &&
        !player.current.paused &&
        !document.hidden &&
        now - last >= 1000 / 30
      ) {
        setTime(player.current.currentTime);
        last = now;
      }
      animation.current = requestAnimationFrame(tick);
    };
    if (modern && playing && !reducedMotion)
      animation.current = requestAnimationFrame(tick);
    return () => {
      disposed = true;
      cancelAnimationFrame(animation.current);
    };
  }, [modern, reducedMotion, playing]);
  const player = useRef<HTMLAudioElement>(null);
  const timelineScene =
    project.scenes.find((item) => item.start <= time && item.end > time) ??
    (time >= duration ? project.scenes.at(-1) : undefined);
  const scene =
      timelineScene && timedEditorialScene(project, timelineScene, time),
    caption =
      project.captions.find((item) => item.start <= time && item.end > time) ??
      (time >= duration ? project.captions.at(-1) : undefined);
  const frameKey = `${project.revision}:${scene?.id}:${caption?.id}:${saved}`;
  useEffect(() => {
    stopAt.current = replay ? selectionEnd : undefined;
    if (player.current) player.current.currentTime = seek;
    setTime(seek);
    if (replay && player.current && audio)
      void player.current
        .play()
        .catch(() => setError("Press Play to listen to this selection."));
  }, [seek, seekToken, audio]);
  useEffect(() => {
    onTimeChange?.(time);
  }, [time, onTimeChange]);
  useEffect(() => {
    if (!project.narrationMediaId) return;
    setAudio("");
    let cancelled = false,
      url = "";
    videoApi
      .audio(getAccessToken()!, project._id, project.narrationMediaId)
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setAudio(url);
      })
      .catch((cause) => {
        if (!cancelled) setError(videoError(cause));
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [project._id, project.narrationMediaId]);
  useEffect(() => {
    if (!saved || !project.narrationMediaId) {
      setImage("");
      return;
    }
    setImage("");
    const abort = new AbortController();
    let url = "";
    setError("");
    const timer = setTimeout(
      () => {
        void videoApi
          .preview(
            getAccessToken()!,
            project._id,
            project.revision,
            Math.min(time, duration - 0.001),
            abort.signal,
            modern,
          )
          .then((blob) => {
            if (abort.signal.aborted) return;
            url = URL.createObjectURL(blob);
            setImage(url);
          })
          .catch((cause) => {
            if (!abort.signal.aborted) setError(videoError(cause));
          });
      },
      modern ? 0 : 200,
    );
    return () => {
      clearTimeout(timer);
      abort.abort();
      if (url) URL.revokeObjectURL(url);
    };
    // Request a new frame only when the saved revision, scene or caption changes.
    // Playback time updates remain local; this is not a per-frame network render.
    // eslint does not enforce hook dependency arrays in this repository.
  }, [frameKey, project._id]);
  return (
    <section className="video-preview-column" aria-label="Video preview">
      <div className="video-panel">
        <div className="video-device">
          {image ? (
            <>
              {modern && scene && (
                <img
                  aria-hidden="true"
                  alt=""
                  className="video-motion-layer"
                  src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(isEditorialVideoStyle(project.templateVersion) ? editorialFrameSvg(project, scene, Math.min(Math.max(scene.start, time), scene.end - 0.001), caption, reducedMotion) : motionFrameSvg(sceneAsset(project, scene), visualScene(project, scene).template, visualScene(project, scene).labels.length, Math.max(0, time - scene.start), reducedMotion))}`}
                  width="720"
                  height="1280"
                />
              )}
              <img
                className={modern ? "video-foreground-layer" : undefined}
                src={image}
                alt={`Diagram preview: ${scene?.title ?? "Your video"}`}
                width="720"
                height="1280"
              />
            </>
          ) : (
            <div className="video-frame-loading" role="status">
              {error ? "Preview unavailable" : "Preparing your preview…"}
            </div>
          )}
        </div>
        {!saved && (
          <p className="video-helper">
            Save your edits to refresh this preview.
          </p>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <label className="video-seek">
          Preview position{" "}
          <span>
            {videoTime(time)} / {videoTime(duration)}
          </span>
          <input
            aria-label="Preview position"
            type="range"
            min="0"
            max={Math.max(0, duration - 0.01)}
            step="0.1"
            value={Math.min(time, duration - 0.01)}
            onChange={(event) => {
              const value = Number(event.target.value);
              stopAt.current = undefined;
              setTime(value);
              if (player.current) player.current.currentTime = value;
            }}
          />
        </label>
        <div className="video-preview-transport">
          {onNavigate && (
            <button
              type="button"
              className="button button-quiet"
              aria-label="Previous segment"
              onClick={() => onNavigate(-1)}
            >
              ‹
            </button>
          )}
          <button
            type="button"
            className="button button-primary"
            disabled={!audio}
            onClick={() => {
              if (playing) player.current?.pause();
              else {
                if (
                  stopAt.current !== undefined &&
                  player.current &&
                  player.current.currentTime >= stopAt.current
                )
                  player.current.currentTime = seek;
                void player.current
                  ?.play()
                  .catch(() =>
                    setError("Your recording could not be played. Try again."),
                  );
              }
            }}
          >
            {playing ? "Pause" : "Play"}
          </button>
          {onNavigate && (
            <button
              type="button"
              className="button button-quiet"
              aria-label="Next segment"
              onClick={() => onNavigate(1)}
            >
              ›
            </button>
          )}
        </div>
        <audio
          ref={player}
          src={audio || undefined}
          aria-label="Play your narration"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          onTimeUpdate={(event) => {
            const value = event.currentTarget.currentTime;
            if (stopAt.current !== undefined && value >= stopAt.current) {
              event.currentTarget.pause();
              event.currentTarget.currentTime = stopAt.current;
              setTime(stopAt.current);
            } else setTime(value);
          }}
        />
        <p className="video-helper">
          Your recording · {videoTime(duration)}. The preview uses the same
          diagram and caption layout as your export.
        </p>
      </div>
    </section>
  );
}
