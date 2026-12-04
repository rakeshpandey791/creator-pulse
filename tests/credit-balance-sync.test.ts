import { expect, it, vi } from "vitest";
import { MongoCommercialStore } from "../apps/api/src/commercial/commercial.service.js";
import type { Db } from "mongodb";
function mongoFixture() {
  const rows: Array<{
    creatorId: string;
    referenceKey: string;
    amount: number;
    balanceAfter: number;
  }> = [];
  const balance = { value: 0 };
  const session = {
    withTransaction: vi.fn(async (fn: () => unknown) => fn()),
    endSession: vi.fn(async () => {}),
  };
  const ledger = {
    findOne: vi.fn(
      async (q: { creatorId: string; referenceKey: string }) =>
        rows.find(
          (r) =>
            r.creatorId === q.creatorId && r.referenceKey === q.referenceKey,
        ) ?? null,
    ),
    insertOne: vi.fn(
      async (r: {
        creatorId: string;
        referenceKey: string;
        amount: number;
        balanceAfter: number;
      }) => {
        rows.push(r);
      },
    ),
    aggregate: vi.fn(() => ({
      toArray: async () => [
        { balance: rows.reduce((n, r) => n + r.amount, 0) },
      ],
    })),
  };
  const balances = {
    findOne: vi.fn(async () => ({ _id: "creator", balance: balance.value })),
    findOneAndUpdate: vi.fn(
      async (_: unknown, u: { $inc: { balance: number } }) => {
        balance.value += u.$inc.balance;
        return { balance: balance.value };
      },
    ),
  };
  const db = {
    client: { startSession: () => session },
    collection: (name: string) =>
      name === "credit_ledger" ? ledger : balances,
  };
  return {
    store: new MongoCommercialStore(db as unknown as Db),
    rows,
    balance,
    session,
    ledger,
    balances,
  };
}
it("updates the spendable balance and grant audit row in the same transaction and deduplicates grants", async () => {
  const f = mongoFixture(),
    now = new Date(),
    entry = {
      _id: "grant-one",
      creatorId: "creator",
      entryType: "grant" as const,
      amount: 60,
      balanceAfter: 60,
      referenceKey: "grant-reference",
      occurredAt: now,
      createdAt: now,
      updatedAt: now,
    };
  await f.store.insertCredit(entry);
  await f.store.insertCredit({ ...entry, _id: "duplicate-request" });
  expect(f.balance.value).toBe(60);
  expect(f.rows).toHaveLength(1);
  expect(f.session.withTransaction).toHaveBeenCalledTimes(2);
  expect(f.balances.findOneAndUpdate).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({ $inc: { balance: 60 } }),
    expect.objectContaining({ session: f.session }),
  );
  expect(f.ledger.insertOne).toHaveBeenCalledWith(
    expect.objectContaining({ balanceAfter: 60 }),
    { session: f.session },
  );
});
it("header balance reads the same materialized balance used by generation, rather than a capped activity list", async () => {
  const f = mongoFixture();
  f.balance.value = 60;
  f.rows.push({
    creatorId: "creator",
    referenceKey: "ledger-only",
    amount: 500,
    balanceAfter: 500,
  });
  expect(await f.store.creditBalance("creator")).toBe(60);
  expect(f.ledger.aggregate).not.toHaveBeenCalled();
});
