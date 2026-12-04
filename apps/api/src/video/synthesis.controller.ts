import {
  Body,
  Controller,
  Get,
  Headers,
  Inject,
  Param,
  Post,
  ServiceUnavailableException,
  UseGuards,
} from "@nestjs/common";
import { VideoAccessGuard } from "./video-access.guard.js";
import { IdentityService } from "../identity/identity.service.js";
import { SynthesisService } from "./synthesis.service.js";
import { VIDEO_JOBS } from "./video-jobs.token.js";
import type { VideoJobs } from "@creator-pulse/video";
@Controller("video/projects/:projectId/ai-voice")
@UseGuards(VideoAccessGuard)
export class SynthesisController {
  constructor(
    @Inject(SynthesisService) private readonly service: SynthesisService,
    @Inject(IdentityService) private readonly identity: IdentityService,
    @Inject(VIDEO_JOBS) private readonly jobs: VideoJobs | null,
  ) {}
  private async owner(auth?: string) {
    const [scheme, token] = (auth ?? "").split(" ");
    return (
      await this.identity.authenticate(
        scheme?.toLowerCase() === "bearer" ? (token ?? "") : "",
      )
    ).id;
  }
  @Get()
  async options(
    @Param("projectId") id: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.service.options(await this.owner(auth), id);
  }
  @Post()
  async generate(
    @Param("projectId") id: string,
    @Body() body: unknown,
    @Headers("authorization") auth?: string,
  ) {
    const owner = await this.owner(auth);
    if (!this.jobs?.canCreate(owner))
      throw new ServiceUnavailableException(
        "Video processing is unavailable. Your saved voice and script are safe.",
      );
    return this.service.generate(owner, id, body);
  }
}
