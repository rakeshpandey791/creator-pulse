/* global db */

(() => {
  const uuid = { bsonType: "string", pattern: "^[0-9a-fA-F-]{36}$" };
  const generationAssetId = {
    bsonType: "string",
    pattern: "^[0-9a-fA-F-]{36}(:script|:cta|:hook:[0-9]+)?$",
  };
  const generationAssetLanguage = {
    anyOf: [
      uuid,
      { enum: ["hi", "hinglish", "bho", "pa", "bgc", "te", "kn", "en"] },
    ],
  };
  const pilotDraftGrounding = {
    bsonType: "object",
    required: [
      "coverage",
      "limitations",
      "sources",
      "scriptAssetId",
      "scriptSha256",
      "claims",
      "reviewNotes",
    ],
    properties: {
      coverage: { enum: ["supported", "limited"] },
      limitations: {
        bsonType: "array",
        maxItems: 7,
        items: {
          enum: [
            "outside_pilot",
            "out_of_scope",
            "no_match",
            "stale",
            "conflicting",
            "broader_scope",
            "source_outage",
          ],
        },
      },
      sources: {
        bsonType: "array",
        minItems: 1,
        maxItems: 3,
        items: {
          bsonType: "object",
          required: [
            "id",
            "url",
            "title",
            "publisher",
            "summary",
            "publishedAt",
            "reviewedAt",
            "observedAt",
            "scope",
          ],
          properties: {
            id: uuid,
            url: { bsonType: "string", pattern: "^https://" },
            summary: { bsonType: "string", minLength: 1, maxLength: 600 },
            scope: {
              bsonType: "object",
              required: ["kind"],
              properties: { kind: { enum: ["global"] } },
            },
          },
        },
      },
      scriptAssetId: generationAssetId,
      scriptSha256: { bsonType: "string", pattern: "^[0-9a-f]{64}$" },
      claims: {
        bsonType: "array",
        minItems: 1,
        maxItems: 3,
        items: {
          bsonType: "object",
          required: ["sourceId", "excerpt", "start", "end"],
          properties: {
            sourceId: uuid,
            excerpt: { bsonType: "string", minLength: 1, maxLength: 600 },
            start: { bsonType: "int", minimum: 0 },
            end: { bsonType: "int", minimum: 1 },
          },
        },
      },
      reviewNotes: {
        bsonType: "array",
        maxItems: 6,
        items: {
          bsonType: "object",
          required: ["reason"],
          properties: {
            reason: { enum: ["unverified_claim", "unresolved_statement"] },
            text: { bsonType: "string", minLength: 1, maxLength: 500 },
          },
        },
      },
    },
  };

  for (const [name, properties] of [
    [
      "idea_assets",
      { _id: generationAssetId, languageId: generationAssetLanguage },
    ],
    [
      "ai_operations",
      {
        resultAssetIds: { bsonType: "array", items: generationAssetId },
        pilotGrounding: pilotDraftGrounding,
      },
    ],
  ]) {
    const validator = db.getCollectionInfos({ name })[0]?.options?.validator;
    if (!validator?.$jsonSchema) throw Error("Apply migration 001 before 012");
    Object.assign(validator.$jsonSchema.properties, properties);
    if (db.runCommand({ collMod: name, validator }).ok !== 1)
      throw Error(`Could not update ${name} for checked drafts`);
  }
})();
