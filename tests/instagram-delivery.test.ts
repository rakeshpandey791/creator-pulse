import { createHash } from "node:crypto";
import { expect, it, vi } from "vitest";
import { verifyInstagramDelivery } from "../apps/api/src/instagram/verify-delivery.js";
const source = Buffer.from("Complete approved MP4 bytes");
const sha = createHash("sha256").update(source).digest("hex");

it("checks the entire streamed public file and disallows redirects", async () => {
  const request = vi.fn<typeof fetch>().mockResolvedValue(
    new Response(
      new ReadableStream({
        start(controller) {
          controller.enqueue(source.subarray(0, 5));
          controller.enqueue(source.subarray(5));
          controller.close();
        },
      }),
      {
        headers: {
          "content-type": "video/mp4",
          "content-length": String(source.length),
        },
      },
    ),
  );
  await verifyInstagramDelivery(
    "https://media.example/grant.mp4",
    sha,
    request,
  );
  expect(request).toHaveBeenCalledWith(
    "https://media.example/grant.mp4",
    expect.objectContaining({
      redirect: "error",
      signal: expect.any(AbortSignal),
    }),
  );
});
it.each([
  {
    status: 200,
    body: source.subarray(0, 5),
    type: "video/mp4",
    length: source.length,
  },
  {
    status: 200,
    body: Buffer.from("different content"),
    type: "video/mp4",
    length: 17,
  },
  { status: 206, body: source, type: "video/mp4", length: source.length },
  { status: 200, body: source, type: "text/html", length: source.length },
])(
  "rejects incomplete, replaced or invalid public media (%o)",
  async (value) => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(value.body, {
        status: value.status,
        headers: {
          "content-type": value.type,
          "content-length": String(value.length),
        },
      }),
    );
    await expect(
      verifyInstagramDelivery("https://media.example/grant.mp4", sha, request),
    ).rejects.toThrow();
  },
);
