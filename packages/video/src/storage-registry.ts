import type { Db } from "mongodb";
export type StorageContext = {
  owner: string;
  project: string;
  kind: "upload" | "narration" | "export";
  mimeType?: string;
  expiresAt?: string;
  migrating?: boolean;
};
export type StoredObject = Omit<StorageContext, "migrating"> & {
  key: string;
  backend: "r2";
  bucket: string;
  objectKey: string;
  bytes: number;
  sha256: string;
  createdAt: number;
  state: "writing" | "ready" | "deleting";
  migrated?: boolean;
  writerToken?: string;
  writerExpiresAt?: number;
};
export type StorageState = {
  _id: "storage";
  version: number;
  usage?: { month: string; requests: number; links: number };
  objects: Record<string, StoredObject>;
  links: Record<string, { at: number; count: number }>;
};
export const emptyStorageState = (): StorageState => ({
  _id: "storage",
  version: 0,
  objects: {},
  links: {},
});
export interface StorageRegistry {
  snapshot(): Promise<StorageState>;
  atomic<T>(change: (state: StorageState) => T): Promise<T>;
}
export class MemoryStorageRegistry implements StorageRegistry {
  private value = emptyStorageState();
  async snapshot() {
    return structuredClone(this.value);
  }
  async atomic<T>(change: (state: StorageState) => T) {
    const next = structuredClone(this.value);
    const result = change(next);
    next.version++;
    this.value = next;
    return result;
  }
}
export class MongoStorageRegistry implements StorageRegistry {
  constructor(private db: Db) {}
  async snapshot() {
    return (
      (await this.db
        .collection<StorageState>("video_storage_control")
        .findOne({ _id: "storage" })) ?? emptyStorageState()
    );
  }
  async atomic<T>(change: (state: StorageState) => T) {
    const collection = this.db.collection<StorageState>(
      "video_storage_control",
    );
    for (let retry = 0; retry < 32; retry++) {
      const current = await this.snapshot();
      const next = structuredClone(current);
      const result = change(next);
      next.version++;
      if (
        Buffer.byteLength(JSON.stringify(next)) > 8 * 1024 ** 2 ||
        Object.keys(next.objects).length > 10000
      )
        throw Error("Video storage inventory is full");
      const exists = await collection.findOne(
        { _id: "storage" },
        { projection: { version: 1 } },
      );
      if (!exists) {
        try {
          await collection.insertOne(next);
          return result;
        } catch (e) {
          if (!(e && typeof e === "object" && "code" in e && e.code === 11000))
            throw e;
        }
      } else if (
        (
          await collection.replaceOne(
            { _id: "storage", version: current.version },
            next,
          )
        ).modifiedCount
      )
        return result;
    }
    throw Error("Video storage is busy; try again shortly");
  }
}

/** CAS on the registry preserves UUIDs in frozen manifests; local source bytes are retained. */
export async function activateStorageCopy(
  registry: StorageRegistry,
  sourceKey: string,
  copyKey: string,
  expected: { owner: string; project: string; sha256: string },
) {
  return registry.atomic((state) => {
    if (state.objects[sourceKey])
      throw Error("Another migration won; inventory again");
    const copy = state.objects[copyKey];
    if (
      !copy ||
      copy.state !== "ready" ||
      copy.owner !== expected.owner ||
      copy.project !== expected.project ||
      copy.sha256 !== expected.sha256
    )
      throw Error("Cloud copy is not verified for this media");
    state.objects[sourceKey] = { ...copy, key: sourceKey, migrated: true };
    delete state.objects[copyKey];
  });
}
export async function rollbackStorageCopy(
  registry: StorageRegistry,
  sourceKey: string,
  expected: StoredObject,
) {
  return registry.atomic((state) => {
    const current = state.objects[sourceKey];
    if (
      !current?.migrated ||
      current.state !== "ready" ||
      JSON.stringify(current) !== JSON.stringify(expected)
    )
      throw Error("Storage location changed; inventory again");
    const detached = current.objectKey.split("/").at(-1)!;
    if (state.objects[detached]) throw Error("Rollback copy already exists");
    state.objects[detached] = {
      ...current,
      key: detached,
      migrated: false,
      createdAt: Date.now(),
    };
    delete state.objects[sourceKey];
  });
}
