// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import ExplorePage from "../apps/web/app/app/explore/page";
import { discoveryApi } from "../apps/web/lib/api";

vi.mock("../apps/web/lib/api", () => ({
  discoveryApi: { search: vi.fn() },
  getAccessToken: () => "test-token",
}));

vi.mock("../apps/web/components/discovery-ui", () => ({
  DiscoveryShell: ({ children }: { children: ReactNode }) => <>{children}</>,
  IdeaCardView: ({ idea }: { idea: { title: string } }) => (
    <h2>{idea.title}</h2>
  ),
  EmptyDiscovery: ({ title }: { title: string }) => <p>{title}</p>,
  LoadingFeed: () => <p>Loading ideas</p>,
}));

afterEach(() => cleanup());

it("keeps the active search results when the initial browse finishes later", async () => {
  type SearchResponse = Awaited<ReturnType<typeof discoveryApi.search>>;
  let finishBrowse!: (result: SearchResponse) => void;
  const browse = new Promise<SearchResponse>((resolve) => {
    finishBrowse = resolve;
  });
  const result = (title: string, query: string): SearchResponse => ({
    items: [
      {
        id: title,
        title,
        summary: title,
        languageId: "hi",
        platformId: "instagram",
        nicheId: "fitness",
        coverage: {
          sourceCount: 0,
          signalCount: 0,
          staleSourceCount: 0,
          missingEvidence: true,
          uncertainty: "unavailable",
        },
        score: null,
      },
    ],
    nextCursor: null,
    query,
  });
  vi.mocked(discoveryApi.search)
    .mockReturnValueOnce(browse)
    .mockResolvedValueOnce(
      result("Binary search on a sorted array", "binary search in DSA"),
    );

  render(<ExplorePage />);
  fireEvent.change(screen.getByLabelText("Search ideas"), {
    target: { value: "binary search in DSA" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Search" }));

  await screen.findByRole("heading", {
    name: "Binary search on a sorted array",
  });
  await act(async () =>
    finishBrowse(result("The 2-Minute Calendar Audit", "")),
  );
  expect(
    screen.queryByRole("heading", { name: "The 2-Minute Calendar Audit" }),
  ).toBeNull();
  expect(
    screen.getByRole("heading", { name: "Binary search on a sorted array" }),
  ).toBeTruthy();
});
