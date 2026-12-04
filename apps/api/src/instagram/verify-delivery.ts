import { createHash } from "node:crypto";

/** Verify the exact public grant using ordinary TLS and DNS before Meta receives it. */
export async function verifyInstagramDelivery(
  url: string,
  expectedSha256: string,
  request = fetch,
) {
  const response = await request(url, {
    redirect: "error",
    signal: AbortSignal.timeout(60_000),
    headers: { "Accept-Encoding": "identity" },
  });
  if (
    response.status !== 200 ||
    response.headers.get("content-type")?.split(";")[0]?.trim() !==
      "video/mp4" ||
    !response.body
  ) {
    await response.body?.cancel().catch(() => {});
    throw Error("Instagram delivery is unavailable");
  }
  const header = response.headers.get("content-length");
  const expectedBytes = header === null ? null : Number(header);
  const limit = 64 * 1024 * 1024;
  if (
    expectedBytes !== null &&
    (!Number.isSafeInteger(expectedBytes) ||
      expectedBytes < 1 ||
      expectedBytes > limit)
  ) {
    await response.body.cancel();
    throw Error("Invalid public media length");
  }
  const reader = response.body.getReader();
  const hash = createHash("sha256");
  let bytes = 0;
  try {
    for (;;) {
      const result = await reader.read();
      if (result.done) break;
      bytes += result.value.byteLength;
      if (bytes > limit) throw Error("Public media exceeds limit");
      hash.update(result.value);
    }
    if (
      bytes === 0 ||
      (expectedBytes !== null && bytes !== expectedBytes) ||
      hash.digest("hex") !== expectedSha256
    )
      throw Error("Public media failed verification");
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
