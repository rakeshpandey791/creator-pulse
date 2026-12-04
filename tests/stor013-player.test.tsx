// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ExportPlayer } from "../apps/web/components/video/export-player";
import { videoApi } from "../apps/web/lib/video-api";

vi.mock("../apps/web/lib/api", () => ({ getAccessToken: () => "token" }));
vi.mock("../apps/web/lib/video-api", () => ({
  videoApi: { exportAccess: vi.fn(), download: vi.fn() },
}));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it("renews a failed playback link and restores the seek position", async () => {
  vi.mocked(videoApi.exportAccess)
    .mockResolvedValueOnce({
      kind: "r2",
      url: "https://example.invalid/old",
      expiresAt: "2099-01-01T00:00:00Z",
    })
    .mockResolvedValueOnce({
      kind: "r2",
      url: "https://example.invalid/new",
      expiresAt: "2099-01-01T00:00:00Z",
    });
  render(<ExportPlayer projectId="p" exportId="e" />);
  const video = (await screen.findByLabelText(
    "Your exported video",
  )) as HTMLVideoElement;
  video.currentTime = 12;
  fireEvent.error(video);
  await waitFor(() =>
    expect(video.getAttribute("src")).toBe("https://example.invalid/new"),
  );
  video.currentTime = 0;
  fireEvent.loadedMetadata(video);
  expect(video.currentTime).toBe(12);
  expect(videoApi.exportAccess).toHaveBeenCalledTimes(2);
});
