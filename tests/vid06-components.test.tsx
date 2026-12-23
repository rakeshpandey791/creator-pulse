// @vitest-environment jsdom
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { randomUUID } from "node:crypto";
import type {
  VideoExportResponse,
  VideoJobResponse,
} from "@creator-pulse/contracts";
import { VideoWorkspace } from "../apps/web/components/video/video-workspace";
import { VideoPreview } from "../apps/web/components/video/video-preview";
import { motionFixture } from "./fixtures/vid10";
import { VoiceRecorder } from "../apps/web/components/video/voice-recorder";
import { CreateVideo } from "../apps/web/components/video/create-video";
import { videoApi } from "../apps/web/lib/video-api";
import { ApiError } from "../apps/web/lib/api";
import { videoWorkspaceFixture } from "./fixtures/vid06";

vi.mock("../apps/web/components/discovery-ui", () => ({
  taxonomyLabel: (value: string) => (value === "hi" ? "Hindi" : value),
}));
vi.mock("../apps/web/lib/video-api", () => ({
  videoApi: {
    workspace: vi.fn(),
    allowance: vi.fn(),
    upload: vi.fn(),
    status: vi.fn(),
    save: vi.fn(),
    preview: vi.fn(),
    audio: vi.fn(),
    prepare: vi.fn(),
    start: vi.fn(),
    download: vi.fn(),
    cancel: vi.fn(),
    approve: vi.fn(),
    create: vi.fn(),
  },
}));
beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  localStorage.setItem("creatorpulse.accessToken", "component-token");
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: vi.fn(() => "blob:video-test"),
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    value: vi.fn(),
  });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(
    () => undefined,
  );
  vi.mocked(videoApi.allowance).mockResolvedValue({
    period: "2026-11",
    limit: 3,
    used: 0,
    reserved: 0,
    available: 3,
    resetsAt: "2026-12-01T00:00:00.000Z",
  });
  vi.mocked(videoApi.preview).mockResolvedValue(
    new Blob(["png"], { type: "image/png" }),
  );
  vi.mocked(videoApi.audio).mockResolvedValue(new Blob(["audio"]));
  vi.mocked(videoApi.download).mockResolvedValue(
    new Blob(["mp4"], { type: "video/mp4" }),
  );
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("renders upload → caption review/edit → export → download with one confirmed upload/render", async () => {
  const user = userEvent.setup();
  const f = videoWorkspaceFixture();
  const state = f.workspace;
  vi.mocked(videoApi.workspace).mockImplementation(async () =>
    structuredClone(state),
  );
  vi.mocked(videoApi.upload).mockImplementation(async () => {
    state.jobs = [
      { ...f.ready, status: "queued", output: undefined, draft: undefined },
    ];
    return structuredClone(state.jobs[0]);
  });
  vi.mocked(videoApi.status).mockImplementation(async () => {
    if (state.jobs[0].kind === "narration") {
      state.jobs = [f.ready];
      return f.ready;
    }
    const job = {
      ...state.jobs[0],
      status: "succeeded" as const,
      output: {
        ...f.ready.output!,
        _id: randomUUID(),
        kind: "export" as const,
        mimeType: "video/mp4" as const,
      },
    };
    state.jobs = [job];
    state.exportMedia = [job.output];
    state.exports[0].status = "succeeded";
    state.exports[0].outputMediaId = job.output._id;
    return job;
  });
  vi.mocked(videoApi.save).mockImplementation(async (_token, _id, body) => {
    state.project = {
      ...state.project,
      ...body,
      revision: state.project.revision + 1,
    };
    if (body.narrationMediaId) state.narration = f.ready.output!;
    return structuredClone(state.project);
  });
  vi.mocked(videoApi.prepare).mockImplementation(async () => {
    const output: VideoExportResponse = {
      _id: randomUUID(),
      schemaVersion: 1,
      creatorId: state.project.creatorId,
      projectId: state.project._id,
      projectRevision: state.project.revision,
      idempotencyKey: "component-export-01",
      manifestHash: "0".repeat(64),
      manifest: {
        project: state.project,
        narration: f.ready.output!,
        width: 720,
        height: 1280,
        fps: 30,
      },
      status: "prepared",
      outputMediaId: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    state.exports = [output];
    return output;
  });
  vi.mocked(videoApi.start).mockImplementation(async () => {
    const job: VideoJobResponse = {
      ...f.ready,
      _id: randomUUID(),
      kind: "export",
      status: "queued",
      output: undefined,
      draft: undefined,
    };
    state.jobs = [job];
    return job;
  });
  const view = render(
    <main>
      <VideoWorkspace projectId={state.project._id} />
    </main>,
  );
  await screen.findByRole("heading", { name: "Make it your video." });
  await user.click(screen.getByRole("button", { name: "Upload audio" }));
  await user.upload(
    screen.getByLabelText("Choose your recording"),
    new File([new Uint8Array(f.bytes)], "voice.wav", { type: "audio/wav" }),
  );
  expect(videoApi.upload).not.toHaveBeenCalled();
  await user.dblClick(
    screen.getByRole("button", { name: /Use this recording/ }),
  );
  expect(videoApi.upload).toHaveBeenCalledTimes(1);
  await screen.findByRole(
    "button",
    { name: /Review recording & captions/ },
    { timeout: 5000 },
  );
  await user.click(
    screen.getByRole("button", { name: /Review recording & captions/ }),
  );
  await screen.findByRole("heading", { name: "Preview & edit" });
  expect(screen.getByText(/not a verified transcript/)).toBeTruthy();
  const caption = screen.getByLabelText("Words for caption 1");
  await user.clear(caption);
  await user.type(caption, "A short revised caption.");
  await waitFor(
    () =>
      expect(state.project.captions[0].text).toBe("A short revised caption."),
    { timeout: 3000 },
  );
  await waitFor(() =>
    expect(
      (screen.getByLabelText(/I listened and checked/) as HTMLInputElement)
        .disabled,
    ).toBe(false),
  );
  const a11y = await axe.run(view.container, {
    rules: { "color-contrast": { enabled: false } },
  });
  expect(a11y.violations).toEqual([]);
  await user.click(screen.getByLabelText(/I listened and checked/));
  await user.click(screen.getByText("Continue to export"));
  await user.dblClick(screen.getByRole("button", { name: /^Export video/ }));
  expect(videoApi.start).toHaveBeenCalledTimes(1);
  const download = await screen.findByRole(
    "button",
    { name: "Download video (MP4)" },
    { timeout: 5000 },
  );
  await user.click(download);
  await waitFor(() =>
    expect(HTMLAnchorElement.prototype.click).toHaveBeenCalled(),
  );
  expect(videoApi.start).toHaveBeenCalledTimes(1);
  expect(view.container.textContent).not.toContain(state.project._id);
}, 15000);

it("resumes a running export from the server and cancels without starting another", async () => {
  const user = userEvent.setup(),
    f = videoWorkspaceFixture();
  const active = {
    ...f.ready,
    kind: "export" as const,
    status: "rendering" as const,
    progress: { completed: 120, total: 900, unit: "frames" as const },
  };
  f.workspace.jobs = [active];
  vi.mocked(videoApi.workspace).mockResolvedValue(f.workspace);
  vi.mocked(videoApi.cancel).mockResolvedValue({
    ...active,
    status: "cancelled",
  });
  render(
    <main>
      <VideoWorkspace projectId={f.workspace.project._id} />
    </main>,
  );
  await screen.findByRole("progressbar", { name: "Rendering progress" });
  await user.click(screen.getByRole("button", { name: "Cancel preparation" }));
  await waitFor(() => expect(videoApi.cancel).toHaveBeenCalledTimes(1));
  expect(videoApi.start).not.toHaveBeenCalled();
});
it("preserves local edits and stops autosave on a revision conflict", async () => {
  const f = videoWorkspaceFixture(),
    user = userEvent.setup();
  f.workspace.project = { ...f.manifest.project };
  f.workspace.narration = f.ready.output!;
  vi.mocked(videoApi.workspace).mockResolvedValue(f.workspace);
  vi.mocked(videoApi.save).mockRejectedValue(
    new ApiError(409, "The video changed. Reload before saving your edits."),
  );
  render(
    <main>
      <VideoWorkspace projectId={f.workspace.project._id} />
    </main>,
  );
  await screen.findByLabelText("Words for caption 1");
  await user.type(screen.getByLabelText("Words for caption 1"), " edited");
  await screen.findByRole(
    "button",
    { name: "Reload saved version" },
    { timeout: 3000 },
  );
  expect(
    localStorage.getItem(
      `creatorpulse.video.${f.workspace.project.creatorId}.${f.workspace.project._id}`,
    ),
  ).toContain("edited");
  expect(
    (screen.getByRole("button", { name: /^Export video/ }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
});
it("explains mismatched recording length beside confirmation without uploading or losing the take", async () => {
  const user = userEvent.setup(),
    onConfirm = vi.fn();
  render(<VoiceRecorder target={30} disabled={false} onConfirm={onConfirm} />);
  await user.click(screen.getByRole("button", { name: "Upload audio" }));
  await user.upload(
    screen.getByLabelText("Choose your recording"),
    new File(["audio"], "voice.webm", { type: "audio/webm" }),
  );
  const audio = screen.getByLabelText("Listen to your take");
  Object.defineProperty(audio, "duration", { configurable: true, value: 50 });
  fireEvent.loadedMetadata(audio);
  await user.click(screen.getByRole("button", { name: /Use this recording/ }));
  expect(screen.getByRole("alert").textContent).toContain(
    "50 seconds; your script is 30 seconds",
  );
  expect(onConfirm).not.toHaveBeenCalled();
  expect(screen.getByLabelText("Listen to your take")).toBeTruthy();
});

it("shows immediate upload feedback and prevents duplicate confirmation while the request is pending", async () => {
  const user = userEvent.setup();
  let finish!: () => void;
  const onConfirm = vi.fn(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  render(<VoiceRecorder target={30} disabled={false} onConfirm={onConfirm} />);
  await user.click(screen.getByRole("button", { name: "Upload audio" }));
  await user.upload(
    screen.getByLabelText("Choose your recording"),
    new File(["audio"], "voice.webm", { type: "audio/webm" }),
  );
  await user.click(screen.getByRole("button", { name: /Use this recording/ }));
  const button = screen.getByRole("button", {
    name: /Uploading your recording/,
  }) as HTMLButtonElement;
  expect(button.disabled).toBe(true);
  expect(screen.getByText(/Uploading your voice/)).toBeTruthy();
  await user.click(button);
  expect(onConfirm).toHaveBeenCalledTimes(1);
  finish();
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: /Use this recording/ }),
    ).toBeTruthy(),
  );
});

it("offers upload after microphone denial and never requests access on mount", async () => {
  const user = userEvent.setup(),
    getUserMedia = vi
      .fn()
      .mockRejectedValue(new DOMException("Denied", "NotAllowedError"));
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia },
  });
  vi.stubGlobal("MediaRecorder", class {});
  render(<VoiceRecorder target={30} disabled={false} onConfirm={vi.fn()} />);
  expect(getUserMedia).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Start recording" }));
  await screen.findByText(/Microphone access was blocked/);
  expect(screen.getByLabelText("Choose your recording")).toBeTruthy();
});
it("stops microphone tracks when permission resolves after leaving", async () => {
  let resolve: (stream: MediaStream) => void;
  const promise = new Promise<MediaStream>((done) => {
    resolve = done;
  });
  const stop = vi.fn(),
    user = userEvent.setup();
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia: vi.fn(() => promise) },
  });
  vi.stubGlobal("MediaRecorder", class {});
  const view = render(
    <VoiceRecorder target={30} disabled={false} onConfirm={vi.fn()} />,
  );
  await user.click(screen.getByRole("button", { name: "Start recording" }));
  view.unmount();
  resolve!({ getTracks: () => [{ stop }] } as unknown as MediaStream);
  await waitFor(() => expect(stop).toHaveBeenCalled());
});

