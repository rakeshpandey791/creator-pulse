import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  Inject,
  Param,
  Post,
  ServiceUnavailableException,
} from "@nestjs/common";
import { IdentityService } from "../identity/identity.service.js";
import { InstagramPublishing } from "./publish.service.js";

@Controller()
export class InstagramPublishController {
  constructor(
    @Inject(IdentityService) private readonly identity: IdentityService,
    @Inject(InstagramPublishing)
    private readonly publishing: InstagramPublishing | null,
  ) {}

  private async run<T>(
    authorization: string | undefined,
    action: (service: InstagramPublishing, owner: string) => Promise<T>,
  ) {
    const [scheme, session] = (authorization ?? "").split(" ");
    const user = await this.identity.authenticate(
      scheme?.toLowerCase() === "bearer" ? (session ?? "") : "",
    );
    if (!this.publishing)
      throw new ServiceUnavailableException(
        "Instagram publishing is not available here.",
      );
    return action(this.publishing, user.id);
  }

  @Post("video/projects/:projectId/exports/:exportId/instagram-publishes")
  @HttpCode(202)
  @Header("Cache-Control", "private, no-store")
  submit(
    @Param("projectId") projectId: string,
    @Param("exportId") exportId: string,
    @Headers("idempotency-key") key: string | undefined,
    @Headers("authorization") auth: string | undefined,
    @Body() body: unknown,
  ) {
    return this.run(auth, (service, owner) =>
      service.submit(owner, projectId, exportId, key, body),
    );
  }

  @Get("video/projects/:projectId/exports/:exportId/instagram-publishes")
  @Header("Cache-Control", "private, no-store")
  list(
    @Param("projectId") projectId: string,
    @Param("exportId") exportId: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.run(auth, (service, owner) =>
      service.list(owner, projectId, exportId),
    );
  }

  @Get("instagram-publishes/:jobId")
  @Header("Cache-Control", "private, no-store")
  get(@Param("jobId") jobId: string, @Headers("authorization") auth?: string) {
    return this.run(auth, (service, owner) => service.get(owner, jobId));
  }

  @Post("instagram-publishes/:jobId/check")
  @HttpCode(202)
  @Header("Cache-Control", "private, no-store")
  check(
    @Param("jobId") jobId: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.run(auth, (service, owner) => service.check(owner, jobId));
  }
}
