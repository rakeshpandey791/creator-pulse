// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { InstagramPublish } from "../apps/web/components/video/instagram-publish";
import { ApiError } from "../apps/web/lib/api";
import {
  beginInstagramConnection,
  instagramPublishApi,
  instagramRequest,
} from "../apps/web/lib/instagram-api";
import { instagramPublishFixture } from "./fixtures/igp05";

vi.mock("../apps/web/lib/api", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getAccessToken: () => "fixture-session",
}));
vi.mock("../apps/web/lib/instagram-api", () => ({
  beginInstagramConnection: vi.fn(),
  instagramRequest: vi.fn(),
  instagramPublishApi: { history: vi.fn(), submit: vi.fn(), check: vi.fn() },
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  sessionStorage.clear();
});

function setup({
  items = [],
  enabled = true,
  media = true,
  testVoice = false,
  allowsNonCommercialTest = false,
  captionSource,
}: {
  items?: ReturnType<typeof instagramPublishFixture>["job"][];
  enabled?: boolean;
  media?: boolean;
  testVoice?: boolean;
  allowsNonCommercialTest?: boolean;
  captionSource?: string;
} = {}) {
  const f = instagramPublishFixture();
  vi.mocked(instagramPublishApi.history).mockResolvedValue({
    enabled,
    items,
    allowsNonCommercialTest,
  });
  vi.mocked(instagramRequest).mockResolvedValue(f.connection);
  render(
    <InstagramPublish
      output={{
        ...f.output,
        captionSource,
        ...(testVoice ? { nonCommercialNarration: true } : {}),
      }}
      media={media ? f.media : undefined}
      previewAnchor="exported-video"
      startInReview={false}
    />,
  );
  return f;
}

it("suggests a caption from the export and keeps edits when reopened", async () => {
  const source =
    "Find a number using binary search. Check the middle of the sorted list. Then halve the search range.";
  const f = setup({ enabled: false, captionSource: source });
  await screen.findByText(/share it manually/);
  const field = screen.getByLabelText(
    "Instagram post caption",
  ) as HTMLTextAreaElement;
  expect(field.value).toBe(
    "Find a number using binary search. Check the middle of the sorted list.",
  );
  fireEvent.change(field, { target: { value: "My own caption" } });
  cleanup();
  render(
    <InstagramPublish
      output={{ ...f.output, captionSource: source }}
      media={f.media}
      previewAnchor="exported-video"
      startInReview={false}
    />,
  );
  await screen.findByText(/share it manually/);
  expect(
    (screen.getByLabelText("Instagram post caption") as HTMLTextAreaElement)
      .value,
  ).toBe("My own caption");
});

it("shows the real current publishing stage", async () => {
  const f = instagramPublishFixture();
  setup({
    items: [
      {
        ...f.job,
        status: "processing",
        failure: null,
        canCheck: false,
        retryable: false,
      },
    ],
  });
  await screen.findByText("Instagram is processing the video");
  expect(
    screen.getByRole("progressbar", {
      name: "Instagram is processing the video",
    }),
  ).toBeTruthy();
  expect(screen.getByText("Processing").getAttribute("aria-current")).toBe(
    "step",
  );
});

it("reviews the exact destination, cancellation, caption and feed before sending once", async () => {
  const f = setup();
  const entry = await screen.findByRole("button", {
    name: "Publish to Instagram",
  });
  fireEvent.click(entry);
  await screen.findByText("@fixture_creator");
  expect(
    screen
      .getByRole("link", { name: "Review the exact exported video" })
      .getAttribute("href"),
  ).toBe("#exported-video");
  fireEvent.click(screen.getByRole("button", { name: "Cancel review" }));
  expect(instagramPublishApi.submit).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Publish to Instagram" }));
  fireEvent.change(screen.getByLabelText("Instagram post caption"), {
    target: { value: f.job.caption },
  });
  fireEvent.click(screen.getByLabelText("Also share to the profile feed"));
  vi.mocked(instagramPublishApi.submit).mockResolvedValue(f.job);
  const publish = screen.getByRole("button", { name: "Publish Reel" });
  fireEvent.click(publish);
  fireEvent.click(publish);
  await screen.findByText("Checking Instagram");
  expect(instagramPublishApi.submit).toHaveBeenCalledTimes(1);
  expect(instagramPublishApi.submit).toHaveBeenCalledWith(
    "fixture-session",
    f.projectId,
    f.output._id,
    expect.any(String),
    {
      confirmed: true,
      connectionId: f.connection.connection.id,
      sourceSha256: f.media.sha256,
      caption: f.job.caption,
      shareToFeed: true,
    },
  );
});

it("recovers a lost confirmation response and uses the saved caption and read-only check", async () => {
  const f = setup();
  vi.mocked(instagramPublishApi.submit).mockRejectedValue(
    Error("Network request failed"),
  );
  vi.mocked(instagramPublishApi.history).mockResolvedValueOnce({
    enabled: true,
    items: [f.job],
  });
  fireEvent.click(
    await screen.findByRole("button", { name: "Publish to Instagram" }),
  );
  fireEvent.change(screen.getByLabelText("Instagram post caption"), {
    target: { value: "Edited locally" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Publish Reel" }));
  await screen.findByText(
    "Check your Instagram profile before uploading the video again.",
  );
  expect(
    (screen.getByLabelText("Instagram post caption") as HTMLTextAreaElement)
      .value,
  ).toBe(f.job.caption);
  expect(screen.queryByRole("button", { name: "Publish Reel" })).toBeNull();
  vi.mocked(instagramPublishApi.check).mockResolvedValue({
    ...f.job,
    status: "published",
    failure: null,
    canCheck: false,
    receipt: f.receipt,
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Check Instagram status" }),
  );
  expect(
    (
      await screen.findByRole("link", { name: "View Reel on Instagram" })
    ).getAttribute("href"),
  ).toBe(f.receipt.permalink);
  expect(instagramPublishApi.submit).toHaveBeenCalledTimes(1);
});

it("returns to the same export after a changed or disconnected account", async () => {
  const f = setup();
  vi.mocked(instagramRequest).mockResolvedValue({
    ...f.connection,
    status: "reconnect_required",
  });
  fireEvent.click(
    await screen.findByRole("button", { name: "Reconnect Instagram" }),
  );
  expect(beginInstagramConnection).toHaveBeenCalledWith(
    "fixture-session",
    `/app/videos/${f.projectId}?instagramExport=${f.output._id}`,
  );
  expect(instagramPublishApi.submit).not.toHaveBeenCalled();
});

it("keeps manual caption copy available when publishing is disabled", async () => {
  setup({ enabled: false });
  await screen.findByText(/share it manually/);
  expect(screen.queryByRole("button", { name: "Copy caption" })).toBeNull();
  expect(screen.getByText("Optional")).toBeTruthy();
  expect(
    screen.getByPlaceholderText(
      "Add a hook, a little context, or a question for your viewers…",
    ),
  ).toBeTruthy();
  expect(
    screen.queryByRole("button", { name: "Publish to Instagram" }),
  ).toBeNull();
  fireEvent.change(screen.getByLabelText("Instagram post caption"), {
    target: { value: "Manual caption" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Copy caption" }));
  await screen.findByText("Caption selected. Use your device’s copy command.");
});

it.each([{ media: false }, { testVoice: true }])(
  "withholds confirmation for an unavailable or testing-only export (%o)",
  async (options) => {
    setup(options);
    await screen.findByRole("heading", { name: "Instagram sharing" });
    expect(
      screen.queryByRole("button", { name: "Publish to Instagram" }),
    ).toBeNull();
    expect(instagramPublishApi.submit).not.toHaveBeenCalled();
  },
);

it("prefills attribution and requires explicit confirmation for a non-commercial Reel", async () => {
  const f = setup({
    testVoice: true,
    allowsNonCommercialTest: true,
    captionSource: "Watch the middle number.",
  });
  vi.mocked(instagramPublishApi.submit).mockResolvedValue(f.job);
  fireEvent.click(
    await screen.findByRole("button", { name: "Publish to Instagram" }),
  );
  const caption = screen.getByLabelText(
    "Instagram post caption",
  ) as HTMLTextAreaElement;
  const publish = screen.getByRole("button", {
    name: "Publish Reel",
    exact: true,
  }) as HTMLButtonElement;
  expect(caption.value.split("\n")[0]).toBe("Narration by elevenlabs.io");
  expect(publish.disabled).toBe(true);
  fireEvent.click(
    screen.getByRole("checkbox", {
      name: /This public Reel is a non-commercial test/,
    }),
  );
  fireEvent.change(caption, { target: { value: "Testing binary search" } });
  expect(publish.disabled).toBe(true);
  fireEvent.change(caption, {
    target: { value: "Testing binary search · elevenlabs.io" },
  });
  fireEvent.click(publish);
  expect(instagramPublishApi.submit).toHaveBeenCalledWith(
    expect.anything(),
    f.projectId,
    f.output._id,
    expect.any(String),
    expect.objectContaining({ nonCommercialTestConfirmed: true }),
  );
});

it("surfaces a definitive rejection and does not submit a fresh attempt until confirmed", async () => {
  const f = instagramPublishFixture();
  setup({
    items: [
      {
        ...f.job,
        status: "failed",
        failure: "container_failed",
        retryable: true,
        canCheck: false,
      },
    ],
  });
  await screen.findByText(/couldn’t process this video/);
  fireEvent.click(
    await screen.findByRole("button", { name: "Publish to Instagram" }),
  );
  expect(screen.getByRole("button", { name: "Publish Reel" })).toBeTruthy();
  expect(instagramPublishApi.submit).not.toHaveBeenCalled();
});

it("can open a saved publication receipt after the MP4 expires", async () => {
  const f = instagramPublishFixture();
  setup({
    media: false,
    items: [
      {
        ...f.job,
        status: "published",
        failure: null,
        canCheck: false,
        receipt: f.receipt,
      },
    ],
  });
  expect(
    (
      await screen.findByRole("link", { name: "View Reel on Instagram" })
    ).getAttribute("href"),
  ).toBe(f.receipt.permalink);
  expect(screen.queryByRole("button", { name: "Publish Reel" })).toBeNull();
});

it("refreshes stale access after the backend rejects a confirmation", async () => {
  const f = setup();
  fireEvent.click(
    await screen.findByRole("button", { name: "Publish to Instagram" }),
  );
  vi.mocked(instagramPublishApi.submit).mockRejectedValue(
    new ApiError(409, "Reconnect and confirm the Instagram account again."),
  );
  vi.mocked(instagramRequest).mockResolvedValue({
    ...f.connection,
    status: "disconnected",
    connection: null,
  });
  fireEvent.click(screen.getByRole("button", { name: "Publish Reel" }));
  await screen.findByRole("button", { name: "Connect Instagram" });
  await screen.findByRole("alert");
  expect(screen.queryByRole("button", { name: "Publish Reel" })).toBeNull();
});

it("shows a temporary publishing outage with a retry instead of treating it as disabled", async () => {
  setup();
  vi.mocked(instagramPublishApi.history).mockRejectedValueOnce(
    new ApiError(503, "Temporary database outage"),
  );
  // The first load is already in flight. Remount to exercise an initial outage.
  cleanup();
  render(
    <InstagramPublish
      output={instagramPublishFixture().output}
      media={instagramPublishFixture().media}
      previewAnchor="exported-video"
      startInReview={false}
    />,
  );
  await screen.findByText("Temporary database outage");
  expect(
    screen.getByRole("button", { name: "Reload publishing status" }),
  ).toBeTruthy();
  expect(instagramPublishApi.submit).not.toHaveBeenCalled();
});
