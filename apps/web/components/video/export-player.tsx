"use client";
import { useEffect, useRef, useState } from "react";
import { getAccessToken } from "../../lib/api";
import { videoApi } from "../../lib/video-api";
import { videoError } from "../../lib/video-workspace";

export function ExportPlayer({
  projectId,
  exportId,
}: {
  projectId: string;
  exportId: string;
}) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const reload = useRef<(() => void) | null>(null);
  const recovered = useRef<(() => void) | null>(null);
  const restore = useRef<{ time: number; playing: boolean } | null>(null);

  useEffect(() => {
    let cancelled = false;
    let blobUrl = "";
    let attempts = 0;
    let loading = false;
    let lastUrl = "";
    setUrl("");
    setError("");
    async function load(fallback = false) {
      if (loading) return;
      loading = true;
      try {
        const token = getAccessToken()!;
        const access = fallback
          ? { kind: "local" as const }
          : await videoApi.exportAccess(token, projectId, exportId);
        let next: string;
        if (access.kind === "r2") next = access.url;
        else {
          const blob = await videoApi.download(token, projectId, exportId);
          next = URL.createObjectURL(blob);
        }
        if (cancelled) {
          if (next.startsWith("blob:")) URL.revokeObjectURL(next);
          return;
        }
        if (blobUrl) URL.revokeObjectURL(blobUrl);
        blobUrl = next.startsWith("blob:") ? next : "";
        setError("");
        if (next === lastUrl && video.current) video.current.load();
        else {
          lastUrl = next;
          setUrl(next);
        }
      } catch (cause) {
        if (!cancelled) setError(videoError(cause));
      } finally {
        loading = false;
      }
    }
    reload.current = () => {
      if (loading || attempts >= 2) {
        if (!loading)
          setError(
            "This video could not be played. Please try downloading it.",
          );
        return;
      }
      restore.current = {
        time: video.current?.currentTime ?? 0,
        playing: !(video.current?.paused ?? true),
      };
      attempts++;
      void load(attempts > 1);
    };
    recovered.current = () => {
      attempts = 0;
    };
    void load();
    return () => {
      cancelled = true;
      reload.current = null;
      recovered.current = null;
      restore.current = null;
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [projectId, exportId]);

  return (
    <div className="video-panel">
      {url ? (
        <video
          ref={video}
          controls
          playsInline
          src={url}
          aria-label="Your exported video"
          width="720"
          height="1280"
          onError={() => reload.current?.()}
          onPlaying={() => recovered.current?.()}
          onLoadedMetadata={(event) => {
            const saved = restore.current;
            restore.current = null;
            if (saved) {
              event.currentTarget.currentTime = Math.min(
                saved.time,
                event.currentTarget.duration || saved.time,
              );
              if (saved.playing)
                void event.currentTarget.play().catch(() => {});
            }
          }}
        />
      ) : (
        <p role="status">{error || "Loading your exported video…"}</p>
      )}
      {url && error && <p role="alert">{error}</p>}
    </div>
  );
}
