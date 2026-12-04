import { afterEach, expect, it, vi } from "vitest";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkMetaContainer } from "../scripts/lib/instagram-container.mjs";
import { runContainerCheck } from "../scripts/lib/instagram-receipt.mjs";
import { mp4Boxes } from "../scripts/igp01-media-check.mjs";
afterEach(() => vi.unstubAllGlobals());
const options = {
  provider: "unified",
  token: "fixture_private_1234567890",
  username: "creatorpulse_official",
  videoUrl:
    "https://approved-fixture.trycloudflare.com/media/" +
    "a".repeat(43) +
    ".mp4",
};
it("creates one container, persists its ID, and resumes polling without another POST or leaked token", async () => {
  const dir = await mkdtemp(join(tmpdir(), "igp-check-"));
  const receipt = join(dir, "receipt.json");
  const fetcher = vi.fn(async (input: URL, init: RequestInit) => {
    const path = input.pathname;
    expect(input.hostname).toBe("graph.facebook.com");
    expect(init.headers).toHaveProperty(
      "Authorization",
      "Bearer " + options.token,
    );
    if (path.endsWith("assigned_instagram_accounts"))
      return Response.json({
        data: [{ id: "12345678", username: options.username }],
      });
    if (init.method === "POST") return Response.json({ id: "23456789" });
    return Response.json({ status_code: "FINISHED" });
  });
  vi.stubGlobal("fetch", fetcher);
  try {
    expect((await runContainerCheck(options, receipt)).status).toBe("FINISHED");
    const saved = await readFile(receipt, "utf8");
    expect(saved).toContain("23456789");
    expect(saved).not.toMatch(/fixture_private|trycloudflare/);
    expect((await runContainerCheck(options, receipt)).status).toBe("FINISHED");
    expect(
      fetcher.mock.calls.filter(([, init]) => init.method === "POST"),
    ).toHaveLength(1);
    expect(
      fetcher.mock.calls.some(([url]) =>
        url.pathname.includes("media_publish"),
      ),
    ).toBe(false);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
it("keeps an unknown create outcome and refuses to create another container on retry", async () => {
  const dir = await mkdtemp(join(tmpdir(), "igp-unknown-"));
  const receipt = join(dir, "receipt.json");
  const fetcher = vi.fn(async (_url: URL, init: RequestInit) => {
    if (init.method === "POST") throw Error("lost response");
    return Response.json({
      data: [{ id: "12345678", username: options.username }],
    });
  });
  vi.stubGlobal("fetch", fetcher);
  try {
    await expect(runContainerCheck(options, receipt)).rejects.toThrow(
      "outcome is unknown",
    );
    await expect(runContainerCheck(options, receipt)).rejects.toThrow(
      "manual reconciliation",
    );
    expect(
      fetcher.mock.calls.filter(([, init]) => init.method === "POST"),
    ).toHaveLength(1);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
it("rejects unapproved media origins before contacting Meta and bounds status polling", async () => {
  const fetcher = vi.fn(async (url: URL) =>
    Response.json(
      url.pathname.endsWith("assigned_instagram_accounts")
        ? { data: [{ id: "12345678", username: options.username }] }
        : { status_code: "IN_PROGRESS" },
    ),
  );
  vi.stubGlobal("fetch", fetcher);
  await expect(
    checkMetaContainer({
      ...options,
      videoUrl: "http://127.0.0.1/private.mp4",
    }),
  ).rejects.toThrow("verified");
  expect(fetcher).not.toHaveBeenCalled();
  const wait = vi.fn(async () => {});
  expect(
    (await checkMetaContainer({ ...options, containerId: "23456789", wait }))
      .status,
  ).toBe("IN_PROGRESS");
  expect(wait).toHaveBeenCalledTimes(4);
  expect(fetcher).toHaveBeenCalledTimes(6);
});
it("rejects corrupt and truncated MP4 boxes rather than accepting invalid packaging", () => {
  expect(() => mp4Boxes(Buffer.from([0, 0, 0]))).toThrow("Truncated");
  const invalid = Buffer.alloc(8);
  invalid.writeUInt32BE(100, 0);
  expect(() => mp4Boxes(invalid)).toThrow("Invalid");
});
