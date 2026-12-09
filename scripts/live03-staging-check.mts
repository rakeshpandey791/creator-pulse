import { randomUUID } from "node:crypto";
import { MongoClient } from "mongodb";
import { MongoCommercialStore } from "../apps/api/src/commercial/commercial.service.js";

const uri = process.env.MONGODB_URI ?? "";
if (process.env.LIVE03_STAGING_CHECK !== "true")
  throw new Error(
    "Set LIVE03_STAGING_CHECK=true for the isolated staging test",
  );
let parsed: URL;
try {
  parsed = new URL(uri);
} catch {
  throw new Error("Invalid staging connection configuration");
}
if (
  parsed.protocol !== "mongodb+srv:" ||
  parsed.hostname !== "reelrahi-stage.ticetpk.mongodb.net" ||
  parsed.pathname !== "/reelrahi_staging" ||
  decodeURIComponent(parsed.username) !== "reelrahi_stage_app"
)
  throw new Error(
    "Only the dedicated LIVE-03 staging application account is allowed",
  );

const client = new MongoClient(uri, { serverSelectionTimeoutMS: 15000 });
const owner = randomUUID();
const other = randomUUID();
const id = randomUUID();
const now = new Date();
let connected = false;
try {
  await client.connect();
  connected = true;
  const db = client.db("reelrahi_staging");
  const store = new MongoCommercialStore(db);
  const entry = {
    _id: id,
    creatorId: owner,
    entryType: "grant" as const,
    amount: 12,
    balanceAfter: 12,
    referenceKey: `live03:${randomUUID()}`,
    occurredAt: now,
    createdAt: now,
    updatedAt: now,
  };
  const first = await store.insertCredit(entry);
  const retry = await store.insertCredit({ ...entry, _id: randomUUID() });
  if (first._id !== retry._id || (await store.listCredits(other)).length !== 0)
    throw new Error("Staging credit idempotency or owner isolation failed");
  const ledgerCount = await db
    .collection("credit_ledger")
    .countDocuments({ creatorId: owner });
  if (ledgerCount !== 1) throw new Error("Staging credit grant was duplicated");
  const session = client.startSession();
  try {
    try {
      await session.withTransaction(async () => {
        await db
          .collection("credit_balances")
          .updateOne(
            { _id: owner as never },
            { $inc: { balance: 5 } },
            { session },
          );
        throw new Error("LIVE03_EXPECTED_ROLLBACK");
      });
      throw new Error("Staging rollback did not occur");
    } catch (error) {
      if (
        !(error instanceof Error) ||
        error.message !== "LIVE03_EXPECTED_ROLLBACK"
      )
        throw error;
    }
  } finally {
    await session.endSession();
  }
  const balance = await db
    .collection("credit_balances")
    .findOne({ _id: owner as never });
  if (balance?.balance !== 12)
    throw new Error("Staging rollback or credit balance failed");
  let denied = false;
  try {
    await client.db("live03_not_authorized").collection("probe").findOne({});
  } catch (error) {
    denied =
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error.code === 13 ||
        (error.code === 8000 &&
          error instanceof Error &&
          /not authorized|unauthorized|not allowed|permission/i.test(
            error.message,
          )));
  }
  if (!denied)
    throw new Error(
      "Staging application user was not restricted to its database",
    );
  console.log(
    "Staging transaction rollback, credit idempotency, owner isolation and database scope passed.",
  );
} catch (error) {
  const safeDetail =
    error instanceof Error && error.message.startsWith("Staging ")
      ? error.message
      : error instanceof Error
        ? error.name
        : "unknown error";
  console.error(`Staging check failed: ${safeDetail}`);
  process.exitCode = 1;
} finally {
  try {
    if (connected) {
      const db = client.db("reelrahi_staging");
      await db.collection("credit_ledger").deleteMany({ creatorId: owner });
      await db.collection("credit_balances").deleteOne({ _id: owner as never });
    }
  } finally {
    await client.close();
  }
}
