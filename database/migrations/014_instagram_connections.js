/* global db */
(() => {
  const timestamp = { bsonType: ["int", "long", "double"], minimum: 0 };
  const schema = {
    bsonType: "object",
    required: [
      "_id",
      "revision",
      "attempt",
      "connection",
      "pendingRevocations",
    ],
    additionalProperties: false,
    properties: {
      _id: { bsonType: "string" },
      revision: { bsonType: ["int", "long", "double"], minimum: 1 },
      attempt: {
        bsonType: ["object", "null"],
        required: ["stateHash", "sessionHash", "expiresAt", "returnPath"],
        additionalProperties: false,
        properties: {
          stateHash: { bsonType: "string", pattern: "^[a-f0-9]{64}$" },
          sessionHash: { bsonType: "string", pattern: "^[a-f0-9]{64}$" },
          expiresAt: timestamp,
          returnPath: { bsonType: "string" },
        },
      },
      connection: {
        bsonType: ["object", "null"],
        required: [
          "id",
          "accountId",
          "subjectId",
          "username",
          "businessId",
          "configId",
          "encryptedToken",
          "expiresAt",
          "status",
          "checkedAt",
        ],
        additionalProperties: false,
        properties: {
          id: { bsonType: "string" },
          accountId: { bsonType: "string", pattern: "^[0-9]+$" },
          subjectId: { bsonType: "string", pattern: "^[0-9]+$" },
          username: { bsonType: "string" },
          businessId: { bsonType: "string" },
          configId: { bsonType: "string" },
          encryptedToken: { bsonType: "string", minLength: 40 },
          expiresAt: {
            bsonType: ["int", "long", "double", "null"],
            minimum: 0,
          },
          status: { enum: ["connected", "reconnect_required"] },
          checkedAt: timestamp,
        },
      },
      pendingRevocations: {
        bsonType: "array",
        maxItems: 4,
        items: {
          bsonType: "object",
          required: ["id", "encryptedToken"],
          additionalProperties: false,
          properties: {
            id: { bsonType: "string" },
            encryptedToken: { bsonType: "string", minLength: 40 },
          },
        },
      },
    },
  };
  const name = "instagram_connections";
  if (!db.getCollectionNames().includes(name))
    db.createCollection(name, { validator: { $jsonSchema: schema } });
  else
    db.runCommand({
      collMod: name,
      validator: { $jsonSchema: schema },
      validationLevel: "strict",
      validationAction: "error",
    });
  db.getCollection(name).createIndex(
    { "connection.accountId": 1 },
    { sparse: true },
  );
  db.getCollection(name).createIndex(
    { "connection.subjectId": 1 },
    { sparse: true },
  );
})();
