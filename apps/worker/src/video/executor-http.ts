import { createHash } from "node:crypto";
import {
  analyzeNormalizedWav,
  NarrationInputError,
  type VideoJobExecutor,
} from "@creator-pulse/video";
import {
  validateVideoTimeline,
  type CaptionDraft,
} from "@creator-pulse/contracts";

export const executorRequestLimit = 15 * 1024 * 1024;
export const executorAudioLimit = 10 * 1024 * 1024;
export const executorExportLimit = 64 * 1024 * 1024;
const sha256 = (bytes: Buffer) =>
  createHash("sha256").update(bytes).digest("hex");

export class ExecutorBodyTooLarge extends Error {}

export async function readExecutorBody(
  stream: AsyncIterable<Uint8Array>,
  limit: number,
) {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of stream) {
    size += chunk.byteLength;
    if (size > limit) throw new ExecutorBodyTooLarge();
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, size);
}

async function* responseChunks(body: NonNullable<Response["body"]>) {
  const reader = body.getReader();
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) return;
      yield chunk.value;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

export function requireExecutorSecret(secret: string | undefined) {
  if (!secret || !/^[a-f0-9]{64}$/u.test(secret))
    throw new Error("VIDEO_EXECUTOR_SECRET must be a 32-byte hex token");
  return secret;
}

export function createRemoteVideoExecutor(
  environment: NodeJS.ProcessEnv,
): VideoJobExecutor | undefined {
  const endpoint = environment.VIDEO_EXECUTOR_URL;
  const token = environment.VIDEO_EXECUTOR_SECRET;
  const modalKey = environment.VIDEO_EXECUTOR_MODAL_KEY;
  const modalSecret = environment.VIDEO_EXECUTOR_MODAL_SECRET;
  if (!endpoint && !token && !modalKey && !modalSecret) return;
  if (!endpoint || Boolean(modalKey) !== Boolean(modalSecret))
    throw new Error("Incomplete remote video executor configuration");
  const url = new URL(endpoint);
  const localTest =
    environment.NODE_ENV === "test" &&
    url.protocol === "http:" &&
    url.hostname === "127.0.0.1";
  if (
    (url.protocol !== "https:" && !localTest) ||
    url.pathname !== "/" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw new Error("VIDEO_EXECUTOR_URL must be an HTTPS origin");

  const headers = {
    authorization: `Bearer ${requireExecutorSecret(token)}`,
    "content-type": "application/json",
    ...(modalKey && modalSecret
      ? { "Modal-Key": modalKey, "Modal-Secret": modalSecret }
      : {}),
  };

  async function execute(
    kind: "narration" | "export",
    data: object,
    audio: Buffer,
    signal: AbortSignal,
    limit: number,
  ) {
    if (!audio.length || audio.length > executorAudioLimit)
      throw new Error("Invalid remote audio size");
    const target = new URL(`/v1/${kind}`, url);
    const body = JSON.stringify({ ...data, audio: audio.toString("base64") });
    if (Buffer.byteLength(body) > executorRequestLimit)
      throw new Error("Remote video request is too large");
    let response = await fetch(target, {
      method: "POST",
      body,
      headers,
      signal,
      redirect: "manual",
    });
    // Modal returns a same-endpoint result URL if a request outlasts its
    // HTTP gateway timer. Fetch it without resubmitting the recording.
    for (let count = 0; response.status === 303 && count < 2; count += 1) {
      const location = response.headers.get("location");
      await response.body?.cancel();
      if (!location) throw new Error("Remote video result URL is missing");
      const result = new URL(location, target);
      if (
        result.origin !== target.origin ||
        result.pathname !== target.pathname
      )
        throw new Error("Unexpected remote video result URL");
      response = await fetch(result, { headers, signal, redirect: "manual" });
    }
    if (response.status === 422 && kind === "narration" && response.body) {
      const message = await readExecutorBody(
        responseChunks(response.body),
        1024,
      );
      throw new NarrationInputError(message.toString("utf8"));
    }
    const contentType = kind === "export" ? "video/mp4" : "application/json";
    if (
      !response.ok ||
      response.headers.get("content-type") !== contentType ||
      !response.body ||
      Number(response.headers.get("content-length")) > limit
    ) {
      await response.body?.cancel();
      throw new Error("Remote video executor could not process the job");
    }
    return readExecutorBody(responseChunks(response.body), limit);
  }

  return {
    async narrate(bytes, request, controls) {
      const { mimeType, language, expectedDurationSeconds } = request;
      controls.phase("normalizing");
      const body = await execute(
        "narration",
        { mimeType, language, expectedDurationSeconds },
        bytes,
        controls.signal,
        4 * 1024 * 1024,
      );
      const result = JSON.parse(body.toString("utf8")) as {
        wav: string;
        draft: CaptionDraft;
      };
      const wav = Buffer.from(result.wav, "base64");
      const analysis = analyzeNormalizedWav(wav);
      const { draft } = result;
      if (
        draft.schemaVersion !== 1 ||
        !draft.reviewRequired ||
        !["manual", "automatic"].includes(draft.mode) ||
        typeof draft.transcript !== "string" ||
        !Array.isArray(draft.warnings)
      )
        throw new Error("Invalid remote caption draft");
      draft.captions = validateVideoTimeline(
        [],
        draft.captions,
        analysis.durationSeconds,
      ).captions;
      return {
        wav,
        analysis,
        draft,
        sha256: sha256(wav),
        processorVersion: "narration-v1",
      };
    },
    async render(manifest, bytes, controls) {
      const { narration } = manifest;
      const renderManifest = {
        ...manifest,
        narration: { ...narration, storageKey: "", storageLocation: undefined },
      };
      const mp4 = await execute(
        "export",
        { manifest: renderManifest },
        bytes,
        controls.signal,
        executorExportLimit,
      );
      if (mp4.length < 12 || mp4.toString("ascii", 4, 8) !== "ftyp")
        throw new Error("Invalid remote MP4");
      const durationSeconds = narration.durationSeconds;
      const frameCount = Math.ceil(durationSeconds * manifest.fps);
      controls.progress(frameCount, frameCount);
      return {
        bytes: mp4,
        sha256: sha256(mp4),
        durationSeconds,
        frameCount,
        width: 720,
        height: 1280,
        fps: 30,
        templateVersion: manifest.project.templateVersion,
      };
    },
  };
}
