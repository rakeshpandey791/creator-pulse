import { MongoClient } from "mongodb";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import assert from "node:assert/strict";
import { MongoInstagramStore } from "../apps/api/src/instagram/instagram-store.js";
import { InstagramService } from "../apps/api/src/instagram/instagram.service.js";
import { randomBytes, randomUUID } from "node:crypto";

async function main() {
  // Use only an explicitly supplied disposable database, never the application .env.
  const uri = process.env.IGP_TEST_MONGODB_URI;
  if (!uri || !/^mongodb:\/\/127\.0\.0\.1:\d+\//.test(uri))
    throw Error("A disposable localhost IGP_TEST_MONGODB_URI is required.");
  const client = await new MongoClient(uri).connect();
  const db = client.db("igp02_check_" + randomUUID().replaceAll("-", ""));
  try {
    const source = await readFile(
      "database/migrations/014_instagram_connections.js",
      "utf8",
    );
    // mongosh's synchronous API is recorded then applied in order by the real driver.
    for (let pass = 0; pass < 2; pass++) {
      const operations: Array<() => Promise<unknown>> = [];
      runInNewContext(source, {
        db: {
          getCollectionNames: () => (pass ? ["instagram_connections"] : []),
          createCollection: (name: string, options: object) =>
            operations.push(() => db.createCollection(name, options)),
          runCommand: (command: object) =>
            operations.push(() => db.command(command)),
          getCollection: (name: string) => ({
            createIndex: (keys: object, options: object) =>
              operations.push(() =>
                db.collection(name).createIndex(keys, options),
              ),
          }),
        },
      });
      for (const operation of operations) await operation();
    }
    const store = new MongoInstagramStore(db);
    const config = {
      appId: "123",
      appSecret: "fixture",
      configId: "456",
      redirectUri: "https://example.com/instagram/callback",
      encryptionKey: randomBytes(32).toString("base64"),
      allowedCreators: new Set(["owner"]),
    };
    const service = new InstagramService(
      store,
      {
        authorize: (state) => "https://example.com/?state=" + state,
        exchange: async () => ({
          token: "private-fixture-token",
          subjectId: "12345678",
          businessId: "23456789",
          expiresAt: null,
          accounts: [{ id: "34567890", username: "fixture" }],
        }),
        inspect: async () => {
          throw Error("unused");
        },
        revoke: async () => {},
      },
      config,
    );
    const start = await service.connect(
      "owner",
      "session",
      "/app/settings/profile",
    );
    await service.complete("owner", "session", {
      state: new URL(start.authorizationUrl).searchParams.get("state"),
      code: "fixture",
    });
    assert.equal((await service.status("owner")).status, "connected");
    assert.deepEqual(await store.ownersForSubject("12345678"), ["owner"]);
    const row = await store.read("owner");
    assert(!JSON.stringify(row).includes("private-fixture-token"));
    const races = await Promise.all([
      store.replace({ ...row, revision: row.revision + 1 }, row.revision),
      store.replace({ ...row, revision: row.revision + 1 }, row.revision),
    ]);
    assert.equal(races.filter(Boolean).length, 1);
    await assert.rejects(
      db.collection("instagram_connections").insertOne({
        _id: "invalid",
        revision: 1,
        attempt: null,
        connection: { token: "plaintext" },
        pendingRevocations: [],
      }),
      (error: unknown) => (error as { code: number }).code === 121,
    );
    await service.disconnect("owner");
    assert.equal((await service.status("owner")).status, "disconnected");
    console.log(
      "IGP-02 migration rerun, encryption, owner lookup, CAS, schema rejection and disconnect passed.",
    );
  } finally {
    await db.dropDatabase();
    await client.close();
  }
}
void main().catch(() => {
  console.error("IGP-02 disposable MongoDB verification failed.");
  process.exitCode = 1;
});
