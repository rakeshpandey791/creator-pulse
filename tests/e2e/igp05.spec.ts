import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { instagramExportPath } from "@creator-pulse/contracts";
import { instagramPublishFixture } from "../fixtures/igp05";

test("Library → connect → same export review → saved status and Reel receipt", async ({
  page,
  context,
}) => {
  const f = instagramPublishFixture();
  const exportPath = instagramExportPath(f.projectId, f.output._id);
  let connected = false;
  let published = false;
  let posts = 0;
  let checks = 0;
  let returnPath = "";
  const downloads: string[] = [];

  await page.addInitScript(() => {
    localStorage.setItem("creatorpulse.accessToken", "igp05-browser-fixture");
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (value: string) =>
          sessionStorage.setItem("copied-caption", value),
      },
    });
  });
  await context.route("https://www.facebook.com/dialog/oauth?**", (route) =>
    route.fulfill({
      status: 302,
      headers: {
        location:
          "http://127.0.0.1:3100/instagram/callback?state=fixture&code=fixture",
      },
    }),
  );
  await context.route(f.receipt.permalink, (route) =>
    route.fulfill({ body: "Published Reel fixture" }),
  );
  await page.route("**/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    const json = (body: unknown, status = 200) =>
      route.fulfill({ status, json: body });
    if (path.endsWith("/auth/me"))
      return json({
        id: f.workspace.project.creatorId,
        displayName: "Creator",
        email: "fixture@example.test",
      });
    if (path.endsWith("/creator/profile"))
      return json({
        nicheIds: [],
        languageIds: ["hi"],
        platformIds: ["youtube"],
      });
    if (path.endsWith("/credits")) return json({ balance: 12 });
    if (path.endsWith("/workspace")) return json(f.workspace);
    if (path.endsWith("/video/projects"))
      return json({ items: [f.workspace], nextCursor: null });
    if (path.endsWith("/library")) return json({ items: [], nextCursor: null });
    if (path.endsWith("/video/allowance"))
      return json({ limit: 3, available: 1 });
    if (path.endsWith("/access")) return json({ kind: "local" });
    if (path.endsWith("/download")) {
      downloads.push(path);
      return route.fulfill({
        contentType: "video/mp4",
        body: Buffer.from("fixture MP4 transport"),
      });
    }
    if (path.endsWith("/instagram/connect")) {
      returnPath = route.request().postDataJSON().returnPath;
      return json({
        authorizationUrl: "https://www.facebook.com/dialog/oauth?state=fixture",
      });
    }
    if (path.endsWith("/instagram/complete")) {
      connected = true;
      // A newer export was completed while the creator was away.
      const newMedia = {
        ...f.media,
        _id: randomUUID(),
        sha256: "c".repeat(64),
      };
      f.workspace.exportMedia.unshift(newMedia);
      f.workspace.exports.unshift({
        ...f.output,
        _id: randomUUID(),
        outputMediaId: newMedia._id,
      });
      return json({ returnPath, cancelled: false });
    }
    if (path.endsWith("/integrations/instagram"))
      return json(
        connected
          ? f.connection
          : { ...f.connection, status: "disconnected", connection: null },
      );
    const receipt = {
      ...f.job,
      status: "published",
      failure: null,
      canCheck: false,
      receipt: f.receipt,
    };
    if (path.endsWith(`/instagram-publishes/${f.job.id}/check`)) {
      checks++;
      published = true;
      return json(receipt, 202);
    }
    if (path.endsWith("/instagram-publishes")) {
      if (!path.includes(f.output._id))
        return json({ enabled: true, items: [] });
      if (method === "GET")
        return json({
          enabled: true,
          items: posts ? [published ? receipt : f.job] : [],
        });
      posts++;
      expect(route.request().headers()["idempotency-key"]).toBeTruthy();
      expect(route.request().postDataJSON()).toEqual({
        confirmed: true,
        connectionId: f.connection.connection.id,
        sourceSha256: f.media.sha256,
        caption: f.job.caption,
        shareToFeed: true,
      });
      return json(f.job, 202);
    }
    return json({ message: "Unknown fixture route" }, 404);
  });

  await page.goto("/app/library");
  await page.getByRole("link", { name: "Instagram sharing" }).click();
  await expect(page).toHaveURL(new RegExp(f.output._id));
  const exportUrl = page.url();
  await page.getByRole("button", { name: "Connect Instagram" }).click();
  await expect(page).toHaveURL(exportUrl, { timeout: 20_000 });
  await expect(
    page.getByRole("button", { name: "Publish Reel", exact: true }),
  ).toBeVisible();
  expect(returnPath).toBe(exportPath);
  await expect(page.getByText("@fixture_creator")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Review the exact exported video" }),
  ).toHaveAttribute("href", "#exported-video");

  await page.getByRole("button", { name: "Cancel review" }).press("Enter");
  expect(posts).toBe(0);
  await page
    .getByRole("button", { name: "Publish to Instagram" })
    .press("Enter");
  await page.getByLabel("Instagram post caption").fill(f.job.caption);
  await page.getByRole("button", { name: "Copy caption" }).click();
  await expect(page.getByText("Caption copied.")).toBeVisible();
  expect(
    await page.evaluate(() => sessionStorage.getItem("copied-caption")),
  ).toBe(f.job.caption);
  await page.getByLabel("Also share to the profile feed").check();
  expect(
    (await new AxeBuilder({ page }).include(".instagram-publish").analyze())
      .violations,
  ).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Publish Reel", exact: true }).click();
  await expect(
    page.getByText("Checking Instagram", { exact: true }),
  ).toBeVisible();
  expect(posts).toBe(1);

  // Reopen the older exact export from Library, then recheck without sending another publish request.
  await page.goto("/app/library");
  await page.getByText("Earlier exports", { exact: true }).click();
  await page.getByRole("link", { name: /Export from/ }).click();
  await expect(
    page.getByText("Checking Instagram", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByText("Checking Instagram", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Publish Reel", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Check Instagram status" }).click();
  const reelLink = page.getByRole("link", { name: "View Reel on Instagram" });
  await expect(reelLink).toBeVisible();
  expect(checks).toBe(1);
  const popup = page.waitForEvent("popup");
  await reelLink.click();
  await expect(await popup).toHaveURL(f.receipt.permalink);
  const downloaded = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download video (MP4)" }).click();
  expect((await downloaded).suggestedFilename()).toBe("reelrahi-video.mp4");
  expect(downloads.length).toBeGreaterThan(0);
  expect(downloads.every((path) => path.includes(f.output._id))).toBe(true);
  expect(posts).toBe(1);
});

