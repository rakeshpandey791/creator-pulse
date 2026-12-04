import type { IncomingMessage, ServerResponse } from "node:http";
import { createServer } from "node:https";
import { readFile } from "node:fs/promises";

export function developmentCallbackHandler(
  request: IncomingMessage,
  response: ServerResponse,
) {
  const incoming = new URL(request.url ?? "/", "https://localhost");
  if (request.method !== "GET" || incoming.pathname !== "/instagram/callback") {
    response.writeHead(404).end();
    return;
  }
  const state = incoming.searchParams.get("state");
  const code = incoming.searchParams.get("code");
  const error = incoming.searchParams.get("error");
  if (
    !state ||
    !/^[A-Za-z0-9_-]{43}$/.test(state) ||
    (!code && !error) ||
    (code?.length ?? 0) > 4096 ||
    (error?.length ?? 0) > 128
  ) {
    response.writeHead(400, { "Cache-Control": "no-store" }).end();
    return;
  }
  // Preserve the web origin's browser session. The API consumes and verifies state.
  const target = new URL("http://localhost:3000/instagram/callback");
  target.searchParams.set("state", state);
  if (code) target.searchParams.set("code", code);
  if (error) target.searchParams.set("error", error);
  response
    .writeHead(303, {
      Location: target.href,
      "Referrer-Policy": "no-referrer",
      "Cache-Control": "no-store",
    })
    .end();
}

export async function startInstagramDevelopmentCallback(
  env: NodeJS.ProcessEnv,
) {
  if (env.NODE_ENV === "production" || env.INSTAGRAM_ENABLED !== "true")
    return null;
  const uri = new URL(env.INSTAGRAM_REDIRECT_URI ?? "https://example.invalid");
  if (!["localhost", "127.0.0.1"].includes(uri.hostname)) return null;
  if (
    uri.href !== `https://${uri.hostname}:3443/instagram/callback` ||
    !env.INSTAGRAM_DEV_TLS_CERT ||
    !env.INSTAGRAM_DEV_TLS_KEY
  ) {
    throw Error(
      "Local Instagram login needs a fixed HTTPS loopback callback on port 3443 and private TLS certificate paths.",
    );
  }
  const [cert, key] = await Promise.all([
    readFile(env.INSTAGRAM_DEV_TLS_CERT),
    readFile(env.INSTAGRAM_DEV_TLS_KEY),
  ]);
  const server = createServer({ cert, key }, developmentCallbackHandler);
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(3443, "127.0.0.1", resolve);
  });
  return server;
}