it("requires script approval and reuses the project request key after a network failure", async () => {
  const f = videoWorkspaceFixture(),
    user = userEvent.setup();
  vi.mocked(videoApi.approve).mockResolvedValue(f.workspace.project.script);
  vi.mocked(videoApi.create).mockRejectedValue(
    new Error("Connection interrupted"),
  );
  render(
    <CreateVideo
      generationId={f.workspace.project.script.generationId}
      assetId={f.workspace.project.script.assetId}
      content={f.workspace.project.script.content}
      duration={30}
    />,
  );
  await user.click(screen.getByRole("button", { name: /Create video/ }));
  expect(
    (screen.getByRole("button", { name: /Add my voice/ }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
  await user.click(screen.getByLabelText(/I reviewed this script/));
  await user.click(screen.getByRole("button", { name: /Add my voice/ }));
  await screen.findByRole("alert");
  await user.click(screen.getByRole("button", { name: /Add my voice/ }));
  await waitFor(() => expect(videoApi.create).toHaveBeenCalledTimes(2));
  expect(videoApi.approve).toHaveBeenCalledTimes(1);
  expect(vi.mocked(videoApi.create).mock.calls[0][2]).toBe(
    vi.mocked(videoApi.create).mock.calls[1][2],
  );
});

it("shows expired downloads without allowing another stale-file request", async () => {
  const f = videoWorkspaceFixture(),
    state = f.workspace;
  state.project = f.manifest.project;
  state.narration = f.ready.output!;
  const output = {
    ...f.ready.output!,
    _id: randomUUID(),
    kind: "export" as const,
    mimeType: "video/mp4" as const,
    expiresAt: "2020-01-01T00:00:00.000Z",
  };
  state.exportMedia = [output];
  state.exports = [
    {
      _id: randomUUID(),
      schemaVersion: 1,
      creatorId: state.project.creatorId,
      projectId: state.project._id,
      projectRevision: 1,
      idempotencyKey: "expired-output",
      manifestHash: "0".repeat(64),
      status: "succeeded",
      outputMediaId: output._id,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
  ];
  state.processingEnabled = false;
  vi.mocked(videoApi.workspace).mockResolvedValue(state);
  render(
    <main>
      <VideoWorkspace projectId={state.project._id} />
    </main>,
  );
  const download = await screen.findByRole("button", {
    name: "Download video (MP4)",
  });
  expect((download as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getByText(/This download has expired/)).toBeTruthy();
  expect(videoApi.download).not.toHaveBeenCalled();
});

it("keeps typing during autosave and saves the newer edits after the in-flight revision settles", async () => {
  const f = videoWorkspaceFixture(),
    state = f.workspace,
    user = userEvent.setup();
  state.project = f.manifest.project;
  state.narration = f.ready.output!;
  vi.mocked(videoApi.workspace).mockResolvedValue(state);
  let finish: () => void;
  vi.mocked(videoApi.save)
    .mockImplementationOnce(
      async (_token, _id, body) =>
        new Promise((resolve) => {
          finish = () => {
            state.project = { ...state.project, ...body, revision: 2 };
            resolve(structuredClone(state.project));
          };
        }),
    )
    .mockImplementation(async (_token, _id, body) => {
      state.project = {
        ...state.project,
        ...body,
        revision: state.project.revision + 1,
      };
      return structuredClone(state.project);
    });
  render(
    <main>
      <VideoWorkspace projectId={state.project._id} />
    </main>,
  );
  const field = await screen.findByLabelText("Words for caption 1");
  await user.clear(field);
  await user.type(field, "First edit");
  await waitFor(() => expect(videoApi.save).toHaveBeenCalledTimes(1), {
    timeout: 2500,
  });
  expect((field as HTMLTextAreaElement).disabled).toBe(false);
  await user.type(field, " continued");
  finish!();
  await waitFor(
    () => expect(state.project.captions[0].text).toBe("First edit continued"),
    { timeout: 3000 },
  );
  expect(videoApi.save).toHaveBeenCalledTimes(2);
});

it("VID-10 animates the shared vector layer on audio time updates without per-frame network requests", async () => {
  const { manifest } = motionFixture();
  const project = manifest.project;
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn(() => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
  render(
    <VideoPreview project={project} duration={30} seek={0} saved={true} />,
  );
  await waitFor(() =>
    expect(document.querySelector(".video-motion-layer")).toBeTruthy(),
  );
  expect(vi.mocked(videoApi.preview).mock.calls[0]?.[5]).toBe(true);
  const calls = vi.mocked(videoApi.preview).mock.calls.length;
  const audio = screen.getByLabelText(
    "Play your narration",
  ) as HTMLAudioElement;
  const before = document
    .querySelector(".video-motion-layer")!
    .getAttribute("src");
  audio.currentTime = 0.4;
  fireEvent.timeUpdate(audio);
  const after = document
    .querySelector(".video-motion-layer")!
    .getAttribute("src");
  expect(after).not.toBe(before);
  expect(videoApi.preview).toHaveBeenCalledTimes(calls);
  expect(document.querySelector(".video-foreground-layer")).toBeTruthy();
});

it("VID-10 upgrades an existing storyboard video only after the creator explicitly chooses updated visuals", async () => {
  const f = videoWorkspaceFixture(),
    user = userEvent.setup();
  f.workspace.project = f.manifest.project;
  f.workspace.project.storyboard = motionFixture().manifest.project.storyboard;
  f.workspace.narration = f.manifest.narration;
  vi.mocked(videoApi.workspace).mockResolvedValue(f.workspace);
  vi.mocked(videoApi.save).mockImplementation(async (_token, _id, body) => ({
    ...f.workspace.project,
    templateVersion:
      body.templateVersion ?? f.workspace.project.templateVersion,
    revision: 2,
  }));
  render(<VideoWorkspace projectId={f.workspace.project._id} />);
  await user.click(
    await screen.findByRole("tab", { name: "Scenes & diagrams" }),
  );
  const button = await screen.findByRole("button", {
    name: "Use updated visuals",
  });
  expect(videoApi.save).not.toHaveBeenCalled();
  await user.click(button);
  await waitFor(() => expect(videoApi.save).toHaveBeenCalledTimes(1));
  expect(vi.mocked(videoApi.save).mock.calls[0]?.[2].templateVersion).toBe(
    "saffron-v4",
  );
  await waitFor(() =>
    expect(
      screen.queryByRole("button", { name: "Use updated visuals" }),
    ).toBeNull(),
  );
  const refresh = await screen.findByRole("button", {
    name: "Refresh visuals",
  });
  await user.click(refresh);
  await waitFor(() => expect(videoApi.save).toHaveBeenCalledTimes(2));
  expect(vi.mocked(videoApi.save).mock.calls[1]?.[2].refreshVisuals).toBe(true);
});

it("explains exhausted export allowance and refreshes eligibility after a local allowance change", async () => {
  const f = videoWorkspaceFixture(),
    user = userEvent.setup();
  f.workspace.narration = f.manifest.narration;
  vi.mocked(videoApi.workspace).mockResolvedValue(f.workspace);
  vi.mocked(videoApi.allowance)
    .mockResolvedValueOnce({
      period: "2026-11",
      limit: 3,
      used: 3,
      reserved: 0,
      available: 0,
      resetsAt: "2026-12-01T00:00:00.000Z",
    })
    .mockResolvedValue({
      period: "2026-11",
      limit: 10,
      used: 3,
      reserved: 0,
      available: 7,
      resetsAt: "2026-12-01T00:00:00.000Z",
    });
  render(<VideoWorkspace projectId={f.workspace.project._id} />);
  await screen.findByText("Your monthly video export allowance is used up.");
  fireEvent.click(screen.getByText("Continue to export"));
  const button = screen.getByRole("button", { name: "Export video →" });
  expect((button as HTMLButtonElement).disabled).toBe(true);
  expect(button.getAttribute("aria-describedby")).toBe(
    "video-export-allowance",
  );
  expect(
    screen.getByText(/New slots become available on 1 December 2026/),
  ).toBeTruthy();
  await user.click(
    screen.getByRole("button", { name: "Check allowance again" }),
  );
  await screen.findByText(/7 of 10 free exports available/);
  await user.click(
    screen.getByRole("checkbox", { name: /I listened and checked/ }),
  );
  expect((button as HTMLButtonElement).disabled).toBe(false);
  expect(videoApi.start).not.toHaveBeenCalled();
});

it("keeps a saved export accessible at zero remaining allowance without starting another job", async () => {
  const f = videoWorkspaceFixture(),
    user = userEvent.setup();
  f.workspace.project = f.manifest.project;
  f.workspace.narration = f.manifest.narration;
  const media = {
    ...f.manifest.narration,
    _id: randomUUID(),
    kind: "export" as const,
    mimeType: "video/mp4" as const,
  };
  f.workspace.exportMedia = [media];
  f.workspace.exports = [
    {
      _id: randomUUID(),
      schemaVersion: 1,
      creatorId: f.workspace.project.creatorId,
      projectId: f.workspace.project._id,
      projectRevision: f.workspace.project.revision,
      idempotencyKey: "saved-export",
      manifestHash: "0".repeat(64),
      status: "succeeded",
      outputMediaId: media._id,
      createdAt: media.createdAt,
      updatedAt: media.createdAt,
    },
  ];
  vi.mocked(videoApi.workspace).mockResolvedValue(f.workspace);
  vi.mocked(videoApi.allowance).mockResolvedValue({
    period: "2026-11",
    limit: 3,
    used: 3,
    reserved: 0,
    available: 0,
    resetsAt: "2026-12-01T00:00:00.000Z",
  });
  render(<VideoWorkspace projectId={f.workspace.project._id} />);
  await screen.findByRole("heading", { name: "Export complete" });
  await user.click(screen.getByRole("button", { name: "2. Preview & edit" }));
  await user.click(
    screen.getByRole("checkbox", { name: /I listened and checked/ }),
  );
  fireEvent.click(screen.getByText("Continue to export"));
  const button = screen.getByRole("button", { name: "View saved export →" });
  expect((button as HTMLButtonElement).disabled).toBe(false);
  await user.click(button);
  await screen.findByRole("heading", { name: "Export complete" });
  expect(videoApi.prepare).not.toHaveBeenCalled();
  expect(videoApi.start).not.toHaveBeenCalled();
});
