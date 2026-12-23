export const instagramPublishStates = [
  "queued",
  "creating",
  "processing",
  "publishing",
  "checking",
  "published",
  "failed",
  "expired",
  "reconnect_required",
] as const;
export type InstagramPublishStatus = (typeof instagramPublishStates)[number];

export const instagramPublishFailures = [
  "connection_changed",
  "export_unavailable",
  "quota_reached",
  "rate_limited",
  "integration_unavailable",
  "container_failed",
  "container_unknown",
  "container_expired",
  "processing_timeout",
  "checking_needed",
] as const;
export type InstagramPublishFailure = (typeof instagramPublishFailures)[number];

export type ConfirmInstagramPublish = {
  confirmed: true;
  connectionId: string;
  sourceSha256: string;
  caption: string;
  shareToFeed: boolean;
  nonCommercialTestConfirmed?: true;
};

export type InstagramPublishReceipt = {
  mediaId: string | null;
  permalink: string | null;
  confirmedAt: string;
};

export type InstagramPublishResponse = {
  id: string;
  projectId: string;
  exportId: string;
  connectionId: string;
  sourceSha256: string;
  username: string;
  caption: string;
  shareToFeed: boolean;
  status: InstagramPublishStatus;
  failure: InstagramPublishFailure | null;
  retryable: boolean;
  canCheck: boolean;
  receipt: InstagramPublishReceipt | null;
  createdAt: string;
  updatedAt: string;
};

export type InstagramPublishHistory = {
  enabled: boolean;
  allowsNonCommercialTest?: boolean;
  items: InstagramPublishResponse[];
};

export const instagramTestNarrationCredit = "Narration by elevenlabs.io";

export function hasInstagramTestNarrationCredit(caption: string) {
  const title = caption.split(/\r?\n/u, 1)[0] ?? "";
  return /(?:^|[^\w.-])(?:elevenlabs\.io|11\.ai)(?![\w.-])/iu.test(title);
}

const uuid = "[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}";
const returnPath = new RegExp(
  `^/app/(?:settings/profile|videos/${uuid}(?:\\?instagramExport=${uuid})?)$`,
);

export function isInstagramReturnPath(value: unknown): value is string {
  return typeof value === "string" && returnPath.exec(value)?.[0] === value;
}

export function instagramExportPath(projectId: string, exportId: string) {
  return `/app/videos/${encodeURIComponent(projectId)}?instagramExport=${encodeURIComponent(exportId)}`;
}

export function instagramReelPermalink(value: unknown) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      ["instagram.com", "www.instagram.com"].includes(url.hostname) &&
      !url.port &&
      !url.username &&
      !url.password &&
      /^\/(?:reel|p)\/[A-Za-z0-9_-]+\/?$/.test(url.pathname)
      ? `${url.origin}${url.pathname}`
      : null;
  } catch {
    return null;
  }
}
