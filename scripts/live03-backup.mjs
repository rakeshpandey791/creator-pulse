import { spawn, execFileSync } from "node:child_process";
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  scryptSync,
} from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import {
  appendFile,
  mkdtemp,
  open,
  realpath,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { pipeline } from "node:stream/promises";
import { Writable } from "node:stream";

const magic = Buffer.from("RRBKP002");
const fixedHeaderLength = 37;
const tagLength = 16;
const toolsImage =
  "mongo:7@sha256:9896df581dfd0718b7abe112f4c37598d0986c54060e4ec1384997e6503c8c71";
const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function keyFor(salt) {
  const secret = process.env.BACKUP_ENCRYPTION_KEY;
  if (!secret || secret.length < 32)
    throw new Error(
      "BACKUP_ENCRYPTION_KEY must contain at least 32 characters",
    );
  return scryptSync(secret, salt, 32);
}

async function externalDirectory(value) {
  if (!value || !isAbsolute(value))
    throw new Error(
      "LIVE03_BACKUP_DIR must be an existing absolute directory outside the repository",
    );
  const dir = await realpath(value);
  const project = await realpath(repositoryRoot);
  const rel = relative(project, dir);
  if (!rel || (!rel.startsWith("..") && !isAbsolute(rel)))
    throw new Error("Backup directory must be outside the repository");
  if (!(await stat(dir)).isDirectory())
    throw new Error("Backup directory is not a directory");
  return dir;
}

function childExit(child) {
  return new Promise((resolveExit, reject) => {
    child.once("error", reject);
    child.once("close", (code) =>
      code === 0
        ? resolveExit()
        : reject(new Error("MongoDB tools command failed")),
    );
  });
}

async function backup() {
  if (process.env.LIVE03_WRITES_PAUSED !== "true")
    throw new Error(
      "Pause writes and set LIVE03_WRITES_PAUSED=true before backup",
    );
  const uri = process.env.LIVE03_BACKUP_MONGO_URI ?? "";
  const db = process.env.LIVE03_BACKUP_DB ?? "";
  if (!/^[A-Za-z0-9_-]{1,63}$/.test(db))
    throw new Error("LIVE03_BACKUP_DB must name one database");
  let parsed;
  try {
    parsed = new URL(uri);
  } catch {
    throw new Error("Invalid backup MongoDB configuration");
  }
  if (
    !["mongodb:", "mongodb+srv:"].includes(parsed.protocol) ||
    parsed.pathname !== `/${db}`
  )
    throw new Error("Backup URI must name the selected database");
  const dir = await externalDirectory(process.env.LIVE03_BACKUP_DIR);
  const salt = randomBytes(16),
    iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFor(salt), iv);
  const header = Buffer.concat([
    magic,
    salt,
    iv,
    Buffer.from([db.length]),
    Buffer.from(db),
  ]);
  cipher.setAAD(header);
  const name = `reelrahi-${db}-${Date.now()}-${randomBytes(6).toString("hex")}.rrbak`;
  const finalPath = join(dir, name),
    partial = `${finalPath}.partial`;
  const tempDir = await mkdtemp(join(tmpdir(), "reelrahi-mongodump-"));
  const config = join(tempDir, "mongo.yml");
  let child;
  try {
    await writeFile(config, `uri: ${JSON.stringify(uri)}\n`, {
      mode: 0o600,
      flag: "wx",
    });
    await writeFile(partial, header, { mode: 0o600, flag: "wx" });
    child = spawn(
      "docker",
      [
        "run",
        "--rm",
        "--mount",
        `type=bind,src=${config},dst=/run/mongo.yml,readonly`,
        toolsImage,
        "mongodump",
        "--config=/run/mongo.yml",
        `--db=${db}`,
        "--archive",
        "--gzip",
        "--quiet",
      ],
      { stdio: ["ignore", "pipe", "ignore"] },
    );
    await Promise.all([
      pipeline(
        child.stdout,
        cipher,
        createWriteStream(partial, { flags: "a" }),
      ),
      childExit(child),
    ]);
    await appendFile(partial, cipher.getAuthTag());
    await rename(partial, finalPath);
    console.log(`Encrypted backup created: ${finalPath}`);
  } catch (error) {
    child?.kill();
    await rm(partial, { force: true });
    throw error;
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

async function decryptTo(file, destination) {
  if (!file || !isAbsolute(file))
    throw new Error("LIVE03_BACKUP_FILE must be an absolute path");
  const actual = await realpath(file);
  await externalDirectory(dirname(actual));
  const handle = await open(actual, "r");
  try {
    const info = await handle.stat();
    if (info.size <= fixedHeaderLength + tagLength)
      throw new Error("Invalid encrypted backup");
    const fixed = Buffer.alloc(fixedHeaderLength),
      tag = Buffer.alloc(tagLength);
    await handle.read(fixed, 0, fixedHeaderLength, 0);
    await handle.read(tag, 0, tagLength, info.size - tagLength);
    if (!fixed.subarray(0, 8).equals(magic) || fixed[36] < 1 || fixed[36] > 63)
      throw new Error("Invalid encrypted backup format");
    const headerLength = fixedHeaderLength + fixed[36];
    if (info.size <= headerLength + tagLength)
      throw new Error("Invalid encrypted backup");
    const header = Buffer.alloc(headerLength);
    await handle.read(header, 0, headerLength, 0);
    const database = header.subarray(fixedHeaderLength).toString("utf8");
    if (!/^[A-Za-z0-9_-]{1,63}$/.test(database))
      throw new Error("Invalid encrypted backup format");
    const decipher = createDecipheriv(
      "aes-256-gcm",
      keyFor(header.subarray(8, 24)),
      header.subarray(24, 36),
    );
    decipher.setAAD(header);
    decipher.setAuthTag(tag);
    await pipeline(
      createReadStream(actual, {
        fd: handle.fd,
        autoClose: false,
        start: headerLength,
        end: info.size - tagLength - 1,
      }),
      decipher,
      destination,
    );
    return database;
  } finally {
    await handle.close();
  }
}

async function verify() {
  const database = await decryptTo(
    process.env.LIVE03_BACKUP_FILE,
    new Writable({
      write(_chunk, _enc, callback) {
        callback();
      },
    }),
  );
  console.log("Encrypted backup authentication passed.");
  return database;
}

async function restoreDrill() {
  const container = process.env.LIVE03_RESTORE_CONTAINER ?? "";
  const source = process.env.LIVE03_BACKUP_DB ?? "";
  if (
    !/^reelrahi-live03-restore-\d+$/.test(container) ||
    !/^[A-Za-z0-9_-]{1,63}$/.test(source)
  )
    throw new Error(
      "Restore is restricted to a named disposable LIVE-03 container and one source database",
    );
  const label = execFileSync(
    "docker",
    [
      "inspect",
      "--format",
      '{{index .Config.Labels "io.reelrahi.live03.disposable"}}',
      container,
    ],
    { encoding: "utf8" },
  ).trim();
  if (label !== "true")
    throw new Error("Restore container lacks the disposable test label");
  const count = execFileSync(
    "docker",
    [
      "exec",
      container,
      "mongosh",
      "--quiet",
      "--eval",
      'print(db.getSiblingDB("live03_restore").getCollectionNames().length)',
    ],
    { encoding: "utf8" },
  ).trim();
  if (count !== "0")
    throw new Error("Disposable restore database must be empty");
  if ((await verify()) !== source)
    throw new Error(
      "Restore source does not match the authenticated backup database",
    );
  const child = spawn(
    "docker",
    [
      "exec",
      "-i",
      container,
      "mongorestore",
      "--archive",
      "--gzip",
      `--nsFrom=${source}.*`,
      "--nsTo=live03_restore.*",
      "--quiet",
    ],
    { stdio: ["pipe", "ignore", "ignore"] },
  );
  try {
    await Promise.all([
      decryptTo(process.env.LIVE03_BACKUP_FILE, child.stdin),
      childExit(child),
    ]);
    console.log("Backup restored to disposable live03_restore database.");
  } catch (error) {
    child.kill();
    throw error;
  }
}

try {
  const mode = process.argv[2];
  if (mode === "create") await backup();
  else if (mode === "verify") await verify();
  else if (mode === "restore-drill") await restoreDrill();
  else throw new Error("Use create, verify, or restore-drill");
} catch (error) {
  // Never print child-process details or connection strings.
  const safe =
    error instanceof Error &&
    /^(LIVE03_|BACKUP_|Pause writes|Backup directory|Invalid encrypted backup|Restore |Disposable |Use create|MongoDB tools)/.test(
      error.message,
    )
      ? error.message
      : "Backup operation failed; inspect configuration securely";
  console.error(safe);
  process.exitCode = 1;
}
