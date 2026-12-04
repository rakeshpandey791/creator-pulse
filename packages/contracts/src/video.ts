import type { SynthesisProvenance } from "./synthesis.js";
import type { Storyboard } from "./storyboard.js";
/** Versioned transport boundary. All times are seconds; timestamps are UTC ISO strings. */
export const VIDEO_SCHEMA_VERSION = 1 as const;
export const VIDEO_LIMITS = {
  minDuration: 30,
  maxDuration: 60,
  maxUploadBytes: 10 * 1024 * 1024,
  maxScenes: 12,
  maxCaptions: 120,
  retentionDays: 7,
} as const;
export const VIDEO_TEMPLATES = [
  "opening",
  "steps",
  "comparison",
  "timeline",
  "closing",
] as const;
export type VideoTemplate = (typeof VIDEO_TEMPLATES)[number];
export type VideoScene = {
  id: string;
  template: VideoTemplate;
  start: number;
  end: number;
  title: string;
  labels: string[];
};
export type VideoCaption = {
  id: string;
  start: number;
  end: number;
  text: string;
};
export type ApproveVideoScriptRequest = {
  schemaVersion: 1;
  generationId: string;
  assetId: string;
  content: string;
  approved: true;
};
export type VideoScriptRevision = {
  _id: string;
  schemaVersion: 1;
  creatorId: string;
  ideaId: string;
  generationId: string;
  assetId: string;
  sourceHash: string;
  content: string;
  language: string;
  durationSeconds: number;
  approvedAt: string;
};
export type CreateVideoProjectRequest = {
  schemaVersion: 1;
  scriptRevisionId: string;
  idempotencyKey?: string;
};
export const EDITORIAL_VIDEO_STYLE = "saffron-v4";
export const VIDEO_TEMPLATE_VERSIONS = [
  "saffron-v1",
  "saffron-v2",
  "saffron-v3",
  EDITORIAL_VIDEO_STYLE,
] as const;
export type VideoTemplateVersion = (typeof VIDEO_TEMPLATE_VERSIONS)[number];
export type StoryboardVideoStyle = Exclude<VideoTemplateVersion, "saffron-v1">;

export function isEditorialVideoStyle(version: VideoTemplateVersion) {
  return version === "saffron-v3" || version === EDITORIAL_VIDEO_STYLE;
}

export type UpdateVideoProjectRequest = {
  refreshVisuals?: true;
  templateVersion?: StoryboardVideoStyle;
  schemaVersion: 1;
  expectedRevision: number;
  scenes: VideoScene[];
  captions: VideoCaption[];
  narrationMediaId: string | null;
};
export type VideoProject = {
  storyboard?: Storyboard;
  _id: string;
  schemaVersion: 1;
  creatorId: string;
  scriptRevisionId: string;
  script: VideoScriptRevision;
  revision: number;
  templateVersion: VideoTemplateVersion;
  scenes: VideoScene[];
  captions: VideoCaption[];
  narrationMediaId: string | null;
  createdAt: string;
  updatedAt: string;
};
/** Private location information; absent on legacy local media. */
export type VideoStorageLocation =
  { backend: "local" } | { backend: "r2"; bucket: string; objectKey: string };

export type VideoMedia = {
  synthesis?: SynthesisProvenance;
  _id: string;
  schemaVersion: 1;
  creatorId: string;
  projectId: string;
  kind: "narration" | "export";
  storageKey: string;
  storageLocation?: VideoStorageLocation;
  mimeType: "audio/wav" | "video/mp4";
  bytes: number;
  sha256: string;
  durationSeconds: number;
  createdAt: string;
  expiresAt: string;
};
export type VideoMediaResponse = Omit<
  VideoMedia,
  "storageKey" | "storageLocation"
>;
export type VideoMediaAccess =
  { kind: "local" } | { kind: "r2"; url: string; expiresAt: string };
