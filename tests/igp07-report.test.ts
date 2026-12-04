import { expect, it } from "vitest";
import { summarizeInstagramPublishing } from "../scripts/lib/instagram-publish-report.mjs";

const now = Date.parse("2026-12-04T12:00:00Z");
const since = now - 86400000;
it("reports receipts and unresolved work without leaking creator or media details", async () => {
  const createdAt = now - 300000;
  const report = await summarizeInstagramPublishing(
    [
      {
        owner: "private-owner",
        caption: "private-caption",
        status: "published",
        createdAt,
        receipt: {
          confirmedAt: new Date(createdAt + 120000).toISOString(),
          permalink: "private-link",
        },
      },
      {
        owner: "private-owner",
        status: "checking",
        createdAt,
        nextRunAt: null,
        failure: "checking_needed",
      },
      {
        owner: "other-owner",
        status: "processing",
        createdAt,
        nextRunAt: now - 180000,
      },
      {
        owner: "third-owner",
        status: "failed",
        createdAt,
        failure: "container_failed",
      },
    ],
    now,
    since,
  );
  expect(report).toMatchObject({
    jobs: 4,
    creators: 3,
    creatorsWithConfirmedPublication: 1,
    manualChecksNeeded: 1,
    overdueJobs: 1,
    byFailure: { checking_needed: 1, container_failed: 1 },
    confirmationToReceiptSeconds: { samples: 1, p50: 120, p95: 120 },
  });
  expect(JSON.stringify(report)).not.toMatch(
    /private-|other-owner|third-owner/,
  );
});
it("excludes invalid timestamps and states and does not fabricate latency for an invalid receipt", async () => {
  const report = await summarizeInstagramPublishing(
    [
      { owner: "a", status: "published", createdAt: since - 1 },
      { owner: "a", status: "published", createdAt: now + 1 },
      { owner: "a", status: "unknown", createdAt: now },
      {
        owner: "a",
        status: "published",
        createdAt: now,
        receipt: { confirmedAt: "invalid" },
      },
    ],
    now,
    since,
  );
  expect(report).toMatchObject({
    jobs: 1,
    invalidRecords: 3,
    confirmationToReceiptSeconds: { samples: 0, p50: null, p95: null },
  });
});
