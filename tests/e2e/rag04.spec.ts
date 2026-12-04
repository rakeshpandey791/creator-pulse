import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import {
  evaporation,
  originalScript,
  ragIdea,
  ragOperation,
  rainfall,
  reviewedUrl,
  unresolved,
} from "../fixtures/rag04";

if (process.env.RAG04_CHROME) test.use({ channel: "chrome" });
test.setTimeout(60_000);

async function mockApi(page: Page, failFirst = false) {
  const operation = ragOperation();
  const creates = { count: 0 };
  await page.addInitScript(() => {
    localStorage.setItem("creatorpulse.accessToken", "rag04-test");
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text: string) =>
          sessionStorage.setItem("rag04-copy", text),
      },
    });
  });
  const videoApprovals: Array<{ content: string; generationId: string }> = [];
  await page.route("**/v1/**", async (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const path = pathname.replace("/v1/", "");
    const respond = (json: unknown, status = 200) =>
      route.fulfill({ json, status });
    if (path === "ideas/search")
      return respond({ items: [ragIdea], nextCursor: null, query: null });
    if (path === `ideas/${ragIdea.id}`) return respond(ragIdea);
    if (path === "auth/me")
      return respond({ id: "creator-rag04", displayName: "Creator" });
    if (path === "creator/profile")
      return respond({
        nicheIds: [ragIdea.nicheId],
        audience: { description: "Students" },
      });
    if (path === `ideas/${ragIdea.id}/generations/latest`)
      return respond({
        operation: creates.count && !failFirst ? operation : null,
      });
    if (
      path === `ideas/${ragIdea.id}/generations` &&
      request.method() === "POST"
    ) {
      creates.count += 1;
      return respond(
        {
          ...operation,
          status: "queued",
          operationId:
            failFirst || creates.count > 1
              ? "failed-run"
              : operation.operationId,
          assets: undefined,
          pilotGrounding: undefined,
        },
        201,
      );
    }
    if (path === `operations/${operation.operationId}`)
      return respond(operation);
    if (path === "operations/failed-run")
      return respond({
        ...operation,
        operationId: "failed-run",
        status: "failed",
        assets: undefined,
        pilotGrounding: undefined,
        error: {
          code: "PILOT_EVIDENCE_UNAVAILABLE",
          message: "Checked sources are unavailable for this draft.",
          retryable: true,
        },
      });
    if (path === "video/script-revisions") {
      videoApprovals.push(request.postDataJSON());
      return respond({ message: "QA captured the video handoff." }, 422);
    }
    if (path === "credits") return respond({ balance: 9 });
    return respond({ message: "Optional test endpoint unavailable." }, 404);
  });
  return { videoApprovals };
}

async function generateFromExplore(page: Page) {
  await page.goto("/app/explore");
  await page.getByLabel("Search ideas").fill("जल चक्र");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.getByRole("button", { name: "Draft", exact: true }).click();
  await page.getByRole("button", { name: "Use this idea" }).click();
  await page.locator("textarea").fill("पानी कहाँ जाता है, यह समझाना है।");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Create my script" }).click();
}

