import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { videoWorkspaceFixture } from "../fixtures/vid06";

test.setTimeout(120_000);

test("VID-06 recorded-audio file → review/edit → export/download, resume and mobile layout", async ({
  page,
}, testInfo) => {
  const f = videoWorkspaceFixture(),
    state = f.workspace;
  let uploads = 0,
    exports = 0;
  const png = await readFile("tests/fixtures/vid06-preview.png");
  await page.addInitScript(() => {
    localStorage.setItem("creatorpulse.accessToken", "vid06-e2e");
  });
  await page.route("**/v1/**", async (route) => {
    const url = new URL(route.request().url()),
      path = url.pathname,
      method = route.request().method();
    const json = (body: unknown, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(body),
      });
    if (path.endsWith("/auth/me"))
      return json({
        id: state.project.creatorId,
        displayName: "Creator",
        email: "creator@example.test",
      });
    if (path.endsWith("/creator/profile"))
      return json({
        nicheIds: [],
        languageIds: ["hi"],
        platformIds: ["youtube"],
      });
    if (path.endsWith("/credits")) return json({ balance: 12 });
    if (path.endsWith("/video/allowance"))
      return json({
        period: "2026-11",
        limit: 3,
        used: exports,
        reserved: 0,
        available: 3 - exports,
        resetsAt: "2026-12-01T00:00:00.000Z",
      });
    if (path.endsWith("/workspace")) return json(state);
    if (path.endsWith("/narration-jobs")) {
      uploads++;
      state.jobs = [
        { ...f.ready, status: "queued", output: undefined, draft: undefined },
      ];
      return json(state.jobs[0], 201);
    }
    if (/\/jobs\/[^/]+$/u.test(path)) {
      if (state.jobs[0].kind === "narration") {
        state.jobs = [f.ready];
        return json(f.ready);
      }
      const output = {
        ...f.ready.output!,
        _id: "aadade06-0000-4000-8000-000000000001",
        kind: "export" as const,
        mimeType: "video/mp4" as const,
        expiresAt: "2099-11-21T00:00:00.000Z",
      };
      state.jobs = [{ ...state.jobs[0], status: "succeeded", output }];
      state.exportMedia = [output];
      state.exports[0].status = "succeeded";
      state.exports[0].outputMediaId = output._id;
      return json(state.jobs[0]);
    }
    if (path.endsWith(`/projects/${state.project._id}`) && method === "PATCH") {
      const body = route.request().postDataJSON();
      state.project = {
        ...state.project,
        ...body,
        revision: state.project.revision + 1,
      };
      state.narration = f.ready.output!;
      return json(state.project);
    }
    if (path.endsWith("/preview"))
      return route.fulfill({ contentType: "image/png", body: png });
    if (path.endsWith("/download"))
      return route.fulfill({
        contentType: path.includes("/media/") ? "audio/wav" : "video/mp4",
        body: path.includes("/media/")
          ? f.bytes
          : Buffer.from("mock-download-transport"),
      });
    if (path.endsWith("/exports") && method === "POST") {
      const id = randomUUID();
      const output = {
        _id: id,
        schemaVersion: 1 as const,
        creatorId: state.project.creatorId,
        projectId: state.project._id,
        projectRevision: state.project.revision,
        idempotencyKey: "browser-export",
        manifestHash: "0".repeat(64),
        status: "prepared" as const,
        outputMediaId: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      state.exports = [output];
      return json(
        {
          ...output,
          manifest: {
            project: state.project,
            narration: f.ready.output!,
            width: 720,
            height: 1280,
            fps: 30,
          },
        },
        201,
      );
    }
    if (path.endsWith("/start")) {
      exports++;
      state.jobs = [
        {
          ...f.ready,
          _id: randomUUID(),
          kind: "export",
          status: "queued",
          output: undefined,
          draft: undefined,
        },
      ];
      return json(state.jobs[0], 201);
    }
    if (path.endsWith("/video/projects"))
      return json({ items: [state], nextCursor: null });
    if (path.endsWith("/library")) return json({ items: [], nextCursor: null });
    return json({ message: "Unexpected test route" }, 404);
  });
  await page.goto(`/app/videos/${state.project._id}`);
  await page.getByRole("button", { name: "Upload audio" }).click();
  await page.getByLabel("Choose your recording").setInputFiles({
    name: "voice.wav",
    mimeType: "audio/wav",
    buffer: f.bytes,
  });
  expect(uploads).toBe(0);
  await page.getByRole("button", { name: /Use this recording/ }).dblclick();
  await page
    .getByRole("button", { name: /Review recording & captions/ })
    .click();
  await page.getByLabel("Words for caption 1").fill("अपनी पढ़ाई पर ध्यान दें।");
  await expect(page.getByLabel(/I listened and checked/)).toBeEnabled();
  await expect(
    page.getByRole("img", { name: /Diagram preview/ }),
  ).toBeVisible();
  await expect(
    page.locator('textarea[aria-label^="Words for caption"]'),
  ).toHaveCount(1);
  const secondCaption = page.getByRole("button", { name: /^Caption 2 / });
  await secondCaption.click();
  await expect(page.getByLabel("Words for caption 2")).toBeVisible();
  await page
    .getByRole("button", { name: "Replay selection", exact: true })
    .click();
  const narration = page.getByLabel("Play your narration");
  await expect
    .poll(() => narration.evaluate((audio: HTMLAudioElement) => audio.paused))
    .toBe(false);
  await narration.evaluate((audio: HTMLAudioElement) => {
    audio.currentTime = 11.95;
  });
  await expect
    .poll(() => narration.evaluate((audio: HTMLAudioElement) => audio.paused))
    .toBe(true);
  await page.getByRole("button", { name: /^Caption 1 / }).click();
  await expect(page.locator(".video-device img").first()).toBeVisible();
  await page.screenshot({
    path: `/private/tmp/rr-editor-release/${testInfo.project.name}-captions.png`,
    fullPage: true,
  });
  await page.getByRole("tab", { name: "Scenes & diagrams" }).click();
  await expect(page.getByLabel("Scene 1 heading")).toBeVisible();
  await page.getByLabel("Scene 1 heading").fill("Updated scene heading");
  await expect(page.getByRole("button", { name: /^Scene 1 / })).toContainText(
    "Updated scene heading",
  );
  await expect(
    page.getByText("All edits saved", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".video-device img").first()).toBeVisible();
  await page.screenshot({
    path: `/private/tmp/rr-editor-release/${testInfo.project.name}-scenes.png`,
    fullPage: true,
  });
  const sceneAccessibility = await new AxeBuilder({ page }).analyze();
  expect(sceneAccessibility.violations).toEqual([]);
  await page.getByRole("tab", { name: /^Captions/ }).click();
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);
  // First baseline creation/review must happen in the authorized browser QA window.
  if (process.env.VIDEO_FUNCTIONAL_ONLY !== "1")
    await expect(page).toHaveScreenshot("vid06-caption-editor.png", {
      fullPage: true,
      animations: "disabled",
    });
  await page.getByText(/^Continue to export/).click();
  await page.getByLabel(/I listened and checked/).check();
  await page.getByRole("button", { name: /^Export video/ }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download video (MP4)" }).click();
  expect((await download).suggestedFilename()).toBe("reelrahi-video.mp4");
  expect(uploads).toBe(1);
  expect(exports).toBe(1);
  await page.goto("/app/library");
  await page.getByRole("link", { name: "Open video" }).click();
  await expect(
    page.getByRole("button", { name: "Download video (MP4)" }),
  ).toBeEnabled();
  expect(exports).toBe(1);
});