test("manual sharing has a compact caption editor and an actionable copy control", async ({
  page,
}) => {
  const f = instagramPublishFixture();
  await page.addInitScript(() => {
    localStorage.setItem("creatorpulse.accessToken", "igp05-browser-fixture");
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async () => {} },
    });
  });
  await page.route("**/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/auth/me"))
      return route.fulfill({
        json: {
          id: f.workspace.project.creatorId,
          displayName: "Creator",
          email: "fixture@example.test",
        },
      });
    if (path.endsWith("/creator/profile"))
      return route.fulfill({
        json: { nicheIds: [], languageIds: ["hi"], platformIds: ["youtube"] },
      });
    if (path.endsWith("/credits"))
      return route.fulfill({ json: { balance: 12 } });
    if (path.endsWith("/workspace"))
      return route.fulfill({ json: f.workspace });
    if (path.endsWith("/video/allowance"))
      return route.fulfill({ json: { limit: 3, available: 1 } });
    if (path.endsWith("/access"))
      return route.fulfill({ json: { kind: "local" } });
    if (path.endsWith("/download"))
      return route.fulfill({
        contentType: "video/mp4",
        body: Buffer.from("fixture MP4 transport"),
      });
    if (path.endsWith("/instagram-publishes"))
      return route.fulfill({ json: { enabled: false, items: [] } });
    return route.fulfill({
      status: 404,
      json: { message: "Unknown fixture route" },
    });
  });
  await page.goto(instagramExportPath(f.projectId, f.output._id));
  const sharing = page.getByRole("region", { name: "Instagram sharing" });
  await expect(sharing.getByText("Share from Instagram")).toBeVisible();
  await expect(
    sharing.getByRole("button", { name: "Copy caption" }),
  ).toHaveCount(0);
  await expect(sharing.getByText("Optional", { exact: true })).toBeVisible();
  expect(
    (await new AxeBuilder({ page }).include(".instagram-publish").analyze())
      .violations,
  ).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await sharing.screenshot({
    path: `.ci-artifacts/instagram-browser/sharing-${test.info().project.name}.png`,
  });
  await sharing
    .getByLabel("Instagram post caption")
    .fill("What would you try first?");
  await sharing.getByRole("button", { name: "Copy caption" }).click();
  await expect(sharing.getByText("Caption copied.")).toBeVisible();
});
