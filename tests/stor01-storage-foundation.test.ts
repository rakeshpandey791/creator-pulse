import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import {
  localVideoStorageKey,
  videoStorageConfig,
} from "../packages/video/src/storage-config.js";

describe("STOR-01.1 storage foundation", () => {
  it("keeps legacy and explicitly local media on the local backend", () => {
    expect(localVideoStorageKey({ storageKey: "legacy.bin" })).toBe(
      "legacy.bin",
    );
    expect(
      localVideoStorageKey({
        storageKey: "local.bin",
        storageLocation: { backend: "local" },
      }),
    ).toBe("local.bin");
    expect(() =>
      localVideoStorageKey({
        storageKey: "local.bin",
        storageLocation: {
          backend: "r2",
          bucket: "private",
          objectKey: "owner/file",
        },
      }),
    ).toThrow(/unavailable storage backend/);
  });

  it("defaults to local and fails closed for unsupported or incomplete cloud settings", () => {
    expect(videoStorageConfig({})).toEqual({ provider: "local" });
    expect(() =>
      videoStorageConfig({ VIDEO_STORAGE_PROVIDER: "wrong" }),
    ).toThrow(/Invalid VIDEO_STORAGE_PROVIDER/);
    expect(() => videoStorageConfig({ VIDEO_STORAGE_PROVIDER: "r2" })).toThrow(
      /credentials are required/,
    );
    expect(
      videoStorageConfig({
        VIDEO_STORAGE_PROVIDER: "r2",
        R2_ACCOUNT_ID: "a".repeat(32),
        R2_BUCKET: "private-test",
        R2_ACCESS_KEY_ID: "key",
        R2_SECRET_ACCESS_KEY: "secret",
      }),
    ).toEqual({ provider: "r2" });
  });

  it("adds optional private location validators to media, export snapshots and job outputs idempotently", () => {
    const media = () => ({
      properties: { storageKey: { bsonType: "string" } },
      required: ["storageKey"],
    });
    const schemas = {
      video_media: media(),
      video_exports: {
        properties: { manifest: { properties: { narration: media() } } },
      },
      video_job_control: {
        properties: { jobs: { items: { properties: { output: media() } } } },
      },
    };
    const db = {
      getCollectionInfos: ({ name }: { name: string }) => [
        {
          options: {
            validator: { $jsonSchema: schemas[name as keyof typeof schemas] },
          },
        },
      ],
      runCommand: () => ({ ok: 1 }),
    };
    const migration = readFileSync(
      "database/migrations/017_video_storage_locations.js",
      "utf8",
    );
    runInNewContext(migration, { db });
    runInNewContext(migration, { db });
    const variants = [
      schemas.video_media,
      schemas.video_exports.properties.manifest.properties.narration,
      schemas.video_job_control.properties.jobs.items.properties.output,
    ];
    for (const schema of variants) {
      expect(schema.properties.storageLocation.oneOf).toHaveLength(2);
      expect(schema.required).not.toContain("storageLocation");
    }
  });
});
