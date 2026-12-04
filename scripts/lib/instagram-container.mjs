import { setTimeout as delay } from "node:timers/promises";

const hosts = {
  unified: "graph.facebook.com",
  instagram: "graph.instagram.com",
};
const statuses = new Set([
  "IN_PROGRESS",
  "FINISHED",
  "EXPIRED",
  "ERROR",
  "PUBLISHED",
]);

async function graph(host, token, path, { fields, body } = {}) {
  const url = new URL(`https://${host}/v27.0/${path}`);
  if (fields) url.searchParams.set("fields", fields);
  let res;
  try {
    res = await fetch(url, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Bearer ${token}` },
      body: body ? new URLSearchParams(body) : undefined,
      signal: AbortSignal.timeout(25_000),
      redirect: "error",
    });
  } catch {
    throw new Error(
      body
        ? "Meta container creation outcome is unknown. Do not retry automatically."
        : "Meta read failed.",
    );
  }
  const payload = await res.json().catch(() => ({}));
  if (!res.ok || payload.error) {
    const code = Number.isSafeInteger(payload.error?.code)
      ? payload.error.code
      : "unknown";
    const subcode = Number.isSafeInteger(payload.error?.error_subcode)
      ? payload.error.error_subcode
      : "unknown";
    throw new Error(
      `Meta Graph HTTP ${res.status}, code ${code}, subcode ${subcode}`,
    );
  }
  return payload;
}

export async function checkMetaContainer({
  provider,
  token,
  username,
  videoUrl,
  containerId,
  onCreated = async () => {},
  wait = delay,
}) {
  const host = hosts[provider];
  if (
    !Object.hasOwn(hosts, provider) ||
    typeof token !== "string" ||
    !/^[A-Za-z0-9_-]{20,2048}$/.test(token) ||
    !/^[\w.]{1,30}$/.test(username)
  ) {
    throw new Error(
      "Valid provider, token and approved Instagram handle are required.",
    );
  }
  const media = containerId ? null : new URL(videoUrl);
  if (
    media &&
    (media.protocol !== "https:" ||
      media.username ||
      media.password ||
      media.search ||
      media.hash ||
      !/^[a-z0-9-]+\.trycloudflare\.com$/.test(media.hostname) ||
      !/^\/media\/[\w-]{43}\.mp4$/.test(media.pathname))
  ) {
    throw new Error("Use the verified, expiring public fixture URL.");
  }

  const result = await (provider === "unified"
    ? graph(host, token, "me/assigned_instagram_accounts", {
        fields: "id,username",
      })
    : graph(host, token, "me", { fields: "user_id,username" }));
  const identity = (Array.isArray(result.data) ? result.data : [result]).find(
    (user) => user.username?.toLowerCase() === username.toLowerCase(),
  );
  const account = String(
    provider === "unified" ? identity?.id : identity?.user_id,
  );
  if (!/^\d{8,32}$/.test(account))
    throw new Error(
      "The token did not identify the approved Instagram account.",
    );

  const begin = Date.now();
  const created = containerId
    ? { id: containerId }
    : await graph(host, token, `${account}/media`, {
        body: { media_type: "REELS", video_url: media.href },
      });
  const container = String(created.id);
  if (!/^\d{8,32}$/.test(container))
    throw new Error("Meta did not return a usable container identifier.");
  await onCreated({ provider, username, containerId: container });
  const started = Date.now();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    if (attempt) await wait(60_000);
    const result = await graph(host, token, container, {
      fields: "status_code",
    });
    const status = statuses.has(result.status_code)
      ? result.status_code
      : "UNRECOGNIZED";
    if (status !== "IN_PROGRESS")
      return {
        provider,
        username,
        containerId: container,
        version: "v27.0",
        status,
        containerResponseMs: started - begin,
        processingMs: Date.now() - started,
      };
  }
  return {
    provider,
    username,
    containerId: container,
    version: "v27.0",
    status: "IN_PROGRESS",
    containerResponseMs: started - begin,
    processingMs: Date.now() - started,
  };
}
