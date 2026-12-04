/* global db */
(() => {
  for (const name of ["video_projects", "video_exports"]) {
    const validator = db.getCollectionInfos({ name })[0]?.options?.validator;
    if (!validator?.$jsonSchema)
      throw Error("Apply migrations 002–008 before 009");
    const project =
      name === "video_projects"
        ? validator.$jsonSchema
        : validator.$jsonSchema.properties.manifest.properties.project;
    const assets =
      project.properties.storyboard?.properties.beats.items.properties.assetKey
        .enum;
    if (!assets) throw Error("Storyboard validator missing");
    if (!assets.includes("search")) assets.push("search");
    if (
      db.runCommand({
        collMod: name,
        validator,
        validationLevel: "strict",
        validationAction: "error",
      }).ok !== 1
    )
      throw Error("Search diagram migration failed");
  }
})();
