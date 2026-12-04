import { MongoClient } from "mongodb";
import { summarizeInstagramPublishing } from "./lib/instagram-publish-report.mjs";

const days = Number(process.env.INSTAGRAM_REPORT_DAYS ?? 7);
if (
  !Number.isInteger(days) ||
  days < 1 ||
  days > 90 ||
  !process.env.MONGODB_URI
) {
  console.error("Set MONGODB_URI and INSTAGRAM_REPORT_DAYS between 1 and 90.");
  process.exitCode = 1;
} else {
  const now = Date.now();
  const since = now - days * 86400000;
  const client = new MongoClient(process.env.MONGODB_URI, {
    serverSelectionTimeoutMS: 7000,
    readPreference: "secondaryPreferred",
  });
  try {
    const rows = client
      .db(process.env.MONGODB_DB ?? "creatorpulse")
      .collection("instagram_publish_jobs")
      .find(
        { createdAt: { $gte: since, $lte: now } },
        {
          projection: {
            _id: 0,
            owner: 1,
            status: 1,
            failure: 1,
            nextRunAt: 1,
            createdAt: 1,
            "receipt.confirmedAt": 1,
          },
          maxTimeMS: 15000,
        },
      );
    console.log(
      JSON.stringify(
        await summarizeInstagramPublishing(rows, now, since),
        null,
        2,
      ),
    );
  } catch {
    console.error(
      "Instagram publishing report unavailable. Check database connectivity and read access.",
    );
    process.exitCode = 1;
  } finally {
    await client.close();
  }
}
