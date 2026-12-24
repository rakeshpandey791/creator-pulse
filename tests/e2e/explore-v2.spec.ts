import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const niche = "5f4e5c8b-3f7b-4f2a-9b31-000000000001";
const hindi = "6f4e5c8b-3f7b-4f2a-9b31-000000000001";
const english = "6f4e5c8b-3f7b-4f2a-9b31-000000000008";
const platform = "7f4e5c8b-3f7b-4f2a-9b31-000000000001";
const ideas = [
  "सुबह की वॉक की तैयारी",
  "घर में फिटनेस का एक कोना",
  "छोटी आदत, रोज़ की याद",
  "पानी पीना याद रखें",
].map((title, index) => ({
  id: `idea-${index}`,
  title,
  summary: "अपने दर्शकों के साथ एक छोटी, उपयोगी आदत साझा करें।",
  origin: "generated_variant",
  languageId: hindi,
  platformId: platform,
  nicheId: niche,
  score: null,
  coverage: {
    sourceCount: 0,
    signalCount: 0,
    staleSourceCount: 0,
    missingEvidence: true,
    uncertainty: "unavailable",
  },
}));

test("Explore v2 search, filter sheet, progress, save and recovery work on desktop and mobile", async ({
  page,
}, info) => {
  const requests: URL[] = [];
  const errors: string[] = [];
  let failed = false,
    empty = false,
    dismissed = false,
    saved = false;
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() =>
    localStorage.setItem("creatorpulse.accessToken", "explore-test"),
  );
  await page.route("**/v1/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/v1/auth/me")
      return route.fulfill({
        json: { id: "creator", displayName: "QA creator" },
      });
    if (path === "/v1/creator/profile")
      return route.fulfill({
        json: {
          nicheIds: [niche],
          languageIds: [hindi],
          platformIds: [platform],
          profileVersion: 1,
          audience: { description: "Beginners at home" },
        },
      });
    if (path === "/v1/credits") return route.fulfill({ json: { balance: 30 } });
    if (path === "/v1/ideas/search") {
      requests.push(url);
      if (failed)
        return route.fulfill({
          status: 503,
          json: { message: "Temporarily unavailable" },
        });
      return route.fulfill({
        json: {
          items: empty
            ? []
            : ideas
                .filter((i) => !dismissed || i.id !== "idea-0")
                .map((i) => ({ ...i, saved: i.id === "idea-0" && saved })),
          query: url.searchParams.get("q"),
          nextCursor: null,
          previouslyCreated:
            url.searchParams.get("includeCreated") === "true"
              ? [
                  {
                    ideaId: "done",
                    title: "डेस्क से उठकर एक छोटा ब्रेक",
                    stage: "exported",
                    href: "/app/videos/finished",
                    updatedAt: "2026-12-20T12:00:00Z",
                  },
                ]
              : [],
        },
      });
    }
    if (path.endsWith("/actions")) {
      const action = route.request().postDataJSON().action;
      if (action === "save") saved = true;
      if (action === "dismiss") dismissed = true;
      if (action === "restore") dismissed = false;
      return route.fulfill({ json: { action } });
    }
    if (path.endsWith("/save") && route.request().method() === "DELETE") {
      saved = false;
      return route.fulfill({ json: { removed: true } });
    }
    return route.fulfill({ json: {} });
  });
  await page.goto("/app/explore");
  await expect(
    page.getByRole("heading", { name: "Find your next Reel." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Filters & audience" }).click();
  let sheet = page.getByRole("dialog", { name: "Refine your ideas" });
  await expect(sheet.getByLabel("Reel language")).toHaveValue(hindi);
  expect(requests).toHaveLength(0);
  await sheet.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByLabel("Search ideas").fill("home fitness");
  await page.getByLabel("Search ideas").press("Enter");
  await expect(
    page.getByRole("heading", { name: ideas[0].title }),
  ).toBeVisible();
  expect(requests).toHaveLength(1);
  expect(requests[0].searchParams.get("languageId")).toBe(hindi);
  await expect(
    page.getByRole("region", { name: "Previously created" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Filters & audience" }).click();
  sheet = page.getByRole("dialog");
  await sheet.getByLabel("Reel language").selectOption(english);
  expect(requests).toHaveLength(1);
  await expect(sheet).toContainText(
    "Results currently use Fitness · Hindi · Instagram",
  );
  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(accessibility.violations).toEqual([]);
  await sheet.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("button", { name: "Filters & audience" }).click();
  await expect(
    page.getByRole("dialog").getByLabel("Reel language"),
  ).toHaveValue(hindi);
  await page
    .getByRole("dialog")
    .getByLabel("Reel language")
    .selectOption(english);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Apply filters", exact: true })
    .click();
  await expect(page.getByText(/Results for.*English/)).toBeVisible();
  expect(requests.at(-1)?.searchParams.get("languageId")).toBe(english);
  await page
    .getByRole("checkbox", { name: "Show completed", exact: true })
    .check();
  const history = page.getByRole("region", { name: "Previously created" });
  await expect(
    history.getByRole("link", { name: "View Reel" }),
  ).toHaveAttribute("href", "/app/videos/finished");
  await expect(history).not.toContainText("Create script");
  await expect(
    page.getByRole("region", { name: "Explore ideas" }),
  ).not.toContainText("डेस्क से उठकर");
  await page
    .getByRole("button", { name: `Save ${ideas[0].title}`, exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: `Unsave ${ideas[0].title}`, exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel(`More actions for ${ideas[0].title}`).click();
  await page.getByRole("button", { name: "Dismiss idea" }).first().click();
  await expect(page.getByRole("heading", { name: ideas[0].title })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: ideas[0].title }),
  ).toBeVisible();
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
    path: info.outputPath("explore-v2.png"),
    fullPage: true,
  });
  await page.reload();
  await expect(page.getByLabel("Search ideas")).toHaveValue("home fitness");
  await expect(page.getByText(/Results for.*English/)).toBeVisible();
  await expect(
    page.getByRole("checkbox", { name: "Show completed", exact: true }),
  ).toBeChecked();
  failed = true;
  await page
    .getByRole("button", { name: "Find new angles", exact: true })
    .click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Couldn’t find ideas" }),
  ).toContainText("Couldn’t find ideas right now.");
  await expect(
    page.getByText("No new ideas for this search", { exact: true }),
  ).toHaveCount(0);
  failed = false;
  empty = true;
  await page.getByRole("button", { name: "Retry search" }).click();
  await expect(
    page.getByRole("heading", {
      name: "No new ideas for this search",
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.getByLabel("Search ideas")).toHaveValue("home fitness");
  expect(errors).toEqual([]);
});
