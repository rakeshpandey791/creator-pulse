import { expect, test, type Page } from "@playwright/test";

const nicheId = "5f4e5c8b-3f7b-4f2a-9b31-000000000004";
const languageId = "6f4e5c8b-3f7b-4f2a-9b31-000000000002";
const platformId = "7f4e5c8b-3f7b-4f2a-9b31-000000000001";
const context = {
  nicheIds: [nicheId],
  languageIds: [languageId],
  platformIds: [platformId],
};
const idea = {
  id: "today-starter-education",
  topicId: "topic-education",
  title: "Ek tough concept, ek simple example",
  summary: "Open with a question, then solve one example on paper.",
  filmingDirection: "Open with a question, then solve one example on paper.",
  starter: true,
  origin: "manual_search",
  score: null,
  nicheId,
  languageId,
  platformId,
  reason: "Matches your saved niche, language and platform.",
  coverage: {
    sourceCount: 0,
    signalCount: 0,
    staleSourceCount: 0,
    missingEvidence: true,
    uncertainty: "unavailable",
  },
  evidence: [],
};

async function prepareToday(
  page: Page,
  states: Array<"starter" | "sparse" | "incomplete" | "failure">,
) {
  await page.addInitScript(() => {
    localStorage.setItem("creatorpulse.accessToken", "qlt01-access");
  });
  await page.route("**/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown, status = 200) =>
      route.fulfill({ status, json: body });
    if (path === "/v1/auth/me")
      return json({ id: "creator-qlt01", displayName: "Creator" });
    if (path === "/v1/feed/daily") {
      const state = states.length > 1 ? states.shift() : states[0];
      if (state === "failure")
        return json({ error: { code: "UNAVAILABLE" } }, 503);
      return json({
        items: state === "starter" ? [idea] : [],
        nextCursor: null,
        rankingVersion: "test",
        profileVersion: state === "incomplete" ? 0 : 1,
        context: state === "incomplete" ? undefined : context,
        fallback: {
          kind:
            state === "incomplete"
              ? "profile_required"
              : state === "sparse"
                ? "no_candidates"
                : "none",
          message: null,
        },
      });
    }
    if (path === "/v1/creator/profile")
      return json({
        ...context,
        profileVersion: 1,
        audience: { description: "Students" },
      });
    if (path === `/v1/ideas/${idea.id}`) return json(idea);
    return json(null);
  });
}

test("shows a matched starter and opens the script workspace", async ({
  page,
}) => {
  await prepareToday(page, ["starter"]);
  await page.goto("/app");
  await expect(
    page.getByRole("heading", { name: "What should you create today?" }),
  ).toBeVisible();
  await expect(page.getByText("For Education · Hinglish")).toBeVisible();
  await expect(page.getByText("Starter idea", { exact: true })).toBeVisible();
  await expect(page.getByText(idea.filmingDirection)).toBeVisible();
  await expect(
    page.getByText(/06:00 IST|ideas saved this week|Low competition/),
  ).toHaveCount(0);
  await page.getByRole("button", { name: /Draft script/ }).click();
  await expect(page).toHaveURL(`/app/ideas/${idea.id}/script`);
  await expect(
    page.getByRole("heading", { name: "Start with this idea." }),
  ).toBeVisible();
  await page.goto("/app");
  await expect(page.getByRole("link", { name: idea.title })).toBeVisible();
});

test("offers own-topic and Library actions when a complete profile has sparse coverage", async ({
  page,
}) => {
  await prepareToday(page, ["sparse"]);
  await page.goto("/app");
  await expect(
    page.getByRole("heading", {
      name: "No new ideas for your picks right now",
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Explore your own topic" }),
  ).toHaveAttribute("href", "/app/explore?compose=1&mode=own-topic");
  await expect(page.getByRole("link", { name: "Open Library" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Finish setup" })).toHaveCount(0);
});

test("offers setup when required and recovers independently from a feed failure", async ({
  page,
}) => {
  await prepareToday(page, ["incomplete", "failure", "starter"]);
  await page.goto("/app");
  await expect(
    page.getByRole("link", { name: "Finish setup" }),
  ).toHaveAttribute("href", "/onboarding");
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Your ideas couldn’t load" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("link", { name: idea.title })).toBeVisible();
});
