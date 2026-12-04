/* global db */
(() => {
  const object = (properties, required = Object.keys(properties)) => ({
    bsonType: "object",
    properties,
    required,
    additionalProperties: false,
  });
  const text = (maxLength) => ({ bsonType: "string", maxLength });
  const num = (maximum = Number.MAX_SAFE_INTEGER) => ({
    bsonType: ["int", "long", "double"],
    minimum: 0,
    maximum,
  });
  const digest = { bsonType: "string", pattern: "^[a-f0-9]{64}$" };
  const provenance = object({
    source: { enum: ["elevenlabs"] },
    voiceId: text(80),
    modelId: text(80),
    speed: { enum: [0.9, 1, 1.1] },
    scriptRevisionId: text(36),
    sourceHash: digest,
    synthesisHash: digest,
    timing: { enum: ["provider_characters", "transcription", "manual"] },
    license: { enum: ["commercial", "noncommercial_test"] },
  });
  const schema = (name) => {
    const v = db.getCollectionInfos({ name })[0]?.options?.validator;
    if (!v?.$jsonSchema)
      throw Error("Apply video migrations 002–006 before 007");
    return v;
  };
  const mediaValidator = schema("video_media");
  mediaValidator.$jsonSchema.properties.synthesis = provenance;
  const exports = schema("video_exports");
  exports.$jsonSchema.properties.manifest.properties.narration.properties.synthesis =
    provenance;
  const jobs = schema("video_job_control");
  jobs.$jsonSchema.properties.jobs.items.properties.output.properties.synthesis =
    provenance;
  for (const [name, validator] of [
    ["video_media", mediaValidator],
    ["video_exports", exports],
    ["video_job_control", jobs],
  ]) {
    if (
      db.runCommand({
        collMod: name,
        validator,
        validationLevel: "strict",
        validationAction: "error",
      }).ok !== 1
    )
      throw Error("Synthesis metadata migration failed");
  }
  const publicMedia = JSON.parse(JSON.stringify(mediaValidator.$jsonSchema));
  delete publicMedia.properties.storageKey;
  publicMedia.required = publicMedia.required.filter((x) => x !== "storageKey");
  const caption =
    exports.$jsonSchema.properties.manifest.properties.project.properties
      .captions;
  const draft = object(
    {
      schemaVersion: { enum: [1] },
      mode: { enum: ["automatic", "manual"] },
      reviewRequired: { enum: [true] },
      requestedLanguage: text(80),
      detectedLanguage: text(80),
      captions: caption,
      transcript: text(12000),
      warnings: { bsonType: "array", maxItems: 20, items: text(500) },
      fallbackReason: text(80),
    },
    [
      "schemaVersion",
      "mode",
      "reviewRequired",
      "requestedLanguage",
      "captions",
      "transcript",
      "warnings",
    ],
  );
  const record = object(
    {
      id: text(36),
      owner: text(36),
      projectId: text(36),
      hash: digest,
      requestKey: text(100),
      characters: num(2500),
      reserved: { bsonType: "bool" },
      provenance,
      status: { enum: ["pending", "ready", "failed", "unknown"] },
      createdAt: text(40),
      message: text(1500),
      media: publicMedia,
      draft,
    },
    [
      "id",
      "owner",
      "projectId",
      "hash",
      "requestKey",
      "characters",
      "reserved",
      "provenance",
      "status",
      "createdAt",
      "message",
    ],
  );
  const options = {
    validator: {
      $jsonSchema: object({
        _id: { enum: ["elevenlabs"] },
        version: num(),
        total: num(),
        owners: {
          bsonType: "object",
          additionalProperties: num(),
          maxProperties: 10000,
        },
        records: { bsonType: "array", maxItems: 500, items: record },
      }),
    },
    validationLevel: "strict",
    validationAction: "error",
  };
  const result = db.getCollectionInfos({ name: "video_synthesis" }).length
    ? db.runCommand({ collMod: "video_synthesis", ...options })
    : db.createCollection("video_synthesis", options);
  if (result.ok !== 1) throw Error("Synthesis control migration failed");
})();
