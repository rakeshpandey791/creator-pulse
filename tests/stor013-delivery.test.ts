// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { videoApi } from "../apps/web/lib/video-api";
import { apiRequest, requestMedia } from "../apps/web/lib/api";

vi.mock("../apps/web/lib/api", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  apiRequest: vi.fn(),
  requestMedia: vi.fn(),
}));
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const link = (suffix: string) => ({
  kind: "r2" as const,
  url: `https://${"a".repeat(32)}.r2.cloudflarestorage.com/private/video?sig=${suffix}`,
  expiresAt: "2099-01-01T00:00:00Z",
});

it("renews an expired R2 link and downloads without sending the CreatorPulse token", async () => {
  vi.mocked(apiRequest)
    .mockResolvedValueOnce(link("old"))
    .mockResolvedValueOnce(link("new"));
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce({ ok: false, status: 403 })
    .mockResolvedValueOnce({ ok: true, blob: async () => new Blob(["video"]) });
  vi.stubGlobal("fetch", fetcher);
  expect(
    (await videoApi.download("private-token", "project", "export")).size,
  ).toBe(5);
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(fetcher.mock.calls[1][1]).toMatchObject({
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
  expect(JSON.stringify(fetcher.mock.calls)).not.toContain("private-token");
});

it("falls back to the authenticated download if cloud delivery fails", async () => {
  vi.mocked(apiRequest).mockResolvedValueOnce(link("old"));
  vi.stubGlobal(
    "fetch",
    vi.fn().mockRejectedValue(new TypeError("network or CORS")),
  );
  vi.mocked(requestMedia).mockResolvedValueOnce(new Blob(["backup"]));
  expect((await videoApi.download("token", "p", "e")).size).toBe(6);
  expect(requestMedia).toHaveBeenCalledWith(
    "/video/projects/p/exports/e/download",
    "token",
  );
});

it("rejects untrusted signed-link hosts", async () => {
  vi.mocked(apiRequest).mockResolvedValueOnce({
    ...link("bad"),
    url: "https://attacker.example/file",
  });
  await expect(videoApi.exportAccess("token", "p", "e")).rejects.toThrow(
    "Invalid media access link",
  );
});
