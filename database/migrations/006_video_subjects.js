/* global db */
// Extend only the validated illustration registry; historical exports/records stay untouched.
(() => {
  for (const name of ["video_projects", "video_exports"]) {
    const info = db.getCollectionInfos({ name })[0],
      validator = info?.options?.validator;
    if (!validator?.$jsonSchema)
      throw new Error("Apply migrations 002–005 before 006");
    const schema = validator.$jsonSchema,
      project =
        name === "video_projects"
          ? schema
          : schema.properties.manifest.properties.project;
    const assets =
      project.properties.storyboard?.properties.beats.items.properties.assetKey
        .enum;
    if (!assets) throw new Error("Apply migration 004 before 006");
    if (!assets.includes("monkey")) assets.push("monkey");
    const result = db.runCommand({
      collMod: name,
      validator,
      validationLevel: "strict",
      validationAction: "error",
    });
    if (result.ok !== 1) throw new Error("Subject registry migration failed");
  }
})();
