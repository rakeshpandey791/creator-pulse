import { randomUUID } from "node:crypto";
import { MongoClient } from "mongodb";
import { expect, it } from "vitest";
import { MongoCommercialStore } from "../apps/api/src/commercial/commercial.service.js";

it.skipIf(!process.env.LIVE03_TEST_MONGO_URI)(
  "preserves owner-isolated credits, idempotency and transaction rollback on a disposable replica set",
  async () => {
    const uri = process.env.LIVE03_TEST_MONGO_URI!;
    if (
      !/^mongodb:\/\/127\.0\.0\.1:\d+\/live03_source\?directConnection=true$/u.test(
        uri,
      )
    )
      throw new Error(
        "Only the disposable loopback live03_source database is allowed",
      );
    const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
    await client.connect();
    try {
      const db = client.db("live03_source");
      const store = new MongoCommercialStore(db);
      const owner = randomUUID();
      const other = randomUUID();
      const now = new Date();
      const entry = {
        _id: randomUUID(),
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
      expect(retry._id).toBe(first._id);
      expect(await store.listCredits(other)).toEqual([]);
      expect(
        await db
          .collection("credit_ledger")
          .countDocuments({ creatorId: owner }),
      ).toBe(1);
      expect(
        await db.collection("credit_balances").findOne({ _id: owner as never }),
      ).toMatchObject({ balance: 12 });

      const session = client.startSession();
      try {
        await expect(
          session.withTransaction(async () => {
            await db
              .collection("credit_balances")
              .updateOne(
                { _id: owner as never },
                { $inc: { balance: 5 } },
                { session },
              );
            throw new Error("deliberate rollback");
          }),
        ).rejects.toThrow("deliberate rollback");
      } finally {
        await session.endSession();
      }
      expect(
        await db.collection("credit_balances").findOne({ _id: owner as never }),
      ).toMatchObject({ balance: 12 });
      const indexes = await db.collection("credit_ledger").indexes();
      expect(
        indexes.some(
          (index) =>
            index.unique &&
            index.key?.creatorId === 1 &&
            index.key?.referenceKey === 1,
        ),
      ).toBe(true);
    } finally {
      await client.close();
    }
  },
  30000,
);
