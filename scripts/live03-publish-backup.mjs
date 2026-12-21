import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { realpath, stat } from "node:fs/promises";
import { basename, isAbsolute } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

async function digest(stream) {
  const hash = createHash("sha256");
  for await (const chunk of stream) hash.update(chunk);
  return hash.digest("hex");
}

export async function publishVerifiedBackup({
  client,
  bucket,
  file,
  maxBytes,
}) {
  if (
    !isAbsolute(file) ||
    !/^reelrahi-[A-Za-z0-9_-]+-\d+-[a-f0-9]{12}\.rrbak$/.test(basename(file))
  )
    throw new Error("Invalid backup path");
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1)
    throw new Error("Invalid upload limit");
  const actual = await realpath(file);
  const info = await stat(actual);
  if (!info.isFile() || info.size > maxBytes)
    throw new Error("Backup exceeds upload limit");
  const key = `snapshots/${basename(actual)}`;
  const expected = await digest(createReadStream(actual));
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: createReadStream(actual),
      ContentLength: info.size,
      ContentType: "application/octet-stream",
      IfNoneMatch: "*",
    }),
  );
  const object = await client.send(
    new GetObjectCommand({ Bucket: bucket, Key: key }),
  );
  if (!object.Body || (await digest(object.Body)) !== expected)
    throw new Error("Uploaded backup checksum mismatch");
  return { key, size: info.size };
}

async function main() {
  const file = process.env.LIVE03_BACKUP_FILE ?? "";
  const bucket = process.env.BACKUP_R2_BUCKET ?? "";
  const account = process.env.BACKUP_R2_ACCOUNT_ID ?? "";
  if (
    bucket !== "reelrahi-production-db-backups" ||
    !/^[a-f0-9]{32}$/i.test(account) ||
    !process.env.BACKUP_R2_ACCESS_KEY_ID ||
    !process.env.BACKUP_R2_SECRET_ACCESS_KEY
  )
    throw new Error("Invalid backup storage configuration");
  const verified = spawnSync(
    process.execPath,
    [fileURLToPath(new URL("./live03-backup.mjs", import.meta.url)), "verify"],
    { env: process.env, stdio: "ignore" },
  );
  if (verified.status !== 0) throw new Error("Backup authentication failed");
  const client = new S3Client({
    region: "auto",
    endpoint: `https://${account}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: process.env.BACKUP_R2_ACCESS_KEY_ID,
      secretAccessKey: process.env.BACKUP_R2_SECRET_ACCESS_KEY,
    },
  });
  try {
    const result = await publishVerifiedBackup({
      client,
      bucket,
      file,
      maxBytes: Number(process.env.LIVE03_UPLOAD_MAX_BYTES ?? 67108864),
    });
    console.log(
      `Encrypted backup uploaded and checksum verified (${result.size} bytes).`,
    );
  } finally {
    client.destroy();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main().catch(() => {
    console.error("Backup upload failed; inspect configuration securely.");
    process.exitCode = 1;
  });
