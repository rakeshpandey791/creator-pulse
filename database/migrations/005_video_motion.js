/* global db */
// Additive opt-in style version: old manifests keep v1 and retain their original rendering.
(() => {
  for (const name of ["video_projects", "video_exports"]) {
    const info = db.getCollectionInfos({ name })[0],
      validator = info?.options?.validator;
    if (!validator?.$jsonSchema)
      throw new Error("Apply migration 002 before 005");
    const schema = validator.$jsonSchema;
    const project =
      name === "video_projects"
        ? schema
        : schema.properties.manifest.properties.project;
    project.properties.templateVersion = { enum: ["saffron-v1", "saffron-v2"] };
    const result = db.runCommand({
      collMod: name,
      validator,
      validationLevel: "strict",
      validationAction: "error",
    });
    if (result.ok !== 1) throw new Error("Motion style schema update failed");
  }
})();
