import { instagramReelPermalink } from "@creator-pulse/contracts";

export type PublishAccess = {
  token: string;
  accountId: string;
  businessId: string;
  connectionId: string;
  username: string;
};
export type ContainerStatus =
  "IN_PROGRESS" | "FINISHED" | "PUBLISHED" | "ERROR" | "EXPIRED";
export type MetaPublishErrorKind =
  "authorization" | "rate_limit" | "rejected" | "unavailable";

export class MetaPublishError extends Error {
  constructor(readonly kind: MetaPublishErrorKind) {
    super(`Instagram publishing request ${kind}`);
  }
}

export interface InstagramPublishProvider {
  createUpload?(
    access: PublishAccess,
    input: { caption: string; shareToFeed: boolean },
  ): Promise<string>;
  upload?(
    access: PublishAccess,
    containerId: string,
    bytes: Buffer,
  ): Promise<void>;
  quota(access: PublishAccess): Promise<{ used: number; limit: number }>;
  create(
    access: PublishAccess,
    input: { videoUrl: string; caption: string; shareToFeed: boolean },
  ): Promise<string>;
  status(access: PublishAccess, containerId: string): Promise<ContainerStatus>;
  publish(access: PublishAccess, containerId: string): Promise<string>;
  permalink(access: PublishAccess, mediaId: string): Promise<string | null>;
}

function graphId(id: unknown): string {
  if (typeof id !== "string" || !/^\d{1,32}$/.test(id))
    throw new MetaPublishError("unavailable");
  return id;
}

export class MetaInstagramPublisher implements InstagramPublishProvider {
  constructor(private readonly request = fetch) {}

  private async graph(
    access: PublishAccess,
    path: string,
    input: Record<string, string>,
    method: "GET" | "POST" = "GET",
  ) {
    const url = new URL(`https://graph.facebook.com/v27.0/${path}`);
    const values = new URLSearchParams(input);
    if (method === "GET") url.search = values.toString();
    try {
      const response = await this.request(url, {
        method,
        headers: { Authorization: `Bearer ${access.token}` },
        body: method === "POST" ? values : undefined,
        signal: AbortSignal.timeout(15_000),
        redirect: "error",
      });
      const body = await response.json().catch(() => null);
      if (response.ok && body && !body.error) return body;
      const code: unknown = body?.error?.code;
      if (response.status < 500 && code === 190)
        throw new MetaPublishError("authorization");
      if (
        response.status === 429 ||
        (response.status < 500 &&
          [4, 17, 32, 613, 80002].some((value) => value === code))
      )
        throw new MetaPublishError("rate_limit");
      if (
        response.status >= 400 &&
        response.status < 500 &&
        typeof code === "number"
      )
        throw new MetaPublishError("rejected");
      throw new MetaPublishError("unavailable");
    } catch (error) {
      if (error instanceof MetaPublishError) throw error;
      throw new MetaPublishError("unavailable");
    }
  }
  async quota(access: PublishAccess) {
    const result = await this.graph(
      access,
      `${graphId(access.accountId)}/content_publishing_limit`,
      { fields: "quota_usage,config" },
    );
    const used = result.data?.[0]?.quota_usage;
    const limit = result.data?.[0]?.config?.quota_total;
    if (
      !Number.isSafeInteger(used) ||
      used < 0 ||
      !Number.isSafeInteger(limit) ||
      limit < 1
    )
      throw new MetaPublishError("unavailable");
    return { used, limit };
  }
  async create(
    access: PublishAccess,
    input: { videoUrl: string; caption: string; shareToFeed: boolean },
  ) {
    const result = await this.graph(
      access,
      `${graphId(access.accountId)}/media`,
      {
        media_type: "REELS",
        video_url: input.videoUrl,
        caption: input.caption,
        share_to_feed: String(input.shareToFeed),
      },
      "POST",
    );
    return graphId(result.id);
  }
  async createUpload(
    access: PublishAccess,
    input: { caption: string; shareToFeed: boolean },
  ) {
    const result = await this.graph(
      access,
      `${graphId(access.accountId)}/media`,
      {
        media_type: "REELS",
        upload_type: "resumable",
        caption: input.caption,
        share_to_feed: String(input.shareToFeed),
      },
      "POST",
    );
    return graphId(result.id);
  }
  async upload(access: PublishAccess, containerId: string, bytes: Buffer) {
    try {
      const response = await this.request(
        `https://rupload.facebook.com/ig-api-upload/v27.0/${graphId(containerId)}`,
        {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(60_000),
          headers: {
            Authorization: `OAuth ${access.token}`,
            offset: "0",
            file_size: String(bytes.length),
            "Content-Type": "application/octet-stream",
            "Content-Length": String(bytes.length),
          },
          body: new Uint8Array(bytes),
        },
      );
      const result = await response.json().catch(() => null);
      if (!response.ok || result?.success !== true)
        throw new MetaPublishError("unavailable");
    } catch {
      throw new MetaPublishError("unavailable");
    }
  }
  async status(access: PublishAccess, containerId: string) {
    const { status_code: status } = await this.graph(
      access,
      graphId(containerId),
      { fields: "status_code" },
    );
    if (
      status === "IN_PROGRESS" ||
      status === "FINISHED" ||
      status === "PUBLISHED" ||
      status === "ERROR" ||
      status === "EXPIRED"
    )
      return status;
    throw new MetaPublishError("unavailable");
  }
  async publish(access: PublishAccess, containerId: string) {
    const result = await this.graph(
      access,
      `${graphId(access.accountId)}/media_publish`,
      { creation_id: graphId(containerId) },
      "POST",
    );
    return graphId(result.id);
  }
  async permalink(access: PublishAccess, mediaId: string) {
    const result = await this.graph(access, graphId(mediaId), {
      fields: "id,permalink",
    });
    return result.id === mediaId
      ? instagramReelPermalink(result.permalink)
      : null;
  }
}
