/* global db */
(() => {
  const text = (maxLength) => ({ bsonType: "string", maxLength });
  const object = {
    bsonType: "object",
    additionalProperties: false,
    required: [
      "key",
      "backend",
      "bucket",
      "objectKey",
      "owner",
      "project",
      "kind",
      "bytes",
      "sha256",
      "createdAt",
      "state",
    ],
    properties: {
      key: { bsonType: "string", pattern: "^[a-f0-9-]{36}\\.bin$" },
      backend: { enum: ["r2"] },
      bucket: text(63),
      objectKey: text(512),
      owner: text(36),
      project: text(36),
      kind: { enum: ["upload", "narration", "export"] },
      bytes: {
        bsonType: ["int", "long", "double"],
        minimum: 1,
        maximum: 67108864,
      },
      sha256: { bsonType: "string", pattern: "^[a-f0-9]{64}$" },
      createdAt: { bsonType: ["long", "double"] },
      state: { enum: ["writing", "ready", "deleting"] },
      expiresAt: text(40),
      mimeType: text(100),
      migrated: { bsonType: "bool" },
      writerToken: text(36),
      writerExpiresAt: { bsonType: ["long", "double"], minimum: 0 },
    },
  };
  const options = {
    validator: {
      $jsonSchema: {
        bsonType: "object",
        additionalProperties: false,
        required: ["_id", "version", "objects", "links"],
        properties: {
          _id: { enum: ["storage"] },
          usage: {
            bsonType: "object",
            required: ["month", "requests", "links"],
            additionalProperties: false,
            properties: {
              month: { bsonType: "string", pattern: "^[0-9]{4}-[0-9]{2}$" },
              requests: { bsonType: ["int", "long", "double"], minimum: 0 },
              links: { bsonType: ["int", "long", "double"], minimum: 0 },
            },
          },
          version: { bsonType: ["int", "long", "double"], minimum: 0 },
          objects: {
            bsonType: "object",
            maxProperties: 10000,
            additionalProperties: object,
          },
          links: {
            bsonType: "object",
            maxProperties: 10000,
            additionalProperties: {
              bsonType: "object",
              required: ["at", "count"],
              properties: {
                at: { bsonType: ["long", "double"] },
                count: { bsonType: ["int", "long", "double"], minimum: 0 },
              },
              additionalProperties: false,
            },
          },
        },
      },
    },
    validationLevel: "strict",
    validationAction: "error",
  };
  const result = db.getCollectionInfos({ name: "video_storage_control" }).length
    ? db.runCommand({ collMod: "video_storage_control", ...options })
    : db.createCollection("video_storage_control", options);
  if (result.ok !== 1) throw Error("R2 storage registry migration failed");
})();
