/* global db */
// Independent, rerunnable additive migration; ISO timestamps use explicit retention jobs, not TTL.
(() => {
  const id = {
    bsonType: "string",
    pattern: "^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$",
  };
  const timestamp = {
    bsonType: "string",
    pattern: "^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.]+Z$",
  };
  const text = (maxLength) => ({ bsonType: "string", minLength: 1, maxLength });
  const number = (minimum, maximum) => ({
    bsonType: ["int", "long", "double"],
    minimum,
    maximum,
  });
  const revision = {
    bsonType: ["int", "long", "double"],
    minimum: 1,
    multipleOf: 1,
  };
  const hash = { bsonType: "string", pattern: "^[a-f0-9]{64}$" };
  const nullableId = { anyOf: [id, { bsonType: "null" }] };
  const object = (properties) => ({
    bsonType: "object",
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  });
  const script = object({
    _id: id,
    schemaVersion: { enum: [1] },
    creatorId: id,
    ideaId: id,
    generationId: id,
    assetId: {
      ...id,
      pattern: "^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}(:script)?$",
    },
    sourceHash: hash,
    content: text(12000),
    language: text(80),
    durationSeconds: number(30, 60),
    approvedAt: timestamp,
  });
  const scene = object({
    id: { ...text(64), pattern: "^[a-zA-Z0-9_-]+$" },
    template: {
      enum: ["opening", "steps", "comparison", "timeline", "closing"],
    },
    start: number(0, 60),
    end: number(0, 60),
    title: text(120),
    labels: { bsonType: "array", maxItems: 6, items: text(80) },
  });
  const caption = object({
    id: { ...text(64), pattern: "^[a-zA-Z0-9_-]+$" },
    start: number(0, 60),
    end: number(0, 60),
    text: text(160),
  });
  const project = object({
    _id: id,
    schemaVersion: { enum: [1] },
    creatorId: id,
    scriptRevisionId: id,
    script,
    revision,
    templateVersion: { enum: ["saffron-v1"] },
    scenes: { bsonType: "array", maxItems: 12, items: scene },
    captions: { bsonType: "array", maxItems: 120, items: caption },
    narrationMediaId: nullableId,
    createdAt: timestamp,
    updatedAt: timestamp,
  });
  const media = object({
    _id: id,
    schemaVersion: { enum: [1] },
    creatorId: id,
    projectId: id,
    kind: { enum: ["narration", "export"] },
    storageKey: { bsonType: "string", pattern: "^[a-f0-9-]{36}\\.bin$" },
    mimeType: { enum: ["audio/wav", "video/mp4"] },
    bytes: { ...number(1, 64 * 1024 * 1024), multipleOf: 1 },
    sha256: hash,
    durationSeconds: number(30, 60),
    createdAt: timestamp,
    expiresAt: timestamp,
  });
  const output = object({
    _id: id,
    schemaVersion: { enum: [1] },
    creatorId: id,
    projectId: id,
    projectRevision: revision,
    idempotencyKey: { ...text(100), pattern: "^[a-zA-Z0-9_-]{8,100}$" },
    manifestHash: hash,
    manifest: object({
      project,
      narration: media,
      width: { enum: [720] },
      height: { enum: [1280] },
      fps: { enum: [30] },
    }),
    status: {
      enum: [
        "prepared",
        "queued",
        "rendering",
        "succeeded",
        "failed",
        "cancelled",
      ],
    },
    outputMediaId: nullableId,
    createdAt: timestamp,
    updatedAt: timestamp,
  });
  for (const [name, schema, indexes] of [
    [
      "video_script_revisions",
      script,
      [
        {
          key: { creatorId: 1, ideaId: 1, approvedAt: -1 },
          name: "video_script_owner",
        },
      ],
    ],
    [
      "video_projects",
      project,
      [
        { key: { creatorId: 1, updatedAt: -1 }, name: "video_project_owner" },
        {
          key: { creatorId: 1, createdAt: -1, _id: -1 },
          name: "video_project_library",
        },
        {
          key: { creatorId: 1, scriptRevisionId: 1 },
          name: "video_project_source",
        },
      ],
    ],
    [
      "video_media",
      media,
      [
        {
          key: { creatorId: 1, projectId: 1, _id: 1 },
          name: "video_media_owner",
        },
        {
          key: { storageKey: 1 },
          unique: true,
          name: "video_media_storage_unique",
        },
        { key: { expiresAt: 1 }, name: "video_media_retention" },
      ],
    ],
    [
      "video_exports",
      output,
      [
        {
          key: { creatorId: 1, projectId: 1, idempotencyKey: 1 },
          unique: true,
          name: "video_export_idempotency",
        },
        {
          key: { creatorId: 1, projectId: 1, createdAt: -1 },
          name: "video_export_owner",
        },
      ],
    ],
  ]) {
    const options = {
      validator: { $jsonSchema: schema },
      validationLevel: "strict",
      validationAction: "error",
    };
    const result = db.getCollectionInfos({ name }).length
      ? db.runCommand({ collMod: name, ...options })
      : db.createCollection(name, options);
    if (result.ok !== 1) throw new Error(`Video migration failed: ${name}`);
    indexes.forEach((index) => {
      const { key, ...options } = index;
      db.getCollection(name).createIndex(key, options);
    });
  }
})();
