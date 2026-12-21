import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { publishVerifiedBackup } from "../scripts/live03-publish-backup.mjs";

test("publishing checks the downloaded content and prevents overwrites", async () => {
  const dir = await mkdtemp(join(tmpdir(), "reelrahi-upload-test-"));
  const file = join(dir, "reelrahi-synthetic-123-abcdef123456.rrbak");
  try {
    await writeFile(file, "encrypted test bytes");
    const commands = [];
    const client = {
      async send(command) {
        commands.push(command);
        return commands.length === 1
          ? {}
          : { Body: Readable.from(["encrypted test bytes"]) };
      },
    };
    const result = await publishVerifiedBackup({
      client,
      bucket: "test",
      file,
      maxBytes: 1024,
    });
    assert.equal(result.size, 20);
    assert.equal(commands[0].input.IfNoneMatch, "*");
    commands[0].input.Body.destroy();
    const bad = {
      async send(command) {
        if (command.input.Body) {
          command.input.Body.destroy();
          return {};
        }
        return { Body: Readable.from(["changed"]) };
      },
    };
    await assert.rejects(
      publishVerifiedBackup({
        client: bad,
        bucket: "test",
        file,
        maxBytes: 1024,
      }),
      /checksum mismatch/,
    );
    await assert.rejects(
      publishVerifiedBackup({ client, bucket: "test", file, maxBytes: 1 }),
      /upload limit/,
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
