import {
  VIDEO_LIMITS,
  validateVideoTimeline,
  storyboardTimeline,
  type VideoProject,
  type VideoJobResponse,
  type VideoCaption,
  type VideoMediaResponse,
  type CaptionDraft,
} from "@creator-pulse/contracts";
export const videoWorking = (job?: VideoJobResponse | null) =>
  Boolean(
    job &&
    ["staging", "queued", "normalizing", "transcribing", "rendering"].includes(
      job.status,
    ),
  );
export const videoPhase = (job: VideoJobResponse) =>
  ({
    staging: "Saving your recording",
    queued: "Waiting for a video worker",
    normalizing: "Preparing your recording",
    transcribing: "Preparing captions to review",
    rendering: "Making your video",
    review_required: "Your recording is ready to review",
    succeeded: "Your video is ready",
    failed: "We couldn’t finish this video",
    cancelled: "Video preparation cancelled",
  })[job.status];
export function videoTime(seconds: number) {
  const value = Math.max(0, Math.floor(seconds || 0));
  return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
}
export function manualCaptionDraft(
  content: string,
  duration: number,
): VideoCaption[] {
  const chunks: string[] = [];
  let chunk = "";
  for (const { segment } of new Intl.Segmenter(undefined, {
    granularity: "grapheme",
  }).segment(content.trim())) {
    if (chunk.length + segment.length > 80) {
      chunks.push(chunk.trim());
      chunk = "";
    }
    chunk += segment;
    if (/[.!?।]/u.test(segment) && chunk.length > 15) {
      chunks.push(chunk.trim());
      chunk = "";
    }
  }
  if (chunk.trim()) chunks.push(chunk.trim());
  if (!chunks.length || chunks.length > VIDEO_LIMITS.maxCaptions)
    throw new Error("Shorten your script before creating captions.");
  return chunks.map((text, index) => ({
    id: `caption-${index + 1}`,
    text,
    start: (index * duration) / chunks.length,
    end: ((index + 1) * duration) / chunks.length,
  }));
}
export function applyRecording(project: VideoProject, job: VideoJobResponse) {
  if (
    job.kind !== "narration" ||
    job.status !== "review_required" ||
    !job.output
  )
    throw new Error("Wait for your recording to finish preparing.");
  return applyNarration(project, job.output, job.draft);
}
export function applyNarration(
  project: VideoProject,
  media: VideoMediaResponse,
  draft?: CaptionDraft,
) {
  const duration = media.durationSeconds;
  let scenes = project.scenes.map((scene, index) => ({
    ...scene,
    start: (index * duration) / project.scenes.length,
    end: ((index + 1) * duration) / project.scenes.length,
  }));
  const captions =
    draft?.mode === "automatic" && draft.captions.length
      ? draft.captions
      : manualCaptionDraft(project.script.content, duration);
  if (project.storyboard) {
    scenes = storyboardTimeline(
      project.storyboard,
      project.script.content,
      duration,
      draft?.mode === "automatic" ? captions : [],
    ).scenes;
    // Preserve intentionally edited scene content; only their timeline is being attached.
    const original = storyboardTimeline(
      project.storyboard,
      project.script.content,
      project.script.durationSeconds,
    ).scenes;
    const contentKey = (list: VideoProject["scenes"]) =>
      JSON.stringify(list.map((s) => [s.id, s.template, s.title, s.labels]));
    if (
      project.narrationMediaId ||
      contentKey(project.scenes) !== contentKey(original)
    )
      scenes = project.scenes.map((scene, i) => ({
        ...scene,
        start: (i * duration) / project.scenes.length,
        end: ((i + 1) * duration) / project.scenes.length,
      }));
  }
  return { ...project, scenes, captions, narrationMediaId: media._id };
}
export function validateVideoEdit(project: VideoProject, duration: number) {
  validateVideoTimeline(project.scenes, project.captions, duration);
  if (!project.captions.length || !project.scenes.length)
    throw new Error("Add captions and diagrams before exporting.");
  return {
    schemaVersion: 1 as const,
    ...(project.templateVersion !== "saffron-v1"
      ? {
          templateVersion: project.templateVersion,
        }
      : {}),
    expectedRevision: project.revision,
    scenes: project.scenes,
    captions: project.captions,
    narrationMediaId: project.narrationMediaId,
  };
}
export function splitCaption(
  captions: VideoCaption[],
  index: number,
): VideoCaption[] {
  const source = captions[index];
  const words = source.text.trim().split(/\s+/u);
  if (
    words.length < 2 ||
    source.end - source.start < 0.4 ||
    captions.length >= VIDEO_LIMITS.maxCaptions
  )
    throw new Error("Choose a longer caption to split.");
  const boundary = Math.ceil(words.length / 2),
    middle = (source.start + source.end) / 2;
  return [
    ...captions.slice(0, index),
    { ...source, text: words.slice(0, boundary).join(" "), end: middle },
    {
      ...source,
      id: `caption-${crypto.randomUUID()}`,
      text: words.slice(boundary).join(" "),
      start: middle,
    },
    ...captions.slice(index + 1),
  ];
}
export function videoError(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Your video could not be loaded. Please try again.";
}
export function downloadBlob(blob: Blob, filename = "creatorpulse-video.mp4") {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
