import { expect, test } from "@playwright/test";

test("Explore waits for a topic and sends the selected search preferences", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("creatorpulse.accessToken", "qlt02-access"),
  );
  let searches = 0;
  await page.route("**/v1/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/v1/auth/me")
      return route.fulfill({ json: { id: "creator", displayName: "Creator" } });
    if (url.pathname === "/v1/creator/profile")
      return route.fulfill({
        json: {
          profileVersion: 1,
          nicheIds: ["5f4e5c8b-3f7b-4f2a-9b31-000000000004"],
          languageIds: ["6f4e5c8b-3f7b-4f2a-9b31-000000000002"],
          platformIds: ["7f4e5c8b-3f7b-4f2a-9b31-000000000001"],
          audience: { description: "Students" },
        },
      });
    if (url.pathname === "/v1/ideas/search") {
      searches++;
      expect(url.searchParams.get("q")).toBe("binary search in DSA");
      expect(url.searchParams.get("nicheId")).toBe(
        "5f4e5c8b-3f7b-4f2a-9b31-000000000004",
      );
      return route.fulfill({
        json: { items: [], nextCursor: null, query: "binary search in DSA" },
      });
    }
    return route.fulfill({ json: null });
  });
  await page.goto("/app/explore");
  await expect(
    page.getByRole("button", { name: "Filters & audience" }),
  ).toBeVisible();
  expect(searches).toBe(0);
  await page.getByLabel("Search ideas").fill("binary search in DSA");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByText("No new ideas for this search")).toBeVisible();
  expect(searches).toBe(1);
});
