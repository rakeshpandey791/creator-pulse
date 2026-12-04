import { MongoClient } from "mongodb";
import { readFile, writeFile } from "node:fs/promises";
import vm from "node:vm";

// Apply only the two additive R2 migrations; preserve existing validators first.
if (process.env.STORAGE_APPLY_SCHEMA !== "true" || !process.env.MONGODB_URI)
  throw Error(
    "Explicit STORAGE_APPLY_SCHEMA=true and MongoDB configuration are required",
  );
const client = new MongoClient(process.env.MONGODB_URI, {
  serverSelectionTimeoutMS: 5000,
});
try {
  await client.connect();
  const db = client.db(process.env.MONGODB_DB ?? "creatorpulse");
  const names = [
    "video_media",
    "video_exports",
    "video_job_control",
    "video_storage_control",
  ];
  const infos = await Promise.all(
    names.map((name) => db.listCollections({ name }).next()),
  );
  if (infos.slice(0, 3).some((info) => !info?.options?.validator?.$jsonSchema))
    throw Error("Video schema is missing");
  const backup = {
    infos,
    media: await db.collection("video_media").find({}).toArray(),
    exports: await db.collection("video_exports").find({}).toArray(),
    controls: await db.collection("video_job_control").find({}).toArray(),
  };
  const backupPath = `/private/tmp/creatorpulse-storage-schema-${Date.now()}.json`;
  await writeFile(backupPath, JSON.stringify(backup), {
    mode: 0o600,
    flag: "wx",
  });
  const location = {
    oneOf: [
      {
        bsonType: "object",
        additionalProperties: false,
        required: ["backend"],
        properties: { backend: { enum: ["local"] } },
      },
      {
        bsonType: "object",
        additionalProperties: false,
        required: ["backend", "bucket", "objectKey"],
        properties: {
          backend: { enum: ["r2"] },
          bucket: { bsonType: "string", minLength: 1, maxLength: 63 },
          objectKey: { bsonType: "string", minLength: 1, maxLength: 512 },
        },
      },
    ],
  };
  for (let i = 0; i < 3; i++) {
    const validator = infos[i].options.validator;
    const schema =
      i === 0
        ? validator.$jsonSchema
        : i === 1
          ? validator.$jsonSchema.properties.manifest.properties.narration
          : validator.$jsonSchema.properties.jobs.items.properties.output;
    schema.properties.storageLocation = location;
    await db.command({
      collMod: names[i],
      validator,
      validationLevel: "strict",
      validationAction: "error",
    });
  }
  let registryOptions;
  const fakeDb = {
    getCollectionInfos: () => [],
    createCollection: (_name, options) => {
      registryOptions = options;
      return { ok: 1 };
    },
  };
  vm.runInNewContext(
    await readFile("database/migrations/018_video_storage_control.js", "utf8"),
    { db: fakeDb },
    { timeout: 1000 },
  );
  if (!registryOptions?.validator)
    throw Error("Cannot read registry validator");
  if (infos[3]) await db.command({ collMod: names[3], ...registryOptions });
  else await db.createCollection(names[3], registryOptions);
  console.log(JSON.stringify({ applied: ["017", "018"], backup: backupPath }));
} finally {
  await client.close();
}
