import { createHash } from "node:crypto";
import { lstat, readFile, unlink } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";
import { MongoClient } from "mongodb";

const archive = process.env.STORAGE_ARCHIVE_PREFIX;
if (
  process.env.STORAGE_CLEAN_ARCHIVE !== "true" ||
  !/^creatorpulse-archive\/[0-9TZ.\-]+$/u.test(archive ?? "")
)
  throw Error("Explicit archive selection required");
const client = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  },
});
const bucket = process.env.R2_BUCKET;
const mongo = new MongoClient(process.env.MONGODB_URI, {
  serverSelectionTimeoutMS: 5000,
});
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const base = process.cwd();
try {
  await mongo.connect();
  const response = await client.send(
    new GetObjectCommand({ Bucket: bucket, Key: `${archive}/manifest.json` }),
  );
  const manifest = JSON.parse(await response.Body.transformToString());
  let removed = 0,
    skipped = 0;
  for (const entry of manifest.files) {
    const isMediaRoot = /^\.video-media\/[0-9a-f-]{36}\.bin$/u.test(entry.path);
    if (
      (!isMediaRoot &&
        ![".ci-artifacts/", ".reel-work/", "exports/"].some((root) =>
          entry.path.startsWith(root),
        )) ||
      !entry.key.startsWith(`${archive}/files/`)
    )
      continue;
    const local = isMediaRoot
      ? join(
          process.env.VIDEO_MEDIA_ROOT,
          entry.path.slice(".video-media/".length),
        )
      : resolve(base, entry.path);
    if (!isMediaRoot && !local.startsWith(`${base}${sep}`))
      throw Error("Invalid archive path");
    if (
      isMediaRoot &&
      (await mongo
        .db(process.env.MONGODB_DB ?? "creatorpulse")
        .collection("video_media")
        .findOne({ storageKey: entry.path.slice(".video-media/".length) }))
    ) {
      skipped++;
      continue;
    }
    const info = await lstat(local).catch(() => null);
    if (!info?.isFile() || info.isSymbolicLink()) {
      skipped++;
      continue;
    }
    const bytes = await readFile(local);
    if (bytes.length !== entry.bytes || digest(bytes) !== entry.sha256) {
      skipped++;
      continue;
    }
    const object = await client.send(
      new GetObjectCommand({ Bucket: bucket, Key: entry.key }),
    );
    const remote = Buffer.from(await object.Body.transformToByteArray());
    const after = await lstat(local);
    if (
      remote.length !== entry.bytes ||
      digest(remote) !== entry.sha256 ||
      after.mtimeMs !== info.mtimeMs ||
      after.size !== info.size
    ) {
      skipped++;
      continue;
    }
    await unlink(local);
    removed++;
  }
  console.log(JSON.stringify({ removed, skipped }));
} finally {
  client.destroy();
  await mongo.close();
}
