// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { VideoLibrary } from "../apps/web/components/video/video-library";
import { videoApi } from "../apps/web/lib/video-api";
import { instagramPublishFixture } from "./fixtures/igp05";

vi.mock("../apps/web/lib/api", () => ({ getAccessToken: () => "token" }));
vi.mock("../apps/web/lib/video-api", () => ({
  videoApi: { library: vi.fn(), download: vi.fn() },
}));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it("shows an available video separately from its unavailable recording", async () => {
  const f = instagramPublishFixture();
  f.workspace.narration = null;
  vi.mocked(videoApi.library).mockResolvedValue({
    items: [f.workspace],
    nextCursor: null,
  });
  render(<VideoLibrary />);
  await screen.findByText("Ready to download");
  expect(screen.getByText(/Recording unavailable/)).toBeTruthy();
  expect(screen.getByText(/Download by/)).toBeTruthy();
});

it("labels a saved export as expired after its media is removed", async () => {
  const f = instagramPublishFixture();
  f.workspace.exportMedia = [];
  vi.mocked(videoApi.library).mockResolvedValue({
    items: [f.workspace],
    nextCursor: null,
  });
  render(<VideoLibrary />);
  await screen.findByText("Video expired");
  expect(screen.queryByRole("button", { name: "Download MP4" })).toBeNull();
});
