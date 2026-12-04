/* global db */
const instagramMediaGrantId = {
  bsonType: "string",
  pattern:
    "^[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}$",
};
const instagramMediaGrantHash = {
  bsonType: "string",
  pattern: "^[0-9a-f]{64}$",
};
const instagramMediaGrantValidator = {
  $jsonSchema: {
    bsonType: "object",
    required: [
      "_id",
      "owner",
      "jobId",
      "projectId",
      "exportId",
      "connectionId",
      "sourceSha256",
      "mediaId",
      "expiresAt",
    ],
    additionalProperties: false,
    properties: {
      _id: instagramMediaGrantHash,
      owner: instagramMediaGrantId,
      jobId: instagramMediaGrantId,
      attemptId: instagramMediaGrantId,
      projectId: instagramMediaGrantId,
      exportId: instagramMediaGrantId,
      connectionId: instagramMediaGrantId,
      sourceSha256: instagramMediaGrantHash,
      mediaId: instagramMediaGrantId,
      expiresAt: { bsonType: "date" },
    },
  },
};
if (!db.getCollectionNames().includes("instagram_media_grants")) {
  db.createCollection("instagram_media_grants", {
    validator: instagramMediaGrantValidator,
  });
} else {
  db.runCommand({
    collMod: "instagram_media_grants",
    validator: instagramMediaGrantValidator,
    validationAction: "error",
    validationLevel: "strict",
  });
}
const instagramMediaGrants = db.getCollection("instagram_media_grants");
instagramMediaGrants.createIndex(
  { expiresAt: 1 },
  { name: "instagram_grant_expiry", expireAfterSeconds: 0 },
);
instagramMediaGrants.createIndex(
  { owner: 1, jobId: 1 },
  { name: "instagram_grant_job" },
);
