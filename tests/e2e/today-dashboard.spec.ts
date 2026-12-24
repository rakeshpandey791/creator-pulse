import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const idea = {
  id: "fresh",
  title: "पार्क की सैर में तीन छोटे पल",
  summary: "Share three small observations.",
  starter: true,
  saved: true,
  score: null,
  nicheId: "5f4e5c8b-3f7b-4f2a-9b31-000000000001",
  languageId: "6f4e5c8b-3f7b-4f2a-9b31-000000000001",
  platformId: "7f4e5c8b-3f7b-4f2a-9b31-000000000001",
  coverage: { sourceCount: 0 },
};

test("Today resumes work, separates completed Reels and handles dismissal, empty and error states", async ({
  page,
}, testInfo) => {
  let failed = false,
    empty = false,
    dismissed = false;
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() =>
    localStorage.setItem("creatorpulse.accessToken", "today-test"),
  );
  await page.route("**/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/v1/auth/me")
      return route.fulfill({
        json: { id: "creator", displayName: "Rakesh Pandey" },
      });
    if (path === "/v1/creator/profile")
      return route.fulfill({
        json: {
          nicheIds: [idea.nicheId],
          languageIds: [idea.languageId],
          platformIds: [idea.platformId],
          profileVersion: 1,
          audience: { description: "Creators" },
        },
      });
    if (path === "/v1/feed/daily") {
      if (failed)
        return route.fulfill({ status: 503, json: { message: "Unavailable" } });
      return route.fulfill({
        json: {
          items: empty || dismissed ? [] : [idea],
          nextCursor: null,
          fallback: { kind: "none", message: null },
          profileVersion: 1,
          rankingVersion: "v1",
          continueCreating: empty
            ? []
            : [
                {
                  ideaId: "draft",
                  title: "सुबह की वॉक के तीन पल",
                  stage: "script_ready",
                  href: "/app/ideas/draft/script",
                },
                {
                  ideaId: "editing",
                  title: "घर में मूवमेंट के लिए छोटा कोना",
                  stage: "editing",
                  href: "/app/videos/existing-project",
                },
              ],
          recentlyCompleted: [
            {
              ideaId: "completed",
              title: "डेस्क से उठकर एक छोटा ब्रेक",
              stage: "exported",
              href: "/app/videos/completed",
            },
          ],
        },
      });
    }
    if (path.endsWith("/actions")) {
      const body = route.request().postDataJSON();
      dismissed = body.action === "dismiss";
      return route.fulfill({ json: { ideaId: "fresh", action: body.action } });
    }
    return route.fulfill({ json: { balance: 30 } });
  });
  await page.goto("/app");
  await expect(
    page.getByRole("heading", { name: "Today", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Continue editing", exact: true }),
  ).toHaveAttribute("href", "/app/videos/existing-project");
  await expect(
    page.getByRole("link", { name: "Make video", exact: true }),
  ).toHaveAttribute("href", "/app/ideas/draft/script");
  const fresh = page.getByRole("region", { name: "Fresh ideas for you" });
  await expect(fresh).not.toContainText("डेस्क से उठकर");
  await expect(
    page.getByRole("region", { name: "Recently completed" }),
  ).toContainText("Reel exported");
  await expect(
    fresh.getByRole("button", { name: "Saved", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("today.png"),
    fullPage: true,
  });
  await fresh.getByLabel(`More actions for ${idea.title}`).click();
  await fresh.getByRole("button", { name: "Dismiss idea" }).click();
  await expect(
    fresh.getByRole("heading", { name: "All caught up" }),
  ).toBeVisible();
  await fresh.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(
    fresh.getByRole("link", { name: "Create script", exact: true }),
  ).toBeVisible();
  empty = true;
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Continue creating", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "All caught up" }),
  ).toBeVisible();
  failed = true;
  await page.reload();
  await expect(
    page.getByRole("alert").filter({ hasText: "couldn’t load" }),
  ).toContainText("couldn’t load");
  await expect(
    page.getByRole("heading", { name: "All caught up" }),
  ).toHaveCount(0);
  failed = false;
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "All caught up" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
