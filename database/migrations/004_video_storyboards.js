/* global db */
// Additive, rerunnable: existing v1 projects/exports remain valid and are not rewritten.
(() => {
  const str = (maxLength) => ({ bsonType: "string", maxLength, minLength: 1 });
  const number = {
    bsonType: ["int", "long", "double"],
    minimum: 0,
    maximum: 12000,
    multipleOf: 1,
  };
  const object = (properties) => ({
    bsonType: "object",
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  });
  const sha = { bsonType: "string", pattern: "^[a-f0-9]{64}$" };
  const board = object({
    version: { enum: ["storyboard-v2"] },
    cacheKey: sha,
    sourceHash: sha,
    mode: { enum: ["ai", "fallback"] },
    provider: { enum: ["groq", "gemini", "none"] },
    timing: { enum: ["provisional", "phrase_aligned", "custom"] },
    narrationHash: { anyOf: [sha, { bsonType: "null" }] },
    phraseRefs: {
      bsonType: "array",
      maxItems: 8,
      items: { bsonType: "array", maxItems: 120, items: str(64) },
    },
    beats: {
      bsonType: "array",
      minItems: 1,
      maxItems: 8,
      items: object({
        sourceStart: number,
        sourceEnd: number,
        title: str(32),
        labels: { bsonType: "array", maxItems: 4, items: str(32) },
        template: {
          enum: ["opening", "steps", "comparison", "timeline", "closing"],
        },
        assetKey: {
          enum: [
            "none",
            "phone",
            "notebook",
            "ingredients",
            "savings",
            "sequence",
          ],
        },
      }),
    },
  });
  for (const name of ["video_projects", "video_exports"]) {
    const info = db.getCollectionInfos({ name })[0];
    const validator = info?.options?.validator;
    if (!validator?.$jsonSchema)
      throw new Error("Apply migration 002 before 004");
    const schema = validator.$jsonSchema;
    const project =
      name === "video_projects"
        ? schema
        : schema.properties.manifest.properties.project;
    project.properties.storyboard = board;
    const result = db.runCommand({
      collMod: name,
      validator,
      validationLevel: "strict",
      validationAction: "error",
    });
    if (result.ok !== 1) throw new Error("Storyboard schema update failed");
  }
  db.video_projects.createIndex(
    { creatorId: 1, "storyboard.cacheKey": 1 },
    {
      name: "video_storyboard_owner_cache",
      partialFilterExpression: { "storyboard.cacheKey": { $type: "string" } },
    },
  );
})();
