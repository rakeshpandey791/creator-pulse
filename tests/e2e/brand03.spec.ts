import { expect, test } from "@playwright/test";

test.setTimeout(90_000);

test("shows ReelRahi on the first-visit pages and keeps existing sessions", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("creatorpulse.accessToken", "existing-session"),
  );
  await page.route("**/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/v1/auth/me")
      return route.fulfill({ json: { id: "creator", displayName: "Creator" } });
    if (path === "/v1/creator/profile")
      return route.fulfill({
        json: {
          profileVersion: 1,
          nicheIds: [],
          languageIds: [],
          platformIds: [],
          audience: { description: "" },
        },
      });
    if (path === "/v1/feed/daily")
      return route.fulfill({
        json: {
          items: [],
          nextCursor: null,
          profileVersion: 1,
          fallback: { kind: "profile_required", message: null },
        },
      });
    return route.fulfill({ json: null });
  });
  for (const path of [
    "/",
    "/login",
    "/signup",
    "/recover",
    "/reset-password",
    "/onboarding",
    "/app",
  ]) {
    await page.goto(path);
    await expect(
      page.getByRole("link", { name: "ReelRahi", exact: true }),
    ).toBeVisible();
    await expect(page).toHaveTitle(/ReelRahi/);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  expect(
    await page.evaluate(() => localStorage.getItem("creatorpulse.accessToken")),
  ).toBe("existing-session");
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute(
    "href",
    /icon\.svg/,
  );
});
