import {
  videoText,
  type VideoScene,
  type VideoScriptRevision,
} from "@creator-pulse/contracts";

/** No model, retrieval, numeric chart values, inferred evidence or factual paraphrasing. */
export function planScenes(
  script: Pick<VideoScriptRevision, "content" | "durationSeconds">,
  measuredDuration = script.durationSeconds,
): VideoScene[] {
  const text = videoText(script.content, 12000, "approved script");
  if (
    !Number.isFinite(script.durationSeconds) ||
    script.durationSeconds < 30 ||
    script.durationSeconds > 60
  )
    throw new Error("Video duration must be 30–60 seconds");
  if (
    !Number.isFinite(measuredDuration) ||
    measuredDuration < 30 ||
    measuredDuration > 60 ||
    Math.abs(measuredDuration - script.durationSeconds) > 2
  )
    throw new Error(
      "Measured narration must match the approved script duration",
    );
  const units: string[] = [];
  // Segment at grapheme boundaries, preserving combining sequences in native scripts.
  const graphemes = [
    ...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text),
  ].map((item) => item.segment);
  let current = "";
  for (const grapheme of graphemes) {
    if (current.length + grapheme.length > 32) {
      units.push(current.trim());
      current = "";
    }
    current += grapheme;
    if (/[.!?।]/u.test(grapheme) && current.length >= 12) {
      units.push(current.trim());
      current = "";
    }
  }
  if (current.trim()) units.push(current.trim());
  if (units.length > 60)
    throw new Error(
      "This script is too long for readable video scenes. Shorten it before rendering.",
    );
  const count = Math.max(1, Math.ceil(units.length / 5));
  return Array.from({ length: count }, (_, index) => {
    const labels = units.slice(index * 5, (index + 1) * 5);
    return {
      id: `scene-${index + 1}`,
      template:
        index === 0 ? "opening" : index === count - 1 ? "closing" : "steps",
      start: (index * measuredDuration) / count,
      end: ((index + 1) * measuredDuration) / count,
      title: labels[0]!,
      labels: labels.slice(1),
    };
  });
}
