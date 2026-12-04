/* global db */

db.languages.updateOne(
  { _id: "6f4e5c8b-3f7b-4f2a-9b31-000000000008" },
  {
    $setOnInsert: {
      code: "en",
      name: "English",
      script: "Latin",
      supportsHinglish: false,
      isActive: true,
      sortOrder: 7,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  },
  { upsert: true },
);
