import { spawnSync } from "node:child_process";
import { expect, it } from "vitest";

it.each(["stor016-r2-smoke.mts", "stor016-browser-smoke.mts"])(
  "refuses %s without an explicit matching test-bucket opt-in",
  (script) => {
    const run = spawnSync(
      process.execPath,
      ["--import", "tsx", `scripts/${script}`],
      {
        cwd: process.cwd(),
        encoding: "utf8",
        env: {
          PATH: process.env.PATH,
          NODE_ENV: "test",
          R2_BUCKET: "fixture-bucket",
          STOR016_R2_TEST_BUCKET: "different-bucket",
          STOR016_ALLOW_LIVE: "true",
        },
      },
    );
    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain("exact private test bucket name");
  },
);

it("starts the migration command and rejects missing owner input before connecting", () => {
  const run = spawnSync(
    process.execPath,
    [
      "--import",
      "tsx",
      "scripts/video-storage-migrate.mts",
      "--mode=inventory",
    ],
    {
      cwd: process.cwd(),
      encoding: "utf8",
      env: { PATH: process.env.PATH, NODE_ENV: "test" },
    },
  );
  expect(run.status).not.toBe(0);
  expect(run.stderr).toContain("--owner=UUID");
});
