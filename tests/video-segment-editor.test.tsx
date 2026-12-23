// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { VideoProject } from "@creator-pulse/contracts";
import {
  SegmentEditor,
  type EditorTab,
} from "../apps/web/components/video/segment-editor";
import { renderFixture } from "./fixtures/vid03";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function Editor({
  tab = "captions",
  onReplay = vi.fn(),
}: {
  tab?: EditorTab;
  onReplay?: (start: number, end: number) => void;
}) {
  const [project, setProject] = useState<VideoProject>(() => ({
    ...renderFixture().manifest.project,
    captions: [
      { id: "caption-one", start: 0, end: 5, text: "The first spoken line." },
      { id: "caption-two", start: 5, end: 10, text: "The second spoken line." },
    ],
  }));
  const [selected, setSelected] = useState<string>();
  return (
    <SegmentEditor
      project={project}
      tab={tab}
      selectedId={selected}
      time={6}
      duration={30}
      disabled={false}
      onSelect={(id) => setSelected(id)}
      onReplay={onReplay}
      onChange={(update) => setProject(update)}
      onError={vi.fn()}
    />
  );
}

it("selects and edits one caption, splits it and replays the selected boundaries", async () => {
  const user = userEvent.setup(),
    onReplay = vi.fn();
  render(<Editor onReplay={onReplay} />);
  expect(screen.getAllByRole("textbox")).toHaveLength(1);
  await user.click(screen.getByRole("button", { name: /^Caption 2/ }));
  const text = screen.getByRole("textbox", { name: "Words for caption 2" });
  await user.clear(text);
  await user.type(text, "This edited line stays selected.");
  await user.click(screen.getByRole("button", { name: "Replay selection" }));
  expect(onReplay).toHaveBeenLastCalledWith(5, 10);
  await user.click(screen.getByRole("button", { name: "Split caption" }));
  expect(screen.getAllByRole("button", { name: /^Caption \d/ })).toHaveLength(
    3,
  );
  expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe(
    "This edited line",
  );
});

it("reveals timing on demand and explains overlapping caption boundaries inline", async () => {
  const user = userEvent.setup();
  render(<Editor />);
  expect(document.querySelector("details")?.open).toBe(false);
  await user.click(screen.getByText("Adjust timing"));
  fireEvent.change(screen.getByLabelText("End (seconds)"), {
    target: { value: "6" },
  });
  expect(screen.getByRole("alert").textContent).toContain(
    "without overlapping",
  );
  expect(
    screen.getByLabelText("End (seconds)").getAttribute("aria-invalid"),
  ).toBe("true");
});

it("places the mobile editor directly after the selected row with one copy of each control", async () => {
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  const user = userEvent.setup();
  render(<Editor />);
  await user.click(screen.getByRole("button", { name: /^Caption 2/ }));
  expect(screen.getAllByRole("textbox")).toHaveLength(1);
  const selected = screen.getByRole("button", { name: /^Caption 2/ });
  expect(selected.parentElement?.querySelector("textarea")).toBe(
    screen.getByRole("textbox"),
  );
});

it("renders saved scene thumbnails and editable heading independently of narration", async () => {
  const user = userEvent.setup();
  render(<Editor tab="scenes" />);
  expect(
    document.querySelector(".video-scene-thumbnail")?.getAttribute("src"),
  ).toMatch(/^data:image\/svg\+xml/);
  const heading = screen.getByRole("textbox", { name: "Scene 1 heading" });
  await user.clear(heading);
  await user.type(heading, "A clearer heading");
  expect((heading as HTMLInputElement).value).toBe("A clearer heading");
  expect(
    screen.getByText("The first spoken line. The second spoken line."),
  ).toBeTruthy();
});
