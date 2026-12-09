import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { collectReferenceSeed } from "../scripts/live03-seed-reference.mjs";

test("production reference seed excludes demo research and creator records", async () => {
  const source = await readFile("database/seeds/001_reference_data.js", "utf8");
  const writes = collectReferenceSeed(source);
  assert.equal(writes.length, 19);
  assert.deepEqual(
    [...new Set(writes.map((write) => write.collection))].sort(),
    ["languages", "niches", "platforms", "subscription_plans"],
  );
  assert.throws(() =>
    collectReferenceSeed(
      source.replace(
        "// Deterministic development/demo research data.",
        "// missing boundary",
      ),
    ),
  );
});
