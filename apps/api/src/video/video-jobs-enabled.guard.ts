import {
  Inject,
  Injectable,
  ServiceUnavailableException,
  ForbiddenException,
  type CanActivate,
  type ExecutionContext,
} from "@nestjs/common";
import type { VideoJobs } from "@creator-pulse/video";
import { VIDEO_JOBS } from "./video-jobs.token.js";

/** Reject disabled processing before multipart buffers are allocated. */
@Injectable()
export class VideoJobsEnabledGuard implements CanActivate {
  constructor(@Inject(VIDEO_JOBS) private readonly jobs: VideoJobs | null) {}
  canActivate(context: ExecutionContext) {
    if (!this.jobs)
      throw new ServiceUnavailableException(
        "Video processing is not enabled yet. Your script is safe.",
      );
    if (
      !this.jobs.canCreate(
        context.switchToHttp().getRequest<{ videoCreatorId?: string }>()
          .videoCreatorId ?? "",
      )
    )
      throw new ForbiddenException(
        "Video creation is currently limited to invited pilot creators.",
      );
    return true;
  }
}
