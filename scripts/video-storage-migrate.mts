import { MongoClient } from "mongodb";
import { isAbsolute } from "node:path";
import {
  LocalVideoStorage,
  MongoStorageRegistry,
  RoutedVideoStorage,
  VideoStorageMigration,
  r2Config,
  verifyVideoStorageSchema,
} from "../packages/video/src/index.js";

const option = (name: string) =>
  process.argv
    .find((value) => value.startsWith(`--${name}=`))
    ?.slice(name.length + 3);
const mode = option("mode") ?? "inventory";
const owner = option("owner");
const mediaId = option("media");
const apply = process.argv.includes("--apply");
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/iu;
if (
  !["inventory", "copy", "rollback", "cleanup-local", "cleanup-r2"].includes(
    mode,
  ) ||
  !owner ||
  !uuid.test(owner) ||
  (mode !== "inventory" && (!mediaId || !uuid.test(mediaId))) ||
  (mediaId && !uuid.test(mediaId))
)
  throw Error(
    "Use --mode=inventory|copy|rollback|cleanup-local|cleanup-r2 --owner=UUID [--media=UUID] [--apply]",
  );
const root = process.env.VIDEO_MEDIA_ROOT;
if (!root || !isAbsolute(root) || !process.env.MONGODB_URI)
  throw Error("An absolute VIDEO_MEDIA_ROOT and MONGODB_URI are required");
const client = new MongoClient(process.env.MONGODB_URI, {
  serverSelectionTimeoutMS: 5000,
});
try {
  await client.connect();
  const db = client.db(process.env.MONGODB_DB ?? "creatorpulse");
  const local = new LocalVideoStorage(root);
  const cloudEnv = { ...process.env, VIDEO_STORAGE_PROVIDER: "r2" };
  const cloud = new RoutedVideoStorage(
    local,
    new MongoStorageRegistry(db),
    apply && mode !== "inventory" ? r2Config(cloudEnv) : null,
    apply && mode !== "inventory" ? "r2" : "local",
  );
  const migration = new VideoStorageMigration(client, db, local, cloud);
  if (!apply || mode === "inventory") {
    const results = await migration.inventory(owner, mediaId);
    for (const result of results)
      console.log(JSON.stringify({ ...result, mode, applied: false }));
  } else {
    if (process.env.VIDEO_STORAGE_PROVIDER !== "r2")
      throw Error(
        "Configure both API and worker for R2 before applying migration",
      );
    await verifyVideoStorageSchema(db);
    const result =
      mode === "copy"
        ? await migration.copy(owner, mediaId!)
        : mode === "rollback"
          ? await migration.rollback(owner, mediaId!)
          : await migration.cleanupCopy(
              owner,
              mediaId!,
              mode === "cleanup-local" ? "local" : "r2",
              {
                discardRollback:
                  mode === "cleanup-local" &&
                  process.argv.includes("--discard-rollback"),
              },
            );
    console.log(JSON.stringify({ mediaId, mode, applied: true, ...result }));
  }
} catch (error) {
  const safe =
    error instanceof Error &&
    /^(Configure both API and worker|Owned media not found|Media expires too soon|Local media is missing|Wait until this creator|Media changed|Storage location changed|Video job control is unavailable|The seven-day rollback window|Media must|Verified local media)/u.test(
      error.message,
    )
      ? error.message
      : "Check configuration, ownership, source integrity and the storage runbook before retrying.";
  console.error(`Video storage operation failed. ${safe}`);
  process.exitCode = 1;
} finally {
  await client.close();
}
