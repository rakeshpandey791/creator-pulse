import { MongoClient } from "mongodb";
import {
  LocalVideoStorage,
  MongoStorageRegistry,
  RoutedVideoStorage,
  VideoStorageMigration,
  r2Config,
  verifyVideoStorageSchema,
} from "../packages/video/src/index.js";

if (
  process.env.STORAGE_MIGRATE_OWNED !== "true" ||
  process.env.VIDEO_STORAGE_PROVIDER !== "r2" ||
  !process.env.MONGODB_URI ||
  !process.env.VIDEO_MEDIA_ROOT
)
  throw Error("Explicit migration authorization and R2 configuration required");
const client = new MongoClient(process.env.MONGODB_URI, {
  serverSelectionTimeoutMS: 5000,
});
try {
  await client.connect();
  const db = client.db(process.env.MONGODB_DB ?? "creatorpulse");
  await verifyVideoStorageSchema(db);
  const local = new LocalVideoStorage(process.env.VIDEO_MEDIA_ROOT);
  const cloud = new RoutedVideoStorage(
    local,
    new MongoStorageRegistry(db),
    r2Config(process.env),
    "r2",
  );
  const migration = new VideoStorageMigration(client, db, local, cloud);
  const items = await db
    .collection("video_media")
    .find({}, { projection: { creatorId: 1 } })
    .toArray();
  let copied = 0,
    removed = 0,
    failed = 0;
  for (const item of items) {
    try {
      await migration.copy(item.creatorId, item._id as unknown as string);
      copied++;
      await migration.cleanupCopy(
        item.creatorId,
        item._id as unknown as string,
        "local",
        { discardRollback: true },
      );
      removed++;
    } catch (error) {
      failed++;
      console.error(
        JSON.stringify({
          operation: "migration",
          error: error instanceof Error ? error.message : "unknown",
        }),
      );
    }
  }
  console.log(JSON.stringify({ total: items.length, copied, removed, failed }));
  if (failed) process.exitCode = 1;
} finally {
  await client.close();
}
