import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const homepage = process.env.HOMEPAGE_TEST_URL || "/";
test.setTimeout(120_000);

test("creator showcase works across categories, playback, seeking and gallery navigation", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(homepage);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Turn your idea into a Reel.",
  );
  await expect(
    page.getByRole("link", { name: "Create your first Reel" }),
  ).toHaveAttribute("href", "/signup");
  const showcase = page.locator("#creator-showcase");
  const selectedFrame = showcase.locator("figure").first();
  const slider = page.getByRole("slider", {
    name: "Example playback position",
  });
  const examples = [
    ["Food", "Bihar litti chokha", "आटे में सत्तू", "चोखे के साथ"],
    ["Fitness", "A small movement break", "Kaafi der", "Thoda chalo"],
    ["Money", "Your month at a glance", "everyday expenses", "spending goes"],
    ["Learning", "How rain forms", "water on Earth", "fall as rain"],
    ["Work", "One task at a time", "busy day", "then move on"],
    ["Lifestyle", "A moment worth sharing", "cup of chai", "worth remembering"],
  ];
  for (const [category, title, start, finish] of examples) {
    await showcase.getByRole("button", { name: category, exact: true }).click();
    await expect(selectedFrame.getByRole("heading")).toHaveText(title);
    await expect(selectedFrame).toContainText(start);
    const firstArt = await selectedFrame.locator("svg").innerHTML();
    await slider.focus();
    await page.keyboard.press("End");
    await expect(slider).toHaveValue("12");
    await expect(selectedFrame).toContainText(finish);
    expect(await selectedFrame.locator("svg").innerHTML()).not.toBe(firstArt);
    await page
      .getByRole("button", { name: "Replay examples", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Pause examples", exact: true }),
    ).toBeVisible();
    await expect
      .poll(async () => Number(await slider.inputValue()))
      .toBeGreaterThan(0.1);
    await page
      .getByRole("button", { name: "Pause examples", exact: true })
      .click();
    const paused = await slider.inputValue();
    await page.waitForTimeout(150);
    expect(await slider.inputValue()).toBe(paused);
  }
  await page
    .getByRole("button", {
      name: "Preview Food: Bihar litti chokha",
      exact: true,
    })
    .click();
  await expect(
    showcase.getByRole("button", { name: "Food", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(slider).toHaveValue("0");
  await expect(showcase.getByRole("heading", { level: 2 })).toBeFocused();
  await page
    .getByRole("button", { name: "Play examples", exact: true })
    .click();
  await page.locator("footer").scrollIntoViewIfNeeded();
  await expect(
    page.getByRole("button", { name: "Play examples", exact: true }),
  ).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("homepage stays usable at narrow widths, with reduced motion and without JavaScript", async ({
  page,
  browser,
  baseURL,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(homepage);
  await expect(
    page.getByRole("button", { name: "Play examples", exact: true }),
  ).toBeVisible();
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(result.violations).toEqual([]);
  for (const width of [320, 375, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    for (const category of [
      "Food",
      "Fitness",
      "Money",
      "Learning",
      "Work",
      "Lifestyle",
    ]) {
      const rect = await page
        .locator("#creator-showcase")
        .getByRole("button", { name: category, exact: true })
        .boundingBox();
      expect(rect?.height).toBeGreaterThanOrEqual(44);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByText("Can I use my own voice?", { exact: true }).click();
  await expect(
    page.getByText("You can record or upload narration.", { exact: false }),
  ).toBeVisible();
  const context = await browser.newContext({ javaScriptEnabled: false });
  const staticPage = await context.newPage();
  await staticPage.goto(new URL(homepage, baseURL).href);
  await expect(
    staticPage.getByRole("link", { name: "Create your first Reel" }),
  ).toBeVisible();
  await expect(
    staticPage.getByRole("heading", { name: "Find an example like your idea" }),
  ).toBeVisible();
  await context.close();
});
