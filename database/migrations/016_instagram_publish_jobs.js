/* global db */
(() => {
  const name = "instagram_publish_jobs";
  const uuid = {
    bsonType: "string",
    pattern:
      "^[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}$",
  };
  const digest = { bsonType: "string", pattern: "^[a-f0-9]{64}$" };
  const timestamp = { bsonType: ["int", "long", "double"], minimum: 0 };
  const providerId = { bsonType: "string", pattern: "^[0-9]{1,32}$" };
  const nullable = (value) => ({ anyOf: [value, { bsonType: "null" }] });
  const fields = {
    _id: uuid,
    owner: uuid,
    projectId: uuid,
    exportId: uuid,
    mediaId: uuid,
    connectionId: uuid,
    attemptId: uuid,
    sourceSha256: digest,
    accountId: providerId,
    businessId: providerId,
    username: { bsonType: "string", pattern: "^[A-Za-z0-9_.]{1,30}$" },
    shareToFeed: { bsonType: "bool" },
    caption: { bsonType: "string", maxLength: 4400 },
    fingerprint: digest,
    requests: {
      bsonType: "array",
      minItems: 1,
      maxItems: 64,
      items: {
        bsonType: "object",
        required: ["key", "fingerprint"],
        additionalProperties: false,
        properties: {
          key: { bsonType: "string", pattern: "^[A-Za-z0-9_-]{8,100}$" },
          fingerprint: digest,
        },
      },
    },
    status: {
      enum: [
        "queued",
        "creating",
        "processing",
        "publishing",
        "checking",
        "published",
        "failed",
        "expired",
        "reconnect_required",
      ],
    },
    failure: {
      enum: [
        null,
        "connection_changed",
        "export_unavailable",
        "quota_reached",
        "rate_limited",
        "integration_unavailable",
        "container_failed",
        "container_unknown",
        "container_expired",
        "processing_timeout",
        "checking_needed",
      ],
    },
    retryable: { bsonType: "bool" },
    containerId: nullable(providerId),
    receipt: nullable({
      bsonType: "object",
      required: ["mediaId", "permalink", "confirmedAt"],
      additionalProperties: false,
      properties: {
        mediaId: nullable(providerId),
        permalink: nullable({ bsonType: "string", maxLength: 300 }),
        confirmedAt: { bsonType: "string" },
      },
    }),
    version: timestamp,
    polls: timestamp,
    nextRunAt: nullable(timestamp),
    createdAt: timestamp,
    updatedAt: timestamp,
    leaseId: nullable(uuid),
    leaseUntil: timestamp,
  };
  const validator = {
    $jsonSchema: {
      bsonType: "object",
      required: Object.keys(fields),
      additionalProperties: false,
      properties: fields,
    },
  };
  if (db.getCollectionNames().includes(name))
    db.runCommand({
      collMod: name,
      validator,
      validationAction: "error",
      validationLevel: "strict",
    });
  else db.createCollection(name, { validator });
  const jobs = db.getCollection(name);
  jobs.createIndex(
    { owner: 1, exportId: 1, accountId: 1 },
    { unique: true, name: "instagram_publish_destination" },
  );
  jobs.createIndex(
    { owner: 1, "requests.key": 1 },
    { unique: true, name: "instagram_publish_idempotency" },
  );
  jobs.createIndex(
    { nextRunAt: 1, leaseUntil: 1 },
    {
      name: "instagram_publish_due",
      partialFilterExpression: { nextRunAt: { $gte: 0 } },
    },
  );
  jobs.createIndex(
    { owner: 1, projectId: 1, exportId: 1, createdAt: -1 },
    { name: "instagram_publish_history" },
  );
})();
