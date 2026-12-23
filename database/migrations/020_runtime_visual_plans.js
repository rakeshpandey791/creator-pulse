/* global db */
(() => {
  const object = (properties) => ({
    bsonType: "object",
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  });
  const visual = object({
    layout: { enum: ["focus", "flow", "comparison", "change", "cycle"] },
    nodes: {
      bsonType: "array",
      minItems: 1,
      maxItems: 3,
      items: object({
        quote: { bsonType: "string", minLength: 1, maxLength: 32 },
        glyph: {
          enum: [
            "shape",
            "person",
            "group",
            "document",
            "device",
            "clock",
            "place",
            "book",
            "message",
            "network",
            "shield",
            "sun",
            "cloud",
            "drop",
            "plant",
            "box",
            "gear",
            "link",
            "target",
            "signal",
            "search",
            "lock",
            "battery",
            "spark",
            "calendar",
            "wallet",
            "lens",
            "flag",
          ],
        },
      }),
    },
  });
  const changes = ["video_projects", "video_exports"].map((name) => {
    const validator = db.getCollectionInfos({ name })[0]?.options?.validator;
    const schema = validator?.$jsonSchema;
    const project =
      name === "video_projects"
        ? schema
        : schema?.properties?.manifest?.properties?.project;
    const beat = project?.properties?.storyboard?.properties?.beats?.items;
    if (!beat?.properties)
      throw Error("Storyboard validator missing for " + name);
    beat.properties.visual = visual;
    return { name, validator };
  });
  for (const { name, validator } of changes) {
    const result = db.runCommand({
      collMod: name,
      validator,
      validationLevel: "strict",
      validationAction: "error",
    });
    if (result.ok !== 1)
      throw Error("Visual plan schema update failed for " + name);
  }
})();
