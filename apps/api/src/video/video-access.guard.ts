import {
  Inject,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from "@nestjs/common";
import { IdentityService } from "../identity/identity.service.js";
import { VideoService } from "./video.service.js";

/** Guards execute before multipart parsing: unauthenticated/nonowners cannot buffer uploads. */
@Injectable()
export class VideoAccessGuard implements CanActivate {
  constructor(
    @Inject(IdentityService) private readonly identity: IdentityService,
    @Inject(VideoService) private readonly videos: VideoService,
  ) {}
  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<{
      headers: { authorization?: string };
      params: { projectId?: string };
      videoCreatorId?: string;
    }>();
    const [scheme, token] = (request.headers.authorization ?? "").split(" ");
    const user = await this.identity.authenticate(
      scheme?.toLowerCase() === "bearer" ? (token ?? "") : "",
    );
    if (request.params.projectId)
      await this.videos.project(user.id, request.params.projectId);
    request.videoCreatorId = user.id;
    return true;
  }
}
