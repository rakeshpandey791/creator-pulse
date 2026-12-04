const states = new Set([
  "queued",
  "creating",
  "processing",
  "publishing",
  "checking",
  "published",
  "failed",
  "expired",
  "reconnect_required",
]);

export async function summarizeInstagramPublishing(rows, now, since) {
  const byStatus = {};
  const byFailure = {};
  const creators = new Set();
  const successfulCreators = new Set();
  const times = [];
  let jobs = 0,
    invalidRecords = 0,
    needsCheck = 0,
    overdue = 0;
  for await (const row of rows) {
    if (
      !states.has(row.status) ||
      !Number.isFinite(row.createdAt) ||
      row.createdAt < since ||
      row.createdAt > now
    ) {
      invalidRecords++;
      continue;
    }
    jobs++;
    creators.add(row.owner);
    byStatus[row.status] = (byStatus[row.status] ?? 0) + 1;
    if (typeof row.failure === "string")
      byFailure[row.failure] = (byFailure[row.failure] ?? 0) + 1;
    if (row.status === "checking" && row.nextRunAt === null) needsCheck++;
    if (Number.isFinite(row.nextRunAt) && row.nextRunAt < now - 120000)
      overdue++;
    if (row.status === "published") {
      successfulCreators.add(row.owner);
      const seconds =
        (Date.parse(row.receipt?.confirmedAt) - row.createdAt) / 1000;
      if (Number.isFinite(seconds) && seconds >= 0) times.push(seconds);
    }
  }
  times.sort((a, b) => a - b);
  const percentile = (fraction) =>
    times.length ? times[Math.ceil(times.length * fraction) - 1] : null;
  return {
    generatedAt: new Date(now).toISOString(),
    windowStart: new Date(since).toISOString(),
    jobs,
    creators: creators.size,
    creatorsWithConfirmedPublication: successfulCreators.size,
    byStatus,
    byFailure,
    manualChecksNeeded: needsCheck,
    overdueJobs: overdue,
    invalidRecords,
    confirmationToReceiptSeconds: {
      samples: times.length,
      p50: percentile(0.5),
      p95: percentile(0.95),
    },
    limitations: [
      "Published counts record Meta receipts. Playback quality requires separate review.",
      "Job records hold the latest attempt. Retry history and unique external posts cannot be inferred.",
      "Creator publication count does not measure first-attempt completion.",
      "Time saved, unintended posts and duplicate posts require creator feedback and an incident record.",
    ],
  };
}
