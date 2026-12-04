import {
  BadRequestException,
  Controller,
  Get,
  Headers,
  HttpException,
  Inject,
  Param,
  Post,
  Query,
  ServiceUnavailableException,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { VIDEO_LIMITS } from "@creator-pulse/contracts";
import { VideoJobError, type VideoJobs } from "@creator-pulse/video";
import { IdentityService } from "../identity/identity.service.js";
import { VideoAccessGuard } from "./video-access.guard.js";
import { VideoJobsEnabledGuard } from "./video-jobs-enabled.guard.js";
import { VIDEO_JOBS } from "./video-jobs.token.js";
export { VIDEO_JOBS } from "./video-jobs.token.js";
@Controller("video")
@UseGuards(VideoAccessGuard, VideoJobsEnabledGuard)
export class VideoJobsController {
  constructor(
    @Inject(VIDEO_JOBS) private readonly jobs: VideoJobs | null,
    @Inject(IdentityService) private readonly identity: IdentityService,
  ) {}
  private async run<T>(
    auth: string | undefined,
    execute: (jobs: VideoJobs, owner: string) => Promise<T>,
  ) {
    const [scheme, token] = (auth ?? "").split(" ");
    const user = await this.identity.authenticate(
      scheme?.toLowerCase() === "bearer" ? (token ?? "") : "",
    );
    if (!this.jobs)
      throw new ServiceUnavailableException(
        "Video processing is not enabled yet. Your script is safe.",
      );
    try {
      return await execute(this.jobs, user.id);
    } catch (error) {
      if (error instanceof VideoJobError)
        throw new HttpException(
          { code: error.code, message: error.message },
          {
            not_found: 404,
            conflict: 409,
            allowance: 429,
            capacity: 503,
            disabled: 503,
            invalid: 400,
          }[error.code],
        );
      if (
        error &&
        typeof error === "object" &&
        "code" in error &&
        error.code === "ENOSPC"
      )
        throw new ServiceUnavailableException(
          "Video storage is full. Try again later.",
        );
      throw error;
    }
  }
  @Get("allowance")
  async allowance(@Headers("authorization") auth?: string) {
    return this.run(auth, (jobs, owner) => jobs.allowance(owner));
  }
  @Post("projects/:projectId/exports/:exportId/start")
  async start(
    @Param("projectId") project: string,
    @Param("exportId") id: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.run(auth, (jobs, owner) =>
      jobs.startExport(owner, project, id),
    );
  }
  @Post("projects/:projectId/narration-jobs")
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
  async narration(
    @Param("projectId") project: string,
    @Query("revision") revision: string | undefined,
    @UploadedFile() file: { buffer: Buffer; mimetype: string } | undefined,
    @Headers("idempotency-key") key?: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.run(auth, (jobs, owner) => {
      const version = Number(revision);
      if (!file || !Number.isSafeInteger(version) || version < 1)
        throw new BadRequestException(
          "Choose a recording and the current video revision",
        );
      return jobs.stageNarration(
        owner,
        project,
        version,
        key ?? "",
        file.buffer,
        file.mimetype,
      );
    });
  }
  @Get("projects/:projectId/jobs/:jobId")
  async status(
    @Param("projectId") project: string,
    @Param("jobId") id: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.run(auth, (jobs, owner) => jobs.get(owner, project, id));
  }
  @Post("projects/:projectId/jobs/:jobId/cancel")
  async cancel(
    @Param("projectId") project: string,
    @Param("jobId") id: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.run(auth, (jobs, owner) => jobs.cancel(owner, project, id));
  }
}
