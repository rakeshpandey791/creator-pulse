import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

test("backup verification rejects files inside the repository even when run elsewhere", async () => {
  const root = process.cwd();
  const dir = await mkdtemp(join(root, ".live03-path-check-"));
  try {
    const file = join(dir, "test.rrbak");
    await writeFile(file, Buffer.alloc(80));
    const result = spawnSync(
      process.execPath,
      [resolve(root, "scripts/live03-backup.mjs"), "verify"],
      {
        cwd: tmpdir(),
        env: {
          ...process.env,
          LIVE03_BACKUP_FILE: file,
          BACKUP_ENCRYPTION_KEY: "x".repeat(48),
        },
        encoding: "utf8",
      },
    );
    assert.equal(result.status, 1);
    assert.match(
      result.stderr,
      /Backup directory must be outside the repository/,
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
