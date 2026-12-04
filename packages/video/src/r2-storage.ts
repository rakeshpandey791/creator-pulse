import { createHash, randomUUID } from "node:crypto";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { LocalVideoStorage, type VideoJobStorage } from "./job-storage.js";
import {
  MongoStorageRegistry,
  type StorageRegistry,
  type StorageContext,
  type StoredObject,
} from "./storage-registry.js";
import type { Db } from "mongodb";
import type {
  VideoMedia,
  VideoStorageLocation,
} from "@creator-pulse/contracts";
const digest = (bytes: Buffer) =>
  createHash("sha256").update(bytes).digest("hex");
const id = /^[a-f0-9-]{36}$/u,
  keyPattern = /^[a-f0-9-]{36}\.bin$/u;
const validKey = (key: string) => {
  if (!keyPattern.test(key)) throw Error("Invalid storage key");
};
export type R2Config = {
  account: string;
  bucket: string;
  namespace: string;
  accessKeyId: string;
  secretAccessKey: string;
  linkSeconds: number;
  maxBytes: number;
  ownerMaxBytes: number;
};
export function r2Config(env: NodeJS.ProcessEnv): R2Config | null {
  const provider = env.VIDEO_STORAGE_PROVIDER ?? "local";
  if (!["local", "r2"].includes(provider))
    throw Error("Invalid VIDEO_STORAGE_PROVIDER");
  const names = [
    "R2_ACCOUNT_ID",
    "R2_BUCKET",
    "R2_ACCESS_KEY_ID",
    "R2_SECRET_ACCESS_KEY",
  ] as const;
  if (!names.some((k) => env[k]) && provider === "local") return null;
  if (names.some((k) => !env[k]))
    throw Error(
      "Complete R2 account, bucket and server credentials are required",
    );
  const account = env.R2_ACCOUNT_ID!,
    bucket = env.R2_BUCKET!,
    namespace = env.R2_NAMESPACE ?? "creatorpulse-dev";
  if (
    !/^[a-f0-9]{32}$/u.test(account) ||
    !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/u.test(bucket) ||
    !/^[a-z0-9][a-z0-9-]{1,63}$/u.test(namespace)
  )
    throw Error("Invalid R2 account, bucket or namespace");
  const number = (name: string, fallback: number, min: number, max: number) => {
    const n = Number(env[name] ?? fallback);
    if (!Number.isSafeInteger(n) || n < min || n > max)
      throw Error(`Invalid ${name}`);
    return n;
  };
  if (env.NODE_ENV === "production" && namespace === "creatorpulse-dev")
    throw Error("Production requires an explicit R2_NAMESPACE");
  return {
    account,
    bucket,
    namespace,
    accessKeyId: env.R2_ACCESS_KEY_ID!,
    secretAccessKey: env.R2_SECRET_ACCESS_KEY!,
    linkSeconds: number("R2_LINK_SECONDS", 300, 30, 900),
    maxBytes: number(
      "VIDEO_MAX_STORED_BYTES",
      4 * 1024 ** 3,
      64 * 1024 ** 2,
      8 * 1024 ** 3,
    ),
    ownerMaxBytes: number(
      "VIDEO_OWNER_MAX_STORED_BYTES",
      512 * 1024 ** 2,
      64 * 1024 ** 2,
      8 * 1024 ** 3,
    ),
  };
}
type ObjectCommand = PutObjectCommand | GetObjectCommand | DeleteObjectCommand;
export type ObjectResponse = {
  Body?: AsyncIterable<Uint8Array> & { destroy?(): void };
  ContentLength?: number;
};
export type ObjectClient = {
  send(
    command: ObjectCommand,
    options?: { abortSignal?: AbortSignal },
  ): Promise<ObjectResponse>;
}; // SDK transport is injected for deterministic failure tests.
export class RoutedVideoStorage implements VideoJobStorage {
  private client: ObjectClient | null;
  private inventoryAt = 0;
  private localInventory: Array<{
    key: string;
    bytes: number;
    modifiedAt: number;
  }> = [];
  constructor(
    readonly local: LocalVideoStorage,
    readonly registry: StorageRegistry,
    readonly config: R2Config | null,
    readonly writeProvider: "local" | "r2",
    client?: ObjectClient,
    private now = () => Date.now(),
  ) {
    if (writeProvider === "r2" && !config)
      throw Error("R2 storage is not configured");
    this.client =
      client ??
      (config
        ? (new S3Client({
            region: "auto",
            forcePathStyle: true,
            endpoint: `https://${config.account}.r2.cloudflarestorage.com`,
            credentials: {
              accessKeyId: config.accessKeyId,
              secretAccessKey: config.secretAccessKey,
            },
            maxAttempts: 3,
            requestHandler: { connectionTimeout: 5000, requestTimeout: 30000 },
            requestChecksumCalculation: "WHEN_REQUIRED",
            responseChecksumValidation: "WHEN_REQUIRED",
          }) as unknown as ObjectClient)
        : null);
  }
  private remote(record: StoredObject) {
    if (
      !this.config ||
      !this.client ||
      record.bucket !== this.config.bucket ||
      !record.objectKey.startsWith(this.config.namespace + "/")
    )
      throw Error("Stored R2 location is not configured");
    return this.client;
  }
  private async send(record: StoredObject, command: ObjectCommand) {
    try {
      return await this.remote(record).send(command, {
        abortSignal: AbortSignal.timeout(30000),
      });
    } catch {
      throw Error("Cloud video storage is unavailable; retry shortly");
    }
  }
  retentionDays(kind: string) {
    return this.writeProvider === "r2" && kind === "export" ? 30 : 7;
  }
  private async localFiles() {
    if (this.now() - this.inventoryAt > 5000 || !this.inventoryAt) {
      this.localInventory = await this.local.files();
      this.inventoryAt = this.now();
    }
    return this.localInventory;
  }
  async put(
    bytes: Buffer,
    key = `${randomUUID()}.bin`,
    context?: StorageContext,
  ) {
    validKey(key);
    if (!bytes.length || bytes.length > 64 * 1024 ** 2)
      throw Error("Invalid media size");
    const existing = (await this.registry.snapshot()).objects[key];
    if (this.writeProvider === "local" && !existing) {
      const result = await this.local.put(bytes, key);
      this.inventoryAt = 0;
      return result;
    }
    if (
      !this.config ||
      !context ||
      !id.test(context.owner) ||
      !id.test(context.project)
    )
      throw Error("Owned R2 upload context is required");
    const writerToken = randomUUID();
    const sha256 = digest(bytes),
      localFiles = await this.localFiles();
    if (localFiles.some((file) => file.key === key) && !context.migrating)
      throw Error("Storage key already belongs to local media");
    const { migrating: _migrating, ...storedContext } = context;
    void _migrating;
    const record = await this.registry.atomic((state) => {
      const previous = state.objects[key];
      if (previous) {
        if (
          previous.sha256 !== sha256 ||
          previous.owner !== context.owner ||
          previous.project !== context.project ||
          previous.kind !== context.kind ||
          previous.state === "deleting"
        )
          throw Error("Storage key belongs to another upload");
        if (previous.state === "writing") {
          if (
            previous.writerToken &&
            (previous.writerExpiresAt ?? 0) > this.now()
          )
            throw Error("Video upload is already in progress");
          previous.writerToken = writerToken;
          previous.writerExpiresAt = this.now() + 180000;
        }
        return previous;
      }
      const objects = Object.values(state.objects);
      const legacy = localFiles
        .filter(
          (f) => !(context.migrating && f.key === key) && !state.objects[f.key],
        )
        .reduce((n, f) => n + f.bytes, 0);
      if (
        legacy + objects.reduce((n, f) => n + f.bytes, 0) + bytes.length >
          this.config!.maxBytes ||
        objects
          .filter((o) => o.owner === context.owner)
          .reduce((n, f) => n + f.bytes, 0) +
          bytes.length >
          this.config!.ownerMaxBytes
      )
        throw Error(
          "Video storage allowance reached; delete expired media or retry after cleanup",
        );
      const value: StoredObject = {
        ...storedContext,
        key,
        backend: "r2",
        bucket: this.config!.bucket,
        objectKey: `${this.config!.namespace}/${context.kind}/${context.owner}/${context.project}/${key}`,
        bytes: bytes.length,
        sha256,
        createdAt: this.now(),
        expiresAt:
          context.expiresAt ??
          new Date(
            this.now() + this.retentionDays(context.kind) * 86400000,
          ).toISOString(),
        state: "writing",
        writerToken,
        writerExpiresAt: this.now() + 180000,
      };
      state.objects[key] = value;
      return value;
    });
    if (record.state === "ready") return key;
    try {
      try {
        await this.remote(record).send(
          new PutObjectCommand({
            Bucket: record.bucket,
            Key: record.objectKey,
            Body: bytes,
            ContentType:
              context.mimeType ??
              (context.kind === "export" ? "video/mp4" : "audio/wav"),
            Metadata: { sha256 },
            IfNoneMatch: "*",
          }),
          { abortSignal: AbortSignal.timeout(30000) },
        );
      } catch {
        // A lost response or retry may mean the object already exists. Verify rather than overwrite it.
        try {
          await this.readRemote(record);
        } catch {
          throw Error(
            "Cloud upload was not confirmed; retry the same recording",
          );
        }
      }
      await this.readRemote(record);
      await this.registry.atomic((state) => {
        const current = state.objects[key];
        if (
          !current ||
          current.state !== "writing" ||
          current.writerToken !== writerToken
        )
          throw Error("Upload claim expired");
        current.state = "ready";
        delete current.writerToken;
        delete current.writerExpiresAt;
      });
    } catch (error) {
      await this.registry.atomic((state) => {
        const current = state.objects[key];
        if (
          current?.state === "writing" &&
          current.writerToken === writerToken
        ) {
          delete current.writerToken;
          delete current.writerExpiresAt;
        }
      });
      throw error;
    }
    return key;
  }
  private async readRemote(record: StoredObject) {
    const response = await this.send(
      record,
      new GetObjectCommand({ Bucket: record.bucket, Key: record.objectKey }),
    );
    if (
      response.ContentLength !== undefined &&
      response.ContentLength !== record.bytes
    ) {
      response.Body?.destroy?.();
      throw Error("Stored video failed verification");
    }
    const chunks: Buffer[] = [];
    let length = 0;
    try {
      for await (const chunk of response.Body ?? []) {
        const b = Buffer.from(chunk);
        length += b.length;
        if (length > record.bytes || length > 64 * 1024 ** 2)
          throw Error("Stored video is too large");
        chunks.push(b);
      }
    } catch {
      response.Body?.destroy?.();
      throw Error("Stored video could not be read");
    }
    const bytes = Buffer.concat(chunks);
    if (length !== record.bytes || digest(bytes) !== record.sha256)
      throw Error("Stored video failed verification");
    return bytes;
  }
  async location(key: string): Promise<VideoStorageLocation> {
    const record = (await this.registry.snapshot()).objects[key];
    return record
      ? { backend: "r2", bucket: record.bucket, objectKey: record.objectKey }
      : { backend: "local" };
  }
  async read(key: string, location?: VideoStorageLocation) {
    validKey(key);
    if (location?.backend === "local") return this.local.read(key);
    const record = (await this.registry.snapshot()).objects[key];
    if (!record) {
      if (location?.backend === "r2")
        throw Error("Stored R2 location is unavailable");
      return this.local.read(key);
    }
    if (
      location?.backend === "r2" &&
      (record.bucket !== location.bucket ||
        record.objectKey !== location.objectKey)
    )
      throw Error("Stored R2 location mismatch");
    if (record.state !== "ready") throw Error("Video is not ready");
    return this.readRemote(record);
  }
  async remove(key: string, location?: VideoStorageLocation) {
    validKey(key);
    if (location?.backend === "local") {
      await this.local.remove(key);
      return;
    }
    const record = await this.registry.atomic((state) => {
      const r = state.objects[key];
      if (
        location?.backend === "r2" &&
        r &&
        (r.bucket !== location.bucket || r.objectKey !== location.objectKey)
      )
        throw Error("Stored R2 location mismatch");
      if (
        r?.state === "writing" &&
        r.writerToken &&
        (r.writerExpiresAt ?? 0) > this.now()
      )
        throw Error("Video upload is still in progress; retry cleanup shortly");
      if (r) r.state = "deleting";
      return r;
    });
    if (!record) {
      if (location?.backend === "r2") {
        if (
          !this.config ||
          !this.client ||
          location.bucket !== this.config.bucket ||
          !location.objectKey.startsWith(this.config.namespace + "/") ||
          !location.objectKey.endsWith("/" + key)
        )
          throw Error("Stored R2 location mismatch");
        try {
          await this.client.send(
            new DeleteObjectCommand({
              Bucket: location.bucket,
              Key: location.objectKey,
            }),
            { abortSignal: AbortSignal.timeout(30000) },
          );
        } catch {
          throw Error("Cloud video storage is unavailable; retry shortly");
        }
        return;
      }
      await this.local.remove(key);
      this.inventoryAt = 0;
      return;
    }
    await this.send(
      record,
      new DeleteObjectCommand({ Bucket: record.bucket, Key: record.objectKey }),
    );
    // A migrated rollback copy is private source media, and must also disappear on account/media deletion.
    if (record.migrated) await this.local.remove(key);
    await this.registry.atomic((state) => {
      delete state.objects[key];
    });
    this.inventoryAt = 0;
  }
  async files() {
    const state = await this.registry.snapshot();
    return [
      ...(await this.localFiles()).filter((f) => !state.objects[f.key]),
      ...Object.values(state.objects).map((o) => ({
        key: o.key,
        bytes: o.bytes,
        modifiedAt: o.createdAt,
      })),
    ];
  }
  async capacity() {
    const disk = await this.local.capacity();
    return {
      available: disk.available,
      stored: (await this.files()).reduce((n, f) => n + f.bytes, 0),
    };
  }
  async usage() {
    const objects = Object.values((await this.registry.snapshot()).objects);
    const bytes = (state: StoredObject["state"]) =>
      objects
        .filter((item) => item.state === state)
        .reduce((sum, item) => sum + item.bytes, 0);
    return {
      readyBytes: bytes("ready"),
      reservedBytes: bytes("writing"),
      deletingBytes: bytes("deleting"),
    };
  }
  async cleanupWork(before: number) {
    await this.local.cleanupWork(before);
  }
  async signedRead(media: VideoMedia) {
    validKey(media.storageKey);
    const location = media.storageLocation;
    const record = (await this.registry.snapshot()).objects[media.storageKey];
    if (
      !location ||
      location.backend !== "r2" ||
      !record ||
      record.state !== "ready" ||
      record.bucket !== location.bucket ||
      record.objectKey !== location.objectKey ||
      record.owner !== media.creatorId ||
      record.project !== media.projectId ||
      record.kind !== media.kind ||
      record.bytes !== media.bytes ||
      record.sha256 !== media.sha256
    )
      throw Error("Stored media location is unavailable");
    const until = Math.min(
      Date.parse(media.expiresAt),
      record.expiresAt ? Date.parse(record.expiresAt) : Infinity,
    );
    const signedAt = this.now();
    const seconds = Math.min(
      this.config?.linkSeconds ?? 0,
      Math.floor((until - signedAt) / 1000),
    );
    if (!Number.isFinite(until) || seconds < 1)
      throw Error("Stored media has expired");
    const url = await getSignedUrl(
      this.remote(record) as S3Client,
      new GetObjectCommand({
        Bucket: record.bucket,
        Key: record.objectKey,
        ResponseContentType: media.mimeType,
        ResponseContentDisposition: `inline; filename="${media.kind}-${media._id}.${media.kind === "export" ? "mp4" : "wav"}"`,
      }),
      { expiresIn: seconds, signingDate: new Date(signedAt) },
    );
    return {
      url,
      expiresAt: new Date(signedAt + seconds * 1000).toISOString(),
    };
  }
}
export function createVideoStorage(
  db: Db,
  env: NodeJS.ProcessEnv = process.env,
) {
  const root = env.VIDEO_MEDIA_ROOT;
  if (!root || !root.startsWith("/"))
    throw Error("Video storage requires absolute VIDEO_MEDIA_ROOT");
  return new RoutedVideoStorage(
    new LocalVideoStorage(root),
    new MongoStorageRegistry(db),
    r2Config(env),
    (env.VIDEO_STORAGE_PROVIDER ?? "local") as "local" | "r2",
  );
}

/** Refuse cloud writes until the metadata and reservation validators exist. */
export async function verifyVideoStorageSchema(db: Db) {
  for (const name of [
    "video_media",
    "video_exports",
    "video_job_control",
    "video_storage_control",
  ]) {
    const info = await db.listCollections({ name }, { nameOnly: false }).next();
    const schema = info?.options?.validator?.$jsonSchema;
    const location =
      name === "video_media"
        ? schema?.properties?.storageLocation
        : name === "video_exports"
          ? schema?.properties?.manifest?.properties?.narration?.properties
              ?.storageLocation
          : name === "video_job_control"
            ? schema?.properties?.jobs?.items?.properties?.output?.properties
                ?.storageLocation
            : schema?.properties?.objects;
    if (
      !location ||
      info?.options?.validationAction !== "error" ||
      info?.options?.validationLevel !== "strict"
    )
      throw Error("R2 video storage requires database migrations 017 and 018");
  }
}