test("reviews sources from Explore, restores focus, and keeps edited and unresolved text distinct", async ({
  page,
  isMobile,
}, testInfo) => {
  const { videoApprovals } = await mockApi(page);
  await generateFromExplore(page);

  const editor = page.getByLabel("Editable script");
  await expect(editor).toHaveValue(originalScript);
  const edited = originalScript.replace(
    evaporation,
    "यह दावा मैंने बदल दिया है।",
  );
  await editor.fill(edited);
  const claims = page.getByRole("list", { name: "Script claims" });
  const editedClaim = claims
    .getByRole("listitem")
    .filter({ hasText: evaporation });
  const missingClaim = claims
    .getByRole("listitem")
    .filter({ hasText: rainfall });
  await expect(editedClaim).toContainText("Needs recheck");
  await expect(missingClaim).toContainText("Source unavailable");
  const trigger = editedClaim.getByRole("button", {
    name: "Review original source",
  });
  await trigger.focus();
  const scroll = await page.evaluate(() => window.scrollY);
  await trigger.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Claim source" });
  await expect(
    dialog.getByRole("heading", { name: "Evaporation and the Water Cycle" }),
  ).toBeVisible();
  await expect(dialog.getByText("Jun 8, 2019")).toBeVisible();
  await expect(dialog.getByText("Global")).toBeVisible();
  await expect(
    dialog.getByRole("link", { name: /Open source/ }),
  ).toHaveAttribute("href", reviewedUrl);
  await expect(
    dialog.getByRole("button", { name: "Close panel" }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("link", { name: /Open source/ })).toBeFocused();
  const layout = await dialog.evaluate((element) => {
    const box = element.getBoundingClientRect();
    return {
      x: box.x,
      right: box.right,
      bottom: box.bottom,
      width: box.width,
      viewportWidth: innerWidth,
      viewportHeight: innerHeight,
    };
  });
  expect(Math.abs(layout.right - layout.viewportWidth)).toBeLessThan(2);
  expect(Math.abs(layout.bottom - layout.viewportHeight)).toBeLessThan(2);
  if (isMobile) expect(layout.x).toBeLessThan(2);
  else expect(layout.width).toBeLessThan(layout.viewportWidth / 2);
  const a11y = await new AxeBuilder({ page }).include(".ui-drawer").analyze();
  expect(a11y.violations).toEqual([]);
  if (process.env.RAG04_CHROME)
    await page.screenshot({
      path: testInfo.outputPath("claim-source.png"),
    });
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  expect(await page.evaluate(() => window.scrollY)).toBe(scroll);
  await expect(editor).toHaveValue(edited);

  await missingClaim.getByRole("button", { name: "Check source" }).click();
  await expect(dialog.getByText("Source link unavailable.")).toBeVisible();
  await expect(dialog.getByRole("link")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Close panel" }).click();
  await page.getByRole("button", { name: "Save my draft" }).click();
  await page.getByRole("button", { name: /Regenerate/ }).click();
  await page
    .getByRole("dialog", { name: "Confirm regeneration" })
    .getByRole("button", { name: "Continue" })
    .click();
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "Checked sources are unavailable for this draft." }),
  ).toBeVisible();
  await expect(editor).toHaveValue(edited);
  await expect(editedClaim).toContainText("Needs recheck");
  await page.reload();
  await expect(editor).toHaveValue(edited);
  await expect(editedClaim).toContainText("Needs recheck");
  await expect(page.getByText(unresolved)).toBeVisible();
  await page.getByRole("button", { name: /Copy script/ }).click();
  const copied = await page.evaluate(() =>
    sessionStorage.getItem("rag04-copy"),
  );
  expect(copied).toContain(edited);
  expect(copied).not.toContain(unresolved);

  await page.getByRole("button", { name: "Create video" }).click();
  await page.getByRole("checkbox", { name: /I reviewed this script/ }).check();
  await page.getByRole("button", { name: /Add my voice/ }).click();
  await expect.poll(() => videoApprovals.length).toBe(1);
  expect(videoApprovals[0]).toMatchObject({
    generationId: ragOperation().operationId,
  });
  expect(videoApprovals[0]?.content).toContain(edited);
  expect(videoApprovals[0]?.content).not.toContain(unresolved);
});

test("offers a usable draft when source checking fails before the first script", async ({
  page,
}) => {
  await mockApi(page, true);
  await generateFromExplore(page);
  await page.getByRole("button", { name: "Write my own draft" }).click();
  await expect(
    page.getByText("Sources unavailable", { exact: true }),
  ).toBeVisible();
  const editor = page.getByRole("textbox", { name: "Editable script" });
  await editor.fill("मेरा अपना मसौदा।");
  await page.getByRole("button", { name: "Save my draft" }).click();
  await page.reload();
  await expect(editor).toHaveValue("मेरा अपना मसौदा।");
  await page.getByRole("button", { name: /Copy script/ }).click();
  expect(await page.evaluate(() => sessionStorage.getItem("rag04-copy"))).toBe(
    "मेरा अपना मसौदा।",
  );
});
