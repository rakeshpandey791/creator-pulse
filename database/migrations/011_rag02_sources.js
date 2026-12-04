/* global db */

(() => {
  const register = JSON.parse(
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- mongosh loads migration scripts without ES imports.
    require("node:fs").readFileSync(
      "database/reference/rag02-water-cycle.json",
      "utf8",
    ),
  );
  const reviewedAt = new Date(register.reviewedAt);
  for (const source of register.sources) {
    const existing = db.source_documents.findOne({
      $or: [{ _id: source.id }, { canonicalUrl: source.url }],
    });
    if (
      existing &&
      (existing._id !== source.id || existing.canonicalUrl !== source.url)
    )
      throw Error(
        "RAG-02 source register ID or URL conflicts with an existing record",
      );
  }
  // MongoDB cannot index two independent array fields in one document.
  const topics = db.content_topics;
  topics.createIndex({ languageIds: 1, updatedAt: -1 });
  topics.createIndex({ nicheIds: 1, updatedAt: -1 });
  for (const index of topics.getIndexes()) {
    if (
      Object.keys(index.key).length === 3 &&
      index.key.languageIds === 1 &&
      index.key.nicheIds === 1 &&
      index.key.updatedAt === -1
    )
      topics.dropIndex(index.name);
  }
  for (const source of register.sources) {
    db.source_documents.updateOne(
      { _id: source.id },
      {
        $setOnInsert: {
          sourceType: "manual_seed",
          sourceName: "U.S. Geological Survey",
          canonicalUrl: source.url,
          observedAt: reviewedAt,
          publishedAt: new Date(source.publishedAt),
          retrievalStatus: "active",
          createdAt: reviewedAt,
          updatedAt: reviewedAt,
        },
      },
      { upsert: true },
    );
  }
})();
