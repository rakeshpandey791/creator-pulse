// @vitest-environment jsdom
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  cleanup,
} from "@testing-library/react";
import { ReviseVideoScript } from "../apps/web/components/video/revise-script";
import { videoWorkspaceFixture } from "./fixtures/vid06";
import { videoApi } from "../apps/web/lib/video-api";
import { generationApi } from "../apps/web/lib/api";
vi.mock("../apps/web/lib/video-api", () => ({
  videoApi: { approve: vi.fn(), create: vi.fn() },
}));
vi.mock("../apps/web/lib/api", () => ({
  getAccessToken: () => "fixture-token",
  generationApi: { status: vi.fn(), start: vi.fn() },
}));
beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
});
afterEach(() => cleanup());
it("edits and approves a new video copy on this screen without regenerating speech or changing the current video", async () => {
  const p = videoWorkspaceFixture().workspace.project,
    before = structuredClone(p),
    onOpen = vi.fn();
  vi.mocked(videoApi.approve).mockResolvedValue({
    ...p.script,
    _id: "new-script",
  });
  vi.mocked(videoApi.create).mockResolvedValue({ ...p, _id: "new-video" });
  render(
    <ReviseVideoScript
      project={p}
      disabled={false}
      onBusy={() => {}}
      onOpen={onOpen}
    />,
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Edit or regenerate script" }),
  );
  fireEvent.change(screen.getByLabelText("Video script"), {
    target: { value: "Bihar ki litti chokha ka swaad nirala hai." },
  });
  const use = screen.getByRole("button", {
    name: "Use this script for a new video",
  });
  expect((use as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(use);
  await waitFor(() => expect(onOpen).toHaveBeenCalledWith("new-video"));
  expect(videoApi.approve).toHaveBeenCalledWith(
    "fixture-token",
    expect.objectContaining({
      content: "Bihar ki litti chokha ka swaad nirala hai.",
      approved: true,
      generationId: p.script.generationId,
    }),
  );
  expect(generationApi.start).not.toHaveBeenCalled();
  expect(p).toEqual(before);
});
it("shows script cost and regenerates through the existing owner-scoped generation flow before approval", async () => {
  const p = videoWorkspaceFixture().workspace.project,
    onOpen = vi.fn();
  vi.mocked(generationApi.status).mockResolvedValue({
    operationId: p.script.generationId,
    platformId: "youtube",
  } as never);
  vi.mocked(generationApi.start).mockResolvedValue({
    operationId: "regenerated",
    status: "succeeded",
    assets: [
      {
        _id: "new-asset",
        generationId: "regenerated",
        assetType: "script",
        content: "Litti chokha Bihar ka mashhoor khana hai.",
      },
    ],
  } as never);
  vi.mocked(videoApi.approve).mockResolvedValue({
    ...p.script,
    _id: "new-revision",
  });
  vi.mocked(videoApi.create).mockResolvedValue({ ...p, _id: "new-video" });
  render(
    <ReviseVideoScript
      project={p}
      disabled={false}
      onBusy={() => {}}
      onOpen={onOpen}
    />,
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Edit or regenerate script" }),
  );
  expect(screen.getByText(/Regenerating uses 3 script credits/)).toBeTruthy();
  expect(generationApi.start).not.toHaveBeenCalled();
  fireEvent.click(
    screen.getByRole("button", { name: "Regenerate script · 3 credits" }),
  );
  await waitFor(() =>
    expect(
      (screen.getByLabelText("Video script") as HTMLTextAreaElement).value,
    ).toBe("Litti chokha Bihar ka mashhoor khana hai."),
  );
  expect(videoApi.approve).not.toHaveBeenCalled();
  expect(generationApi.start).toHaveBeenCalledWith(
    "fixture-token",
    p.script.ideaId,
    expect.objectContaining({
      platform: "youtube",
      outputs: ["script"],
      durationSeconds: p.script.durationSeconds,
    }),
    expect.any(String),
  );
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(
    screen.getByRole("button", { name: "Use this script for a new video" }),
  );
  await waitFor(() =>
    expect(videoApi.approve).toHaveBeenCalledWith(
      "fixture-token",
      expect.objectContaining({
        generationId: "regenerated",
        assetId: "new-asset",
      }),
    ),
  );
});
it("recovers an in-flight script rewrite without a second generation request", async () => {
  const p = videoWorkspaceFixture().workspace.project;
  localStorage.setItem(
    `creatorpulse.video.rewrite.${p.creatorId}.${p._id}`,
    "saved-operation",
  );
  vi.mocked(generationApi.status).mockResolvedValue({
    operationId: "saved-operation",
    status: "queued",
  } as never);
  render(
    <ReviseVideoScript
      project={p}
      disabled={false}
      onBusy={() => {}}
      onOpen={() => {}}
    />,
  );
  await screen.findByText(
    "Writing your new script. Your current video is safe.",
  );
  expect(generationApi.status).toHaveBeenCalledWith(
    "fixture-token",
    "saved-operation",
  );
  expect(generationApi.start).not.toHaveBeenCalled();
  expect(
    (
      screen.getByRole("button", {
        name: "Regenerate script · 3 credits",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
});
