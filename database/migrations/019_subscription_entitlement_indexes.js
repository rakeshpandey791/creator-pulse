/* global db */

(() => {
  const subscriptions = db.getCollection("creator_subscriptions");
  subscriptions.createIndex(
    { provider: 1, providerSubscriptionId: 1 },
    {
      name: "creator_subscriptions_external_id",
      unique: true,
      partialFilterExpression: { providerSubscriptionId: { $type: "string" } },
    },
  );
  subscriptions.createIndex(
    { creatorId: 1, periodStart: 1 },
    {
      name: "creator_subscriptions_internal_period",
      unique: true,
      partialFilterExpression: { provider: "internal" },
    },
  );

  // A compound sparse index still includes records with a provider and no ID.
  const legacyName = "provider_1_providerSubscriptionId_1";
  const legacyIndex = subscriptions
    .getIndexes()
    .find(
      (index) =>
        index.name === legacyName &&
        index.unique === true &&
        index.sparse === true &&
        index.key.provider === 1 &&
        index.key.providerSubscriptionId === 1,
    );
  if (legacyIndex) subscriptions.dropIndex(legacyName);
})();
