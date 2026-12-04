import { createHash } from "node:crypto";
import { readdir, readFile, stat } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, relative } from "node:path";

// Explicit archive of local generated media; no local files are deleted here.
const require = createRequire(import.meta.url);
const {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
} = require("@aws-sdk/client-s3");
const base = process.cwd();
const archive = `creatorpulse-archive/${new Date().toISOString().replaceAll(":", "-")}`;
const extensions = /\.(mp4|mov|mkv|webm|wav|mp3|m4a|aac|ogg|png|jpe?g)$/iu;
const files = [];
async function walk(dir, all = false) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (
      entry.isSymbolicLink() ||
      entry.name === "ffmpeg-8.0.1" ||
      entry.name === "deferred-source"
    )
      continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) await walk(path, all);
    else if (
      entry.isFile() &&
      (all ||
        (extensions.test(entry.name) &&
          (!path.startsWith(join(base, ".ci-artifacts")) ||
            !/\.(png|jpe?g)$/iu.test(entry.name))))
    )
      files.push(path);
  }
}
for (const [dir, all] of [
  [".video-media", true],
  [".ci-artifacts", false],
  [".reel-work", false],
  ["exports", false],
]) {
  try {
    await walk(join(base, dir), all);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}
const hash = (data) => createHash("sha256").update(data).digest("hex");
const client = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  },
});
const bucket = process.env.R2_BUCKET;
const manifest = [];
try {
  for (const path of files) {
    const before = await stat(path);
    const bytes = await readFile(path);
    const after = await stat(path);
    if (
      before.size !== after.size ||
      before.mtimeMs !== after.mtimeMs ||
      bytes.length !== before.size
    )
      throw Error(
        "A local file changed while being archived; no files were deleted",
      );
    const digest = hash(bytes);
    const name = relative(base, path);
    const key = `${archive}/files/${hash(Buffer.from(name))}`;
    await client.send(
      new PutObjectCommand({ Bucket: bucket, Key: key, Body: bytes }),
    );
    const response = await client.send(
      new GetObjectCommand({ Bucket: bucket, Key: key }),
    );
    const copy = Buffer.from(await response.Body.transformToByteArray());
    if (copy.length !== bytes.length || hash(copy) !== digest)
      throw Error("Archive verification failed; no files were deleted");
    manifest.push({ path: name, key, sha256: digest, bytes: bytes.length });
  }
  const data = Buffer.from(JSON.stringify({ version: 1, files: manifest }));
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: `${archive}/manifest.json`,
      Body: data,
      ContentType: "application/json",
    }),
  );
  const readback = await client.send(
    new GetObjectCommand({ Bucket: bucket, Key: `${archive}/manifest.json` }),
  );
  if (
    hash(Buffer.from(await readback.Body.transformToByteArray())) !== hash(data)
  )
    throw Error("Manifest verification failed; no files were deleted");
  console.log(
    JSON.stringify({
      archived: manifest.length,
      bytes: manifest.reduce((n, x) => n + x.bytes, 0),
      archive,
    }),
  );
} finally {
  client.destroy();
}
