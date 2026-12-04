import type { Db } from "mongodb";

export type InstagramConnection = {
  id: string;
  accountId: string;
  subjectId: string;
  username: string;
  businessId: string;
  configId: string;
  encryptedToken: string;
  expiresAt: number | null;
  status: "connected" | "reconnect_required";
  checkedAt: number;
};
export type InstagramAttempt = {
  stateHash: string;
  sessionHash: string;
  expiresAt: number;
  returnPath: string;
};
export type InstagramRecord = {
  _id: string;
  revision: number;
  attempt: InstagramAttempt | null;
  connection: InstagramConnection | null;
  pendingRevocations: Array<{ id: string; encryptedToken: string }>;
};
export interface InstagramStore {
  read(owner: string): Promise<InstagramRecord>;
  ownersForSubject(subjectId: string): Promise<string[]>;
  replace(value: InstagramRecord, expectedRevision: number): Promise<boolean>;
}
const empty = (owner: string): InstagramRecord => ({
  _id: owner,
  revision: 0,
  attempt: null,
  connection: null,
  pendingRevocations: [],
});
export class MemoryInstagramStore implements InstagramStore {
  private records = new Map<string, InstagramRecord>();
  async ownersForSubject(subjectId: string) {
    return [...this.records.values()]
      .filter((r) => r.connection?.subjectId === subjectId)
      .map((r) => r._id);
  }
  async read(owner: string) {
    return structuredClone(this.records.get(owner) ?? empty(owner));
  }
  async replace(value: InstagramRecord, expectedRevision: number) {
    if ((this.records.get(value._id)?.revision ?? 0) !== expectedRevision)
      return false;
    this.records.set(value._id, structuredClone(value));
    return true;
  }
}
export class MongoInstagramStore implements InstagramStore {
  constructor(private db: Db) {}
  async ownersForSubject(subjectId: string) {
    return (
      await this.db
        .collection<InstagramRecord>("instagram_connections")
        .find({ "connection.subjectId": subjectId }, { projection: { _id: 1 } })
        .toArray()
    ).map((r) => r._id);
  }
  async read(owner: string) {
    return (
      (await this.db
        .collection<InstagramRecord>("instagram_connections")
        .findOne({ _id: owner })) ?? empty(owner)
    );
  }
  async replace(value: InstagramRecord, expectedRevision: number) {
    const rows = this.db.collection<InstagramRecord>("instagram_connections");
    if (expectedRevision === 0) {
      try {
        await rows.insertOne(value);
        return true;
      } catch (error) {
        if ((error as { code?: number }).code === 11000) return false;
        throw error;
      }
    }
    return (
      (
        await rows.replaceOne(
          { _id: value._id, revision: expectedRevision },
          value,
        )
      ).matchedCount === 1
    );
  }
}
