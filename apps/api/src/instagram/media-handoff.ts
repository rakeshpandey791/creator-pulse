import { createHash, randomBytes } from "node:crypto";
import {
  ConflictException,
  HttpException,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { videoId, VIDEO_LIMITS } from "@creator-pulse/contracts";
import { inspectInstagramExport } from "@creator-pulse/video";
import type { Collection } from "mongodb";
import type { VideoService } from "../video/video.service.js";

export const INSTAGRAM_MEDIA_PATH = "/v1/instagram-media";
const fetchWindowMs = 8 * 60_000;
const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");

export type HandoffBinding = {
  owner: string;
  jobId: string;
  attemptId?: string;
  projectId: string;
  exportId: string;
  connectionId: string;
  sourceSha256: string;
};

export type InstagramMediaGrant = HandoffBinding & {
  _id: string;
  mediaId: string;
  expiresAt: Date;
};

export class InstagramMediaHandoff {
  constructor(
    private readonly grants: Pick<
      Collection<InstagramMediaGrant>,
      "findOne" | "insertOne" | "deleteMany"
    >,
    private readonly videos: Pick<VideoService, "readExportOutput">,
    private readonly ownerActive: (owner: string) => Promise<boolean>,
    private readonly destination: (owner: string) => Promise<string | null>,
    private readonly origin: string,
    private readonly inspect: (
      bytes: Buffer,
    ) => Promise<{ passes: boolean }> = inspectInstagramExport,
    private readonly now = Date.now,
    private readonly permitsJob: (
      binding: HandoffBinding,
    ) => Promise<boolean> = async () => true,
  ) {}

  private async connected(binding: HandoffBinding) {
    return (
      (await this.ownerActive(binding.owner)) &&
      (await this.destination(binding.owner)) === binding.connectionId &&
      (await this.permitsJob(binding))
    );
  }

  // Server-side only. The publish worker supplies the confirmed job and output identity.
  async issue(binding: HandoffBinding) {
    if (binding.attemptId !== undefined) videoId(binding.attemptId);
    for (const id of [
      binding.owner,
      binding.jobId,
      binding.projectId,
      binding.exportId,
      binding.connectionId,
    ])
      videoId(id);
    if (!(await this.connected(binding)))
      throw new ConflictException(
        "Connect the confirmed Instagram account and try again.",
      );
    const output = await this.videos.readExportOutput(
      binding.owner,
      binding.projectId,
      binding.exportId,
    );
    const { media, bytes } = output;
    if (media.sha256 !== binding.sourceSha256)
      throw new ConflictException(
        "Review and confirm the current video export.",
      );
    if (
      output.export.manifest.narration.synthesis?.license ===
      "noncommercial_test"
    )
      throw new ConflictException(
        "This AI voice export is limited to non-commercial testing. Choose a video with eligible audio.",
      );
    const inspected = await this.inspect(bytes).catch(() => null);
    if (
      media.mimeType !== "video/mp4" ||
      media.durationSeconds < VIDEO_LIMITS.minDuration ||
      media.durationSeconds > VIDEO_LIMITS.maxDuration ||
      !inspected?.passes
    )
      throw new ConflictException(
        "This export is incompatible with Instagram. Review a fresh export or download this MP4.",
      );
    if (!(await this.connected(binding)))
      throw new ConflictException(
        "The Instagram connection changed. Confirm the destination again.",
      );
    const now = this.now();
    const expiry = Math.min(Date.parse(media.expiresAt), now + fetchWindowMs);
    if (!Number.isFinite(expiry) || expiry <= now)
      throw new ConflictException(
        "The export has expired. Create a new export.",
      );
    const token = randomBytes(32).toString("base64url");
    const grant = {
      ...binding,
      _id: digest(token),
      mediaId: media._id,
      expiresAt: new Date(expiry),
    };
    await this.grants.insertOne(grant);
    return {
      url: `${this.origin}${INSTAGRAM_MEDIA_PATH}/${token}.mp4`,
      expiresAt: grant.expiresAt.toISOString(),
    };
  }

  async fetch(tokenFile: string) {
    if (!/^[A-Za-z0-9_-]{43}\.mp4$/.test(tokenFile))
      throw new NotFoundException();
    const _id = digest(tokenFile.slice(0, -4));
    const grant = await this.grants.findOne({
      _id,
      expiresAt: { $gt: new Date(this.now()) },
    });
    if (!grant || !(await this.connected(grant))) throw new NotFoundException();
    const output = await this.videos
      .readExportOutput(grant.owner, grant.projectId, grant.exportId)
      .catch((error: unknown) => {
        if (
          error instanceof HttpException &&
          [400, 404, 409, 410].includes(error.getStatus())
        )
          throw new NotFoundException();
        throw new ServiceUnavailableException();
      });
    if (
      output.media._id !== grant.mediaId ||
      output.media.sha256 !== grant.sourceSha256 ||
      output.media.mimeType !== "video/mp4" ||
      !(await this.connected(grant)) ||
      !(await this.grants.findOne({
        _id,
        expiresAt: { $gt: new Date(this.now()) },
      })) ||
      !(Date.parse(output.media.expiresAt) > this.now())
    )
      throw new NotFoundException();
    return output.bytes;
  }

  async revokeJob(owner: string, jobId: string, attemptId?: string) {
    await this.grants.deleteMany({
      owner,
      jobId,
      ...(attemptId ? { attemptId } : {}),
    });
  }
}

export function instagramMediaOrigin(value: string | undefined) {
  if (!value) return null;
  const origin = new URL(value);
  if (
    origin.protocol !== "https:" ||
    origin.username ||
    origin.password ||
    origin.pathname !== "/" ||
    origin.search ||
    origin.hash
  )
    throw Error(
      "INSTAGRAM_MEDIA_ORIGIN must be an HTTPS origin without a path or credentials.",
    );
  return origin.origin;
}
