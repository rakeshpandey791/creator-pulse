/* global db, assert */
// Migration rerun preserves strict validators/indexes; application tests cover reference/owner checks.
for (const name of [
  "video_script_revisions",
  "video_projects",
  "video_media",
  "video_exports",
]) {
  const collection = db.getCollection(name);
  assert(
    db.getCollectionInfos({ name })[0].options.validationAction === "error",
  );
  let rejected = false;
  try {
    collection.insertOne({ schemaVersion: 2, invalid: true });
  } catch (error) {
    rejected = error.code === 121;
  }
  assert(rejected, `invalid video metadata accepted: ${name}`);
}
assert(
  db.video_exports
    .getIndexes()
    .some((index) => index.name === "video_export_idempotency" && index.unique),
);
assert(
  db.video_media
    .getIndexes()
    .some(
      (index) => index.name === "video_media_storage_unique" && index.unique,
    ),
);
