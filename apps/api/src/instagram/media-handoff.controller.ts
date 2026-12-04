import type { ServerResponse } from "node:http";
import {
  Controller,
  Get,
  Head,
  Headers,
  Inject,
  NotFoundException,
  Param,
  Res,
  ServiceUnavailableException,
} from "@nestjs/common";
import { InstagramMediaHandoff } from "./media-handoff.js";

function byteRange(value: string, length: number) {
  const range = /^bytes=(\d*)-(\d*)$/i.exec(value);
  if (!range || (!range[1] && !range[2])) return null;
  const start = range[1]
    ? Number(range[1])
    : Math.max(0, length - Number(range[2]));
  const end =
    range[1] && range[2] ? Math.min(Number(range[2]), length - 1) : length - 1;
  if (!Number.isSafeInteger(start) || start > end || end >= length) return null;
  return { start, end };
}

@Controller("instagram-media")
export class InstagramMediaController {
  private active = 0;
  constructor(
    @Inject(InstagramMediaHandoff)
    private readonly handoff: InstagramMediaHandoff | null,
  ) {}

  @Head(":token")
  head(@Param("token") token: string, @Res() response: ServerResponse) {
    return this.serve(token, response, true);
  }

  @Get(":token")
  get(
    @Param("token") token: string,
    @Res() response: ServerResponse,
    @Headers("range") range?: string,
    @Headers("if-range") ifRange?: string,
  ) {
    return this.serve(token, response, false, ifRange ? undefined : range);
  }

  private async serve(
    token: string,
    response: ServerResponse,
    head: boolean,
    range?: string,
  ) {
    response.setHeader("Cache-Control", "private, no-store");
    response.setHeader("Referrer-Policy", "no-referrer");
    response.setHeader("X-Content-Type-Options", "nosniff");
    if (!this.handoff) throw new NotFoundException();
    if (this.active >= 4) {
      response.setHeader("Retry-After", "1");
      throw new ServiceUnavailableException();
    }
    this.active++;
    let released = false;
    const release = () => {
      if (!released) this.active--;
      released = true;
    };
    try {
      const bytes = await this.handoff.fetch(token);
      if (response.destroyed) {
        release();
        return;
      }
      response.once("close", release);
      response.setHeader("Accept-Ranges", "bytes");
      response.setHeader("Content-Type", "video/mp4");
      if (range) {
        const bounds = byteRange(range, bytes.length);
        if (!bounds) {
          response
            .writeHead(416, { "Content-Range": `bytes */${bytes.length}` })
            .end();
          return;
        }
        const { start, end } = bounds;
        response
          .writeHead(206, {
            "Content-Range": `bytes ${start}-${end}/${bytes.length}`,
            "Content-Length": end - start + 1,
          })
          .end(bytes.subarray(start, end + 1));
        return;
      }
      response
        .writeHead(200, { "Content-Length": bytes.length })
        .end(head ? undefined : bytes);
    } catch (error) {
      release();
      throw error;
    }
  }
}
