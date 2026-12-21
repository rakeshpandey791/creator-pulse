import { createHash, timingSafeEqual } from "node:crypto";
import { createServer, type ServerResponse } from "node:http";
import { pathToFileURL } from "node:url";
import type { VideoJob } from "@creator-pulse/contracts";
import { NarrationInputError, type VideoManifest } from "@creator-pulse/video";
import { createLocalVideoExecutor } from "./executor.js";
import {
  ExecutorBodyTooLarge,
  executorAudioLimit,
  executorRequestLimit,
  readExecutorBody,
  requireExecutorSecret,
} from "./executor-http.js";

function send(
  response: ServerResponse,
  status: number,
  type: string,
  content: string | Buffer,
) {
  response.writeHead(status, {
    "content-type": type,
    "content-length": Buffer.byteLength(content),
    "cache-control": "no-store",
  });
  response.end(content);
}

export function createVideoExecutorServer(environment: NodeJS.ProcessEnv) {
  const secret = requireExecutorSecret(environment.VIDEO_EXECUTOR_SECRET);
  const digest = (value: string) => createHash("sha256").update(value).digest();
  const expected = digest(`Bearer ${secret}`);
  const executor = createLocalVideoExecutor(environment);
  let busy = false;
  return createServer({ requestTimeout: 30_000 }, async (request, response) => {
    const reply = (status: number, text: string) =>
      send(response, status, "text/plain", text);
    if (!timingSafeEqual(expected, digest(request.headers.authorization ?? "")))
      return reply(401, "Unauthorized");
    if (request.method === "GET" && request.url === "/health")
      return reply(200, "ok");
    const narration = request.url === "/v1/narration";
    if (
      request.method !== "POST" ||
      (!narration && request.url !== "/v1/export") ||
      request.headers["content-type"] !== "application/json"
    )
      return reply(404, "Unknown video request");
    if (Number(request.headers["content-length"]) > executorRequestLimit)
      return reply(413, "Video request is too large");
    if (busy) return reply(503, "Video executor is busy");
    busy = true;

    const abort = new AbortController();
    response.once("close", () => {
      if (!response.writableFinished) abort.abort();
    });
    const signal = AbortSignal.any([
      abort.signal,
      AbortSignal.timeout(220_000),
    ]);
    try {
      const body = await readExecutorBody(request, executorRequestLimit);
      const payload = JSON.parse(
        body.toString("utf8"),
      ) as VideoJob["request"] & {
        audio: string;
        manifest?: VideoManifest;
      };
      if (typeof payload.audio !== "string")
        return reply(400, "Recording is required");
      const audio = Buffer.from(payload.audio, "base64");
      if (!audio.length || audio.length > executorAudioLimit)
        return reply(400, "Invalid recording size");
      if (narration) {
        const { mimeType, language, expectedDurationSeconds } = payload;
        const { draft, wav } = await executor.narrate(
          audio,
          { mimeType, language, expectedDurationSeconds },
          { signal, phase: () => undefined },
        );
        return send(
          response,
          200,
          "application/json",
          JSON.stringify({ draft, wav: wav.toString("base64") }),
        );
      }
      if (!payload.manifest) return reply(400, "Manifest is required");
      const { bytes } = await executor.render(payload.manifest, audio, {
        signal,
        progress: () => undefined,
      });
      return send(response, 200, "video/mp4", bytes);
    } catch (error) {
      if (response.destroyed) return;
      if (error instanceof ExecutorBodyTooLarge)
        return reply(413, "Video request is too large");
      if (error instanceof NarrationInputError)
        return reply(422, error.message);
      return reply(500, "Video processing failed");
    } finally {
      busy = false;
    }
  });
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  createVideoExecutorServer(process.env).listen(
    Number(process.env.VIDEO_EXECUTOR_PORT ?? 8080),
    "0.0.0.0",
  );
}
