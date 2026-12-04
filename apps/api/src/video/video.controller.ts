import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Headers,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Optional,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { VIDEO_LIMITS } from "@creator-pulse/contracts";
import { IdentityService } from "../identity/identity.service.js";
import { VideoService } from "./video.service.js";
import { VideoAccessGuard } from "./video-access.guard.js";
import { VIDEO_JOBS } from "./video-jobs.token.js";
import { publicVideoJob, type VideoJobs } from "@creator-pulse/video";
import type { VideoWorkspace } from "@creator-pulse/contracts";

@Controller("video")
@UseGuards(VideoAccessGuard)
export class VideoController {
  constructor(
    @Inject(VideoService) private readonly videos: VideoService,
    @Inject(IdentityService) private readonly identity: IdentityService,
    @Optional() @Inject(VIDEO_JOBS) private readonly jobs?: VideoJobs | null,
  ) {}
  private async owner(authorization?: string) {
    const [scheme, token] = (authorization ?? "").split(" ");
    return (
      await this.identity.authenticate(
        scheme?.toLowerCase() === "bearer" ? (token ?? "") : "",
      )
    ).id;
  }
  @Post("script-revisions")
  async approve(
    @Body() body: unknown,
    @Headers("authorization") auth?: string,
  ) {
    return this.videos.approveScript(await this.owner(auth), body);
  }
  @Post("projects")
  async create(@Body() body: unknown, @Headers("authorization") auth?: string) {
    return this.videos.createProject(await this.owner(auth), body);
  }
  @Get("projects/:projectId")
  async project(
    @Param("projectId") id: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.videos.project(await this.owner(auth), id);
  }
  private async enrich(owner: string, items: VideoWorkspace[]) {
    const jobs = this.jobs ? (await this.jobs.ledger.snapshot()).jobs : [];
    return items.map((item) => ({
      ...item,
      processingEnabled: Boolean(this.jobs?.canCreate(owner)),
      jobs: jobs
        .filter(
          (job) =>
            job.creatorId === owner && job.projectId === item.project._id,
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map(publicVideoJob),
    }));
  }
  @Get("projects")
  async list(
    @Query("cursor") cursor?: string,
    @Headers("authorization") auth?: string,
  ) {
    const owner = await this.owner(auth);
    const result = await this.videos.list(owner, cursor);
    return { ...result, items: await this.enrich(owner, result.items) };
  }
  @Get("projects/:projectId/workspace")
  async workspace(
    @Param("projectId") id: string,
    @Headers("authorization") auth?: string,
  ) {
    const owner = await this.owner(auth);
    return (
      await this.enrich(owner, [await this.videos.workspace(owner, id)])
    )[0];
  }
  @Get("projects/:projectId/preview")
  @Header("Cache-Control", "private, no-store")
  async preview(
    @Param("projectId") id: string,
    @Query("revision") revision: string,
    @Query("time") time: string,
    @Query("layer") layer: string | undefined,
    @Headers("authorization") auth?: string,
  ) {
    if (layer !== undefined && layer !== "foreground")
      throw new BadRequestException("Unsupported preview layer");
    return new StreamableFile(
      await this.videos.preview(
        await this.owner(auth),
        id,
        Number(revision),
        Number(time),
        layer === "foreground",
      ),
      { type: "image/png" },
    );
  }
  @Patch("projects/:projectId")
  async update(
    @Param("projectId") id: string,
    @Body() body: unknown,
    @Headers("authorization") auth?: string,
  ) {
    return this.videos.updateProject(await this.owner(auth), id, body);
  }
  @Post("projects/:projectId/narration")
  @UseInterceptors(
    FileInterceptor("file", {
      limits: {
        fileSize: VIDEO_LIMITS.maxUploadBytes,
        files: 1,
        fields: 0,
        parts: 1,
      },
    }),
  )
  async upload(
    @Param("projectId") id: string,
    @UploadedFile() file: { buffer: Buffer; mimetype: string } | undefined,
    @Headers("authorization") auth?: string,
  ) {
    const owner = await this.owner(auth);
    if (!file)
      throw new BadRequestException("Choose a WAV recording to upload");
    return this.videos.uploadNarration(owner, id, file.buffer, file.mimetype);
  }
  private file(result: { bytes: Buffer; mimeType: string; filename: string }) {
    return new StreamableFile(result.bytes, {
      type: result.mimeType,
      disposition: `attachment; filename="${result.filename}"`,
      length: result.bytes.length,
    });
  }
  @Get("projects/:projectId/media/:mediaId/access")
  @Header("Cache-Control", "private, no-store")
  @Header("Referrer-Policy", "no-referrer")
  async mediaAccess(
    @Param("projectId") id: string,
    @Param("mediaId") mediaId: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.videos.mediaAccess(await this.owner(auth), id, mediaId);
  }
  @Get("projects/:projectId/media/:mediaId/download")
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  async download(
    @Param("projectId") id: string,
    @Param("mediaId") mediaId: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.file(
      await this.videos.download(await this.owner(auth), id, mediaId),
    );
  }
  @Post("projects/:projectId/exports")
  async prepare(
    @Param("projectId") id: string,
    @Body() body: unknown,
    @Headers("authorization") auth?: string,
  ) {
    return this.videos.prepareExport(await this.owner(auth), id, body);
  }
  @Get("projects/:projectId/exports/:exportId")
  async status(
    @Param("projectId") id: string,
    @Param("exportId") exportId: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.videos.export(await this.owner(auth), id, exportId);
  }
  @Get("projects/:projectId/exports/:exportId/download")
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  async exportDownload(
    @Param("projectId") id: string,
    @Param("exportId") exportId: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.file(
      await this.videos.downloadExport(await this.owner(auth), id, exportId),
    );
  }
  @Get("projects/:projectId/exports/:exportId/access")
  @Header("Cache-Control", "private, no-store")
  @Header("Referrer-Policy", "no-referrer")
  async exportAccess(
    @Param("projectId") id: string,
    @Param("exportId") exportId: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.videos.exportAccess(await this.owner(auth), id, exportId);
  }
}
