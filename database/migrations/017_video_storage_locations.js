/* global db */
(() => {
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
  for (const name of ["video_media", "video_exports", "video_job_control"]) {
    const validator = db.getCollectionInfos({ name })[0]?.options?.validator;
    if (!validator?.$jsonSchema)
      throw Error("Apply video migrations before 017");
    const schema =
      name === "video_media"
        ? validator.$jsonSchema
        : name === "video_exports"
          ? validator.$jsonSchema.properties.manifest.properties.narration
          : validator.$jsonSchema.properties.jobs.items.properties.output;
    schema.properties.storageLocation = location;
    const result = db.runCommand({
      collMod: name,
      validator,
      validationLevel: "strict",
      validationAction: "error",
    });
    if (result.ok !== 1)
      throw Error(`Could not update ${name} storage locations`);
  }
})();
