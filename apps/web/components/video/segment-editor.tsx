"use client";

import { useEffect, useMemo, useState } from "react";
import {
  VIDEO_TEMPLATES,
  isEditorialVideoStyle,
  type VideoProject,
} from "@creator-pulse/contracts";
import {
  editorialFrameSvg,
  timedEditorialScene,
} from "@creator-pulse/video/editorial-motion";
import {
  motionFrameSvg,
  sceneAsset,
  visualScene,
} from "@creator-pulse/video/motion";
import { splitCaption, videoTime } from "../../lib/video-workspace";

export type EditorTab = "captions" | "scenes";

export function SegmentEditor({
  project,
  tab,
  selectedId,
  time,
  duration,
  disabled,
  onSelect,
  onReplay,
  onChange,
  onError,
}: {
  project: VideoProject;
  tab: EditorTab;
  selectedId: string | undefined;
  time: number;
  duration: number;
  disabled: boolean;
  onSelect(id: string, start: number): void;
  onReplay(start: number, end: number): void;
  onChange(update: (project: VideoProject) => VideoProject): void;
  onError(message: string): void;
}) {
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const media = window.matchMedia?.("(max-width: 767px)");
    if (!media) return;
    const update = () => setMobile(media.matches);
    update();
    media.addEventListener?.("change", update);
    return () => media.removeEventListener?.("change", update);
  }, []);
  const segments = tab === "captions" ? project.captions : project.scenes;
  const selected =
    segments.find((item) => item.id === selectedId) ?? segments[0];
  const thumbnails = useMemo(
    () =>
      project.scenes.map((scene) => {
        const at = scene.start + (scene.end - scene.start) * 0.6;
        const svg = isEditorialVideoStyle(project.templateVersion)
          ? editorialFrameSvg(
              project,
              timedEditorialScene(project, scene, at),
              at,
              undefined,
              true,
            )
          : motionFrameSvg(
              sceneAsset(project, scene),
              visualScene(project, scene).template,
              scene.labels.length,
              at - scene.start,
              true,
            );
        return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
      }),
    [project.scenes, project.storyboard, project.templateVersion],
  );
  const caption =
    tab === "captions"
      ? project.captions.find((item) => item.id === selected?.id)
      : undefined;
  const scene =
    tab === "scenes"
      ? project.scenes.find((item) => item.id === selected?.id)
      : undefined;
  const index = segments.findIndex((item) => item.id === selected?.id);
  const timingError =
    caption &&
    (!Number.isFinite(caption.start) ||
      !Number.isFinite(caption.end) ||
      caption.start < 0 ||
      caption.end > duration ||
      caption.end <= caption.start ||
      (index > 0 && caption.start < project.captions[index - 1].end) ||
      (index + 1 < project.captions.length &&
        caption.end > project.captions[index + 1].start));
  const updateCaption = (patch: Partial<VideoProject["captions"][number]>) =>
    onChange((value) => ({
      ...value,
      captions: value.captions.map((item) =>
        item.id === caption?.id ? { ...item, ...patch } : item,
      ),
    }));
  const updateScene = (patch: Partial<VideoProject["scenes"][number]>) =>
    onChange((value) => ({
      ...value,
      scenes: value.scenes.map((item) =>
        item.id === scene?.id ? { ...item, ...patch } : item,
      ),
    }));

  function inspector() {
    if (caption)
      return (
        <fieldset
          className="video-edit-fields video-segment-inspector"
          disabled={disabled}
        >
          <legend className="sr-only">Edit caption {index + 1}</legend>
          <label htmlFor="selected-caption-text">Text</label>
          <textarea
            id="selected-caption-text"
            aria-label={`Words for caption ${index + 1}`}
            rows={3}
            maxLength={160}
            value={caption.text}
            onChange={(event) => updateCaption({ text: event.target.value })}
          />
          <div className="video-segment-actions">
            <button
              type="button"
              className="button button-quiet"
              onClick={() => onReplay(caption.start, caption.end)}
            >
              Replay selection
            </button>
            <button
              type="button"
              className="button button-quiet"
              onClick={() => {
                try {
                  const captions = splitCaption(project.captions, index);
                  onChange((value) => ({ ...value, captions }));
                } catch (cause) {
                  onError(
                    cause instanceof Error
                      ? cause.message
                      : "Choose a longer caption to split.",
                  );
                }
              }}
            >
              Split caption
            </button>
          </div>
          <details className="video-timing-disclosure" key={caption.id}>
            <summary>Adjust timing</summary>
            <div className="video-timings">
              <label>
                Start (seconds)
                <input
                  type="number"
                  min={0}
                  max={duration}
                  step="0.01"
                  value={caption.start}
                  aria-invalid={Boolean(timingError)}
                  aria-describedby={
                    timingError ? "caption-timing-error" : undefined
                  }
                  onChange={(event) =>
                    updateCaption({ start: Number(event.target.value) })
                  }
                />
              </label>
              <label>
                End (seconds)
                <input
                  type="number"
                  min={0}
                  max={duration}
                  step="0.01"
                  value={caption.end}
                  aria-invalid={Boolean(timingError)}
                  aria-describedby={
                    timingError ? "caption-timing-error" : undefined
                  }
                  onChange={(event) =>
                    updateCaption({ end: Number(event.target.value) })
                  }
                />
              </label>
            </div>
            {timingError && (
              <p id="caption-timing-error" className="error" role="alert">
                Choose a start before the end, within the recording and without
                overlapping another caption.
              </p>
            )}
          </details>
        </fieldset>
      );
    if (!scene) return null;
    const narration = project.captions
      .filter((item) => item.start < scene.end && item.end > scene.start)
      .map((item) => item.text)
      .join(" ");
    const beatIndex = /^story-(\d+)$/u.exec(scene.id);
    const beat = beatIndex
      ? project.storyboard?.beats[Number(beatIndex[1]) - 1]
      : undefined;
    const nextScene = project.scenes[index + 1];
    const nextBeatId = nextScene && /^story-(\d+)$/u.exec(nextScene.id);
    const nextBeat = nextBeatId
      ? project.storyboard?.beats[Number(nextBeatId[1]) - 1]
      : undefined;
    const excerpt = beat
      ? project.script.content.slice(
          beat.sourceStart,
          nextBeat?.sourceStart ??
            (nextScene ? beat.sourceEnd : project.script.content.length),
        )
      : narration;
    return (
      <fieldset
        className="video-edit-fields video-segment-inspector"
        disabled={disabled}
      >
        <legend className="sr-only">Edit scene {index + 1}</legend>
        <div className="video-narration-excerpt">
          <span>Narration</span>
          <p>{excerpt || "Listen to this section in the preview."}</p>
        </div>
        <div className="video-scene-fields">
          <label>
            Diagram
            <select
              value={scene.template}
              onChange={(event) =>
                updateScene({
                  template: event.target.value as typeof scene.template,
                })
              }
            >
              {VIDEO_TEMPLATES.map((template) => (
                <option key={template} value={template}>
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
            Heading
            <input
              aria-label={`Scene ${index + 1} heading`}
              maxLength={120}
              value={scene.title}
              onChange={(event) => updateScene({ title: event.target.value })}
            />
          </label>
        </div>
        <div className="video-scene-labels">
          {scene.labels.map((label, labelIndex) => (
            <div className="video-label-control" key={labelIndex}>
              <label>
                Label {labelIndex + 1}
                <input
                  maxLength={80}
                  value={label}
                  onChange={(event) =>
                    updateScene({
                      labels: scene.labels.map((value, i) =>
                        i === labelIndex ? event.target.value : value,
                      ),
                    })
                  }
                />
              </label>
              <button
                type="button"
                className="video-remove-label"
                aria-label={`Remove label ${labelIndex + 1}`}
                onClick={() =>
                  updateScene({
                    labels: scene.labels.filter((_, i) => i !== labelIndex),
                  })
                }
              >
                ×
              </button>
            </div>
          ))}
        </div>
        {scene.labels.length < 6 && (
          <button
            type="button"
            className="button button-quiet"
            onClick={() =>
              updateScene({ labels: [...scene.labels, "New label"] })
            }
          >
            Add label
          </button>
        )}
        <details className="video-timing-disclosure">
          <summary>Motion details</summary>
          <p className="video-helper">
            The preview follows your saved narration and scene plan.
          </p>
          {beat?.visual && (
            <ol className="video-motion-description">
              {beat.visual.nodes.map((node, i) => (
                <li key={i}>{node.quote}</li>
              ))}
            </ol>
          )}
        </details>
        <button
          type="button"
          className="button button-quiet"
          onClick={() => onReplay(scene.start, scene.end)}
        >
          Replay scene
        </button>
      </fieldset>
    );
  }

  return (
    <div
      className="video-segment-list"
      role="tabpanel"
      id={`video-${tab}-panel`}
      aria-labelledby={`video-${tab}-tab`}
    >
      {segments.length === 0 && (
        <p className="video-helper">
          Your {tab === "captions" ? "captions" : "scenes"} will appear here
          after narration is prepared.
        </p>
      )}
      <div className="video-segment-rows">
        {segments.map((segment, i) => (
          <div
            className={`video-segment-item ${selected?.id === segment.id ? "is-selected" : ""}`}
            key={segment.id}
          >
            <button
              className="video-segment-row"
              type="button"
              aria-pressed={selected?.id === segment.id}
              data-current={segment.start <= time && segment.end > time}
              onClick={() => onSelect(segment.id, segment.start)}
            >
              <span className="sr-only">
                {tab === "captions" ? "Caption" : "Scene"} {i + 1}{" "}
              </span>
              {tab === "scenes" && (
                <img
                  src={thumbnails[i]}
                  alt=""
                  className="video-scene-thumbnail"
                  width={54}
                  height={72}
                />
              )}
              <span className="video-segment-time">
                {videoTime(segment.start)}–{videoTime(segment.end)}
              </span>
              <span className="video-segment-copy">
                {"text" in segment ? segment.text : segment.title}
              </span>
              <span className="video-segment-current" aria-hidden="true">
                In preview
              </span>
            </button>
            {mobile && selected?.id === segment.id && (
              <div className="video-inline-inspector">{inspector()}</div>
            )}
          </div>
        ))}
      </div>
      {!mobile && selected && (
        <div className="video-inline-inspector">{inspector()}</div>
      )}
    </div>
  );
}