export type PrepareVideoExportRequest = {
  schemaVersion: 1;
  expectedRevision: number;
  idempotencyKey: string;
};
export type VideoExport = {
  _id: string;
  schemaVersion: 1;
  creatorId: string;
  projectId: string;
  projectRevision: number;
  idempotencyKey: string;
  manifestHash: string;
  manifest: {
    project: VideoProject;
    narration: VideoMedia;
    width: 720;
    height: 1280;
    fps: 30;
  };
  status:
    "prepared" | "queued" | "rendering" | "succeeded" | "failed" | "cancelled";
  outputMediaId: string | null;
  createdAt: string;
  updatedAt: string;
};
export type VideoExportResponse = Omit<VideoExport, "manifest"> & {
  manifest: Omit<VideoExport["manifest"], "narration"> & {
    narration: VideoMediaResponse;
  };
};
export type VideoExportSummary = Omit<VideoExport, "manifest"> & {
  nonCommercialNarration?: true;
  captionSource?: string;
};

export function videoObject(
  value: unknown,
  keys: readonly string[],
): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Expected an object");
  const object = value as Record<string, unknown>;
  if (Object.keys(object).some((key) => !keys.includes(key)))
    throw new Error("Unknown video field");
  return object;
}
export function videoText(value: unknown, max: number, name: string): string {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length > max ||
    /[<>]/u.test(value) ||
    Array.from(value).some((character) => {
      const code = character.charCodeAt(0);
      return code < 32 && ![9, 10, 13].includes(code);
    })
  )
    throw new Error(`Invalid ${name}`);
  return value.trim();
}
export function videoId(value: unknown): string {
  if (
    typeof value !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu.test(
      value,
    )
  )
    throw new Error("Invalid video reference");
  return value;
}
/** Script assets generated by the existing pipeline are keyed as operationId:script. */
export function videoScriptAssetId(
  value: unknown,
  generationId: string,
): string {
  if (value === `${generationId}:script`) return value;
  try {
    return videoId(value);
  } catch {
    throw new Error("Invalid saved script reference");
  }
}
export function videoRevision(value: unknown): number {
  if (!Number.isSafeInteger(value) || Number(value) < 1)
    throw new Error("Invalid revision");
  return Number(value);
}
export function videoVersion(value: unknown): void {
  if (value !== VIDEO_SCHEMA_VERSION)
    throw new Error("Unsupported video schema version");
}
/** Plain data only: no URLs, SVG, HTML, executable expressions or quantitative chart inputs. */
export function validateVideoTimeline(
  scenes: unknown,
  captions: unknown,
  duration: number,
): { scenes: VideoScene[]; captions: VideoCaption[] } {
  function timeline(values: unknown, kind: "scene" | "caption", max: number) {
    if (!Array.isArray(values) || values.length > max)
      throw new Error(`Too many ${kind}s`);
    let previousEnd = 0;
    const ids = new Set<string>();
    return values.map((value) => {
      const item = videoObject(
        value,
        kind === "scene"
          ? ["id", "template", "start", "end", "title", "labels"]
          : ["id", "start", "end", "text"],
      );
      const id = videoText(item.id, 64, "timeline id");
      if (!/^[a-zA-Z0-9_-]+$/u.test(id) || ids.has(id))
        throw new Error("Invalid or duplicate timeline id");
      ids.add(id);
      if (
        typeof item.start !== "number" ||
        typeof item.end !== "number" ||
        !Number.isFinite(item.start) ||
        !Number.isFinite(item.end) ||
        item.start < previousEnd ||
        item.end <= item.start ||
        item.end > duration
      )
        throw new Error(
          "Timeline must be ordered, non-overlapping and within narration duration",
        );
      previousEnd = item.end;
      if (kind === "caption")
        return {
          id,
          start: item.start,
          end: item.end,
          text: videoText(item.text, 160, "caption"),
        };
      if (
        !VIDEO_TEMPLATES.includes(item.template as VideoTemplate) ||
        !Array.isArray(item.labels) ||
        item.labels.length > 6
      )
        throw new Error("Invalid scene template or labels");
      return {
        id,
        start: item.start,
        end: item.end,
        template: item.template as VideoTemplate,
        title: videoText(item.title, 120, "scene title"),
        labels: item.labels.map((label) => videoText(label, 80, "scene label")),
      };
    });
  }
  return {
    scenes: timeline(scenes, "scene", VIDEO_LIMITS.maxScenes) as VideoScene[],
    captions: timeline(
      captions,
      "caption",
      VIDEO_LIMITS.maxCaptions,
    ) as VideoCaption[],
  };
}
