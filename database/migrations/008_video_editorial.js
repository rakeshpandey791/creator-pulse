/* global db */
(() => {
  const assets = ["inbox", "food", "transport", "calendar", "concept"];
  for (const name of ["video_projects", "video_exports"]) {
    const validator = db.getCollectionInfos({ name })[0]?.options?.validator;
    if (!validator?.$jsonSchema)
      throw Error("Apply migrations 002–007 before 008");
    const project =
      name === "video_projects"
        ? validator.$jsonSchema
        : validator.$jsonSchema.properties.manifest.properties.project;
    if (!project.properties.templateVersion.enum.includes("saffron-v3"))
      project.properties.templateVersion.enum.push("saffron-v3");
    const registry =
      project.properties.storyboard?.properties.beats.items.properties.assetKey
        .enum;
    if (!registry) throw Error("Storyboard validator missing");
    for (const asset of assets)
      if (!registry.includes(asset)) registry.push(asset);
    if (
      db.runCommand({
        collMod: name,
        validator,
        validationLevel: "strict",
        validationAction: "error",
      }).ok !== 1
    )
      throw Error("Editorial video migration failed");
  }
})();
