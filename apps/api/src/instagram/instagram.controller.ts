import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Headers,
  Inject,
  Post,
  BadRequestException,
} from "@nestjs/common";
import { IdentityService } from "../identity/identity.service.js";
import { InstagramService } from "./instagram.service.js";

@Controller("integrations/instagram")
export class InstagramController {
  constructor(
    @Inject(IdentityService) private identity: IdentityService,
    @Inject(InstagramService) private instagram: InstagramService,
  ) {}
  private async actor(authorization?: string) {
    const [scheme, token] = (authorization ?? "").split(" ");
    const session = scheme?.toLowerCase() === "bearer" ? (token ?? "") : "";
    const user = await this.identity.authenticate(session);
    return { owner: user.id, session };
  }
  private object(value: unknown, keys: string[]) {
    if (
      !value ||
      typeof value !== "object" ||
      Array.isArray(value) ||
      Object.keys(value).some((k) => !keys.includes(k))
    )
      throw new BadRequestException("Invalid Instagram request.");
    return value as Record<string, unknown>;
  }
  @Get()
  @Header("Cache-Control", "private, no-store")
  async status(@Headers("authorization") auth?: string) {
    return this.instagram.status((await this.actor(auth)).owner);
  }
  @Post("connect")
  @Header("Cache-Control", "private, no-store")
  async connect(
    @Headers("authorization") auth: string | undefined,
    @Body() body: unknown,
  ) {
    const user = await this.actor(auth);
    const data = this.object(body, ["returnPath"]);
    return this.instagram.connect(user.owner, user.session, data.returnPath);
  }
  @Post("complete")
  @Header("Cache-Control", "private, no-store")
  async complete(
    @Headers("authorization") auth: string | undefined,
    @Body() body: unknown,
  ) {
    const user = await this.actor(auth);
    return this.instagram.complete(
      user.owner,
      user.session,
      this.object(body, ["state", "code", "error", "accountId"]),
      () => this.identity.authenticate(user.session),
    );
  }
  @Post("deauthorize")
  deauthorize(@Body() body: { signed_request?: unknown }) {
    return this.instagram.deauthorize(body?.signed_request);
  }
  @Post("refresh")
  @Header("Cache-Control", "private, no-store")
  async refresh(@Headers("authorization") auth?: string) {
    return this.instagram.refresh((await this.actor(auth)).owner);
  }
  @Delete()
  @Header("Cache-Control", "private, no-store")
  async disconnect(@Headers("authorization") auth?: string) {
    return this.instagram.disconnect((await this.actor(auth)).owner);
  }
}
