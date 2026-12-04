/* global db */
(() => {
  const id = {
    bsonType: "string",
    pattern: "^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$",
  };
  const time = {
    bsonType: "string",
    pattern: "^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.]+Z$",
  };
  const integer = (maximum) => ({
    bsonType: ["int", "long", "double"],
    minimum: 0,
    maximum,
    multipleOf: 1,
  });
  const digest = { bsonType: "string", pattern: "^[a-f0-9]{64}$" };
  const key = { bsonType: "string", pattern: "^[a-f0-9-]{36}\\.bin$" };
  const object = (properties, required = Object.keys(properties)) => ({
    bsonType: "object",
    properties,
    ...(required.length ? { required } : {}),
    additionalProperties: false,
  });
  const media = db.getCollectionInfos({ name: "video_media" })[0]?.options
    ?.validator?.$jsonSchema;
  if (!media) throw new Error("Run video schema migration 002 before 003");
  const job = object(
    {
      _id: id,
      creatorId: id,
      projectId: id,
      kind: { enum: ["narration", "export"] },
      idempotencyKey: { bsonType: "string", pattern: "^[a-zA-Z0-9_-]{8,100}$" },
      inputHash: digest,
      period: { bsonType: "string", pattern: "^[0-9]{4}-[0-9]{2}$" },
      status: {
        enum: [
          "staging",
          "queued",
          "normalizing",
          "transcribing",
          "rendering",
          "review_required",
          "succeeded",
          "failed",
          "cancelled",
        ],
      },
      attempts: integer(3),
      createdAt: time,
      updatedAt: time,
      expiresAt: time,
      request: object(
        {
          exportId: id,
          manifestHash: digest,
          rawKey: key,
          rawHash: digest,
          bytes: integer(10485760),
          mimeType: {
            enum: ["audio/wav", "audio/webm", "audio/mp4", "audio/mpeg"],
          },
          language: { bsonType: "string", maxLength: 80 },
          scriptRevisionId: id,
          expectedDurationSeconds: {
            bsonType: ["int", "long", "double"],
            minimum: 30,
            maximum: 60,
          },
        },
        [],
      ),
      exportIds: { bsonType: "array", maxItems: 20, items: id },
      leaseToken: id,
      leaseUntil: time,
      nextAttemptAt: time,
      cancelRequested: { bsonType: "bool" },
      progress: object({
        completed: integer(1800),
        total: integer(1800),
        unit: { enum: ["frames"] },
      }),
      output: media,
      draft: { bsonType: "object" },
      error: object({
        code: { bsonType: "string", maxLength: 40 },
        message: { bsonType: "string", maxLength: 300 },
      }),
    },
    [
      "_id",
      "creatorId",
      "projectId",
      "kind",
      "idempotencyKey",
      "inputHash",
      "period",
      "status",
      "attempts",
      "createdAt",
      "updatedAt",
      "expiresAt",
      "request",
      "exportIds",
    ],
  );
  const options = {
    validator: {
      $jsonSchema: object({
        _id: { enum: ["pilot"] },
        version: integer(Number.MAX_SAFE_INTEGER),
        jobs: { bsonType: "array", maxItems: 100, items: job },
        counts: {
          bsonType: "object",
          maxProperties: 10000,
          additionalProperties: integer(Number.MAX_SAFE_INTEGER),
        },
        purging: { bsonType: "array", maxItems: 100, items: id },
      }),
    },
    validationLevel: "strict",
    validationAction: "error",
  };
  const result = db.getCollectionInfos({ name: "video_job_control" }).length
    ? db.runCommand({ collMod: "video_job_control", ...options })
    : db.createCollection("video_job_control", options);
  if (result.ok !== 1) throw new Error("Video job migration failed");
})();
