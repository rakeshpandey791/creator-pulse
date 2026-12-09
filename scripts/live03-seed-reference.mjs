import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import vm from "node:vm";
import { MongoClient } from "mongodb";

const marker = "// Deterministic development/demo research data.";
const allowedCollections = new Set([
  "niches",
  "languages",
  "platforms",
  "subscription_plans",
]);

// Collect and check every operation before connecting or writing anything.
export function collectReferenceSeed(source) {
  const split = source.indexOf(marker);
  if (split < 0 || source.indexOf(marker, split + 1) !== -1)
    throw new Error("Reference seed boundary is missing or ambiguous");
  const writes = [];
  const db = new Proxy(
    {},
    {
      get(_target, name) {
        if (!allowedCollections.has(name))
          throw new Error("Reference seed targets an unexpected collection");
        return {
          updateOne: (...args) => writes.push({ collection: name, args }),
        };
      },
    },
  );
  vm.runInNewContext(
    source.slice(0, split),
    { db, ISODate: (value) => new Date(value) },
    { timeout: 1000 },
  );
  if (
    writes.length !== 19 ||
    writes.some(({ args }) => args.length !== 3 || args[2]?.upsert !== true)
  )
    throw new Error("Unexpected reference seed operations");
  return writes;
}

async function main() {
  if (process.env.LIVE03_SEED_REFERENCE_CONFIRMED !== "true")
    throw new Error("LIVE03_SEED_REFERENCE_CONFIRMED=true is required");
  const uri = process.env.PRODUCTION_MIGRATION_URI ?? "";
  const target = new URL(uri);
  if (
    target.hostname !== "cluster0.yxbzsdo.mongodb.net" ||
    target.pathname !== "/reelrahi_production" ||
    decodeURIComponent(target.username) !== "reelrahi_prod_migrate"
  )
    throw new Error("Unexpected production target");
  const writes = collectReferenceSeed(
    await readFile("database/seeds/001_reference_data.js", "utf8"),
  );
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 15000 });
  try {
    await client.connect();
    const db = client.db("reelrahi_production");
    for (const { collection, args } of writes)
      await db.collection(collection).updateOne(...args);
    console.log(
      `Applied ${writes.length} reference upserts; no demo or creator records were seeded.`,
    );
  } finally {
    await client.close();
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main().catch(() => {
    console.error("Reference seed failed; inspect configuration securely.");
    process.exitCode = 1;
  });
}
