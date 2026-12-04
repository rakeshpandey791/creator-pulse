/* global db */
(() => {
  for (const name of ["video_projects", "video_exports"]) {
    const validator = db.getCollectionInfos({ name })[0]?.options?.validator;
    if (!validator?.$jsonSchema) throw Error("Apply migration 008 before 013");
    const project =
      name === "video_projects"
        ? validator.$jsonSchema
        : validator.$jsonSchema.properties.manifest.properties.project;
    const versions = project.properties.templateVersion.enum;
    if (!versions.includes("saffron-v4")) versions.push("saffron-v4");
    if (
      db.runCommand({
        collMod: name,
        validator,
        validationLevel: "strict",
        validationAction: "error",
      }).ok !== 1
    )
      throw Error(`Could not update ${name} for the new video style`);
  }
})();
