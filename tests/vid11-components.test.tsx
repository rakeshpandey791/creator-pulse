// @vitest-environment jsdom
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import {
  render,
  screen,
  fireEvent,
  cleanup,
  waitFor,
} from "@testing-library/react";
import { AiVoice } from "../apps/web/components/video/ai-voice";
import { videoApi } from "../apps/web/lib/video-api";
import { videoWorkspaceFixture } from "./fixtures/vid06";
vi.mock("../apps/web/lib/video-api", () => ({
  videoApi: { voiceOptions: vi.fn(), synthesize: vi.fn(), audio: vi.fn() },
}));
beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  localStorage.setItem("creatorpulse.accessToken", "test-token");
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: vi.fn(() => "blob:test-ai"),
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    value: vi.fn(),
  });
});
afterEach(() => cleanup());
const options = {
  enabled: true,
  message: "Non-commercial testing only",
  voices: [
    {
      id: "voice1",
      name: "Test voice",
      languages: ["hi"],
      previewUrl: "https://example.com/voice.mp3",
    },
  ],
  characters: 500,
  remainingCharacters: 1500,
  license: "noncommercial_test" as const,
  takes: [],
};
it("does not synthesize on voice selection; requires consent, shows activity, and requires full playback before replacing a recording", async () => {
  const f = videoWorkspaceFixture();
  vi.mocked(videoApi.voiceOptions).mockResolvedValue(options);
  vi.mocked(videoApi.audio).mockResolvedValue(new Blob(["audio"]));
  let resolve!: (x: unknown) => void;
  vi.mocked(videoApi.synthesize).mockImplementation(
    () =>
      new Promise((r) => {
        resolve = r as never;
      }),
  );
  const onUse = vi.fn(async () => {}),
    onBusy = vi.fn();
  render(
    <AiVoice
      project={f.workspace.project}
      disabled={false}
      onUse={onUse}
      onBusy={onBusy}
    />,
  );
  await screen.findByText("Test voice");
  expect(videoApi.synthesize).not.toHaveBeenCalled();
  const generate = screen.getByRole("button", { name: "Generate narration" });
  expect((generate as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(generate);
  fireEvent.click(generate);
  expect(videoApi.synthesize).toHaveBeenCalledTimes(1);
  expect(
    screen.getByRole("button", { name: "Preparing narration…" }),
  ).toBeTruthy();
  expect(onBusy).toHaveBeenCalledWith(true);
  resolve({
    id: "take1",
    status: "ready",
    createdAt: new Date().toISOString(),
    message: "Ready to review",
    media: f.ready.output,
    draft: f.ready.draft,
  });
  await screen.findByText("Ready to review");
  const use = screen.getByRole("button", { name: "Use this AI voice" });
  expect((use as HTMLButtonElement).disabled).toBe(true);
  const audio = await screen.findByLabelText("Generated narration");
  fireEvent.ended(audio);
  fireEvent.click(use);
  expect(onUse).toHaveBeenCalledTimes(1);
  expect(vi.mocked(videoApi.synthesize).mock.calls[0]![2]).toMatchObject({
    voiceId: "voice1",
    speed: 1,
    consent: true,
  });
});
it("recovers saved takes without synthesis and reports unavailable configuration", async () => {
  const f = videoWorkspaceFixture();
  vi.mocked(videoApi.voiceOptions).mockResolvedValue({
    ...options,
    enabled: false,
    voices: [],
    message: "AI voice is not configured",
  });
  render(
    <AiVoice
      project={f.workspace.project}
      disabled={false}
      onUse={async () => {}}
      onBusy={() => {}}
    />,
  );
  await screen.findByText("AI voice is not configured");
  expect(
    screen.queryByRole("button", { name: "Generate narration" }),
  ).toBeNull();
  expect(videoApi.synthesize).not.toHaveBeenCalled();
});
it("reuses the request key after transport failure rather than silently generating another charge", async () => {
  const f = videoWorkspaceFixture();
  vi.mocked(videoApi.voiceOptions).mockResolvedValue(options);
  vi.mocked(videoApi.synthesize).mockRejectedValue(
    new Error("Connection interrupted"),
  );
  render(
    <AiVoice
      project={f.workspace.project}
      disabled={false}
      onUse={async () => {}}
      onBusy={() => {}}
    />,
  );
  await screen.findByText("Test voice");
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "Generate narration" }));
  await screen.findByRole("alert");
  await waitFor(() =>
    expect(
      (
        screen.getByRole("button", {
          name: "Generate narration",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false),
  );
  fireEvent.click(screen.getByRole("button", { name: "Generate narration" }));
  await waitFor(() => expect(videoApi.synthesize).toHaveBeenCalledTimes(2));
  expect(vi.mocked(videoApi.synthesize).mock.calls[0]![2].idempotencyKey).toBe(
    vi.mocked(videoApi.synthesize).mock.calls[1]![2].idempotencyKey,
  );
});
it("replaces a failed Generate action with explicit recovery and blocks new spending when allowance is low", async () => {
  const f = videoWorkspaceFixture(),
    onMyVoice = vi.fn();
  vi.mocked(videoApi.voiceOptions).mockResolvedValue({
    ...options,
    characters: 1062,
    remainingCharacters: 29,
    takes: [
      {
        id: "failed-take",
        status: "failed",
        createdAt: new Date().toISOString(),
        message: "AI narration is 69.6 seconds; videos need 30–60 seconds.",
      },
    ],
  });
  render(
    <AiVoice
      project={f.workspace.project}
      disabled={false}
      onUse={async () => {}}
      onBusy={() => {}}
      onMyVoice={onMyVoice}
    />,
  );
  await screen.findByText("Narration could not be prepared");
  expect(
    screen.queryByRole("button", { name: "Generate narration" }),
  ).toBeNull();
  expect(screen.getByText(/1062 characters needed, 29 remaining/)).toBeTruthy();
  const next = screen.getByRole("button", {
    name: "Prepare a new narration · uses more characters",
  });
  expect((next as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(
    screen.getByRole("button", { name: "Record or upload my voice" }),
  );
  expect(onMyVoice).toHaveBeenCalledOnce();
  expect(videoApi.synthesize).not.toHaveBeenCalled();
  expect(
    screen.getByRole("link", { name: "Edit my script" }).getAttribute("href"),
  ).toContain("/script");
});
it("checking a pending saved take refreshes it to ready without starting synthesis", async () => {
  const f = videoWorkspaceFixture();
  vi.mocked(videoApi.audio).mockResolvedValue(new Blob(["audio"]));
  vi.mocked(videoApi.voiceOptions)
    .mockResolvedValueOnce({
      ...options,
      takes: [
        {
          id: "take-pending",
          status: "pending",
          createdAt: new Date().toISOString(),
          message: "Waiting for voice",
        },
      ],
    })
    .mockResolvedValueOnce({
      ...options,
      takes: [
        {
          id: "take-pending",
          status: "ready",
          createdAt: new Date().toISOString(),
          message: "Your voice is ready",
          media: f.ready.output,
          draft: f.ready.draft,
        },
      ],
    });
  render(
    <AiVoice
      project={f.workspace.project}
      disabled={false}
      onUse={async () => {}}
      onBusy={() => {}}
    />,
  );
  await screen.findByText("Waiting for voice");
  fireEvent.click(screen.getByRole("button", { name: "Check saved takes" }));
  await screen.findByText("Your voice is ready");
  expect(
    screen.getByRole("button", { name: "Use this AI voice" }),
  ).toBeTruthy();
  expect(videoApi.synthesize).not.toHaveBeenCalled();
});
it("failed narration needs explicit preparation and renewed consent before generating a new keyed request", async () => {
  const f = videoWorkspaceFixture();
  vi.mocked(videoApi.voiceOptions).mockResolvedValue({
    ...options,
    takes: [
      {
        id: "failed-take",
        status: "failed",
        createdAt: new Date().toISOString(),
        message: "Too long",
      },
    ],
  });
  vi.mocked(videoApi.synthesize).mockResolvedValue({
    id: "next-failed",
    status: "failed",
    createdAt: new Date().toISOString(),
    message: "Another saved result",
  });
  render(
    <AiVoice
      project={f.workspace.project}
      disabled={false}
      onUse={async () => {}}
      onBusy={() => {}}
    />,
  );
  await screen.findByText("Too long");
  expect(
    screen.queryByRole("button", { name: "Generate narration" }),
  ).toBeNull();
  fireEvent.click(
    screen.getByRole("button", {
      name: "Prepare a new narration · uses more characters",
    }),
  );
  const generate = screen.getByRole("button", { name: "Generate a new take" });
  expect((generate as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(generate);
  await waitFor(() => expect(videoApi.synthesize).toHaveBeenCalledOnce());
  expect(vi.mocked(videoApi.synthesize).mock.calls[0]![2]).toMatchObject({
    regenerate: true,
    consent: true,
  });
});

it("enables provider-managed narration without displaying an invented app balance", async () => {
  const f = videoWorkspaceFixture();
  vi.mocked(videoApi.voiceOptions).mockResolvedValue({
    ...options,
    characters: 849,
    remainingCharacters: null,
  });
  vi.mocked(videoApi.synthesize).mockResolvedValue({
    id: "test-provider-managed",
    status: "failed",
    createdAt: new Date().toISOString(),
    message: "Provider quota exhausted",
  });
  render(
    <AiVoice
      project={f.workspace.project}
      disabled={false}
      onUse={vi.fn()}
      onBusy={vi.fn()}
    />,
  );
  await screen.findByText(/Quota is managed by ElevenLabs/);
  expect(screen.queryByText(/allowance is too low/)).toBeNull();
  fireEvent.click(screen.getByRole("checkbox"));
  const button = screen.getByRole("button", { name: "Generate narration" });
  expect((button as HTMLButtonElement).disabled).toBe(false);
  fireEvent.click(button);
  await waitFor(() => expect(videoApi.synthesize).toHaveBeenCalledTimes(1));
  expect(vi.mocked(videoApi.synthesize).mock.calls[0]![2].consent).toBe(true);
});

it("shows an actual ElevenLabs shortfall and a recording option without making a synthesis request", async () => {
  const f = videoWorkspaceFixture();
  const onMyVoice = vi.fn();
  vi.mocked(videoApi.voiceOptions).mockResolvedValue({
    ...options,
    characters: 1005,
    remainingCharacters: null,
    providerQuota: { remainingCredits: 85, resetsAt: "2026-12-16T00:00:00Z" },
  });
  render(
    <AiVoice
      project={f.workspace.project}
      disabled={false}
      onUse={vi.fn()}
      onBusy={vi.fn()}
      onMyVoice={onMyVoice}
    />,
  );
  await screen.findByText(
    /This script needs .*ElevenLabs credits\. Only 85 are available/,
  );
  expect(screen.getByText(/Allowance resets on/)).toBeTruthy();
  fireEvent.click(
    screen.getByRole("button", { name: "Record or upload my voice" }),
  );
  expect(onMyVoice).toHaveBeenCalledOnce();
  expect(videoApi.synthesize).not.toHaveBeenCalled();
});
