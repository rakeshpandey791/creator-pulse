import { constants } from "node:fs";
import {
  mkdir,
  open,
  realpath,
  unlink,
  readdir,
  lstat,
  statfs,
  rm,
} from "node:fs/promises";
import { join, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import type { VideoStorageLocation } from "@creator-pulse/contracts";
import type { StorageContext } from "./storage-registry.js";
export interface VideoJobStorage {
  put(bytes: Buffer, key?: string, context?: StorageContext): Promise<string>;
  read(key: string, location?: VideoStorageLocation): Promise<Buffer>;
  remove(key: string, location?: VideoStorageLocation): Promise<void>;
  location?(key: string): Promise<VideoStorageLocation>;
  retentionDays?(kind: "upload" | "narration" | "export"): number;
  files(): Promise<Array<{ key: string; bytes: number; modifiedAt: number }>>;
  capacity(): Promise<{ available: number; stored: number }>;
  usage?(): Promise<{
    readyBytes: number;
    reservedBytes: number;
    deletingBytes: number;
  }>;
  cleanupWork?(olderThan: number): Promise<void>;
}
export class LocalVideoStorage implements VideoJobStorage {
  constructor(private readonly directory: string) {}
  private async root() {
    await mkdir(resolve(this.directory), { recursive: true, mode: 0o700 });
    return realpath(resolve(this.directory));
  }
  private async path(key: string) {
    if (!/^[0-9a-f-]{36}\.bin$/u.test(key))
      throw new Error("Invalid storage key");
    return join(await this.root(), key);
  }
  async put(bytes: Buffer, key = `${randomUUID()}.bin`) {
    const file = await open(
      await this.path(key),
      constants.O_WRONLY |
        constants.O_CREAT |
        constants.O_EXCL |
        constants.O_NOFOLLOW,
      0o600,
    );
    try {
      await file.writeFile(bytes);
    } catch (error) {
      await this.remove(key);
      throw error;
    } finally {
      await file.close();
    }
    return key;
  }
  async read(key: string, location?: VideoStorageLocation) {
    if (location && location.backend !== "local")
      throw new Error("This media requires an unavailable storage backend");
    const file = await open(
      await this.path(key),
      constants.O_RDONLY | constants.O_NOFOLLOW,
    );
    try {
      const info = await file.stat();
      if (!info.isFile() || info.size > 64 * 1024 * 1024)
        throw new Error("Invalid stored media");
      return await file.readFile();
    } finally {
      await file.close();
    }
  }
  async remove(key: string, location?: VideoStorageLocation) {
    if (location && location.backend !== "local")
      throw new Error("This media requires an unavailable storage backend");
    await unlink(await this.path(key)).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error;
    });
  }
  async files() {
    const root = await this.root();
    const names = await readdir(root);
    if (names.length > 10000)
      throw new Error("Media directory capacity exceeded");
    const results = [];
    for (const key of names) {
      if (!/^[0-9a-f-]{36}\.bin$/u.test(key)) continue;
      const info = await lstat(join(root, key)).catch(() => null);
      if (info?.isFile())
        results.push({ key, bytes: info.size, modifiedAt: info.mtimeMs });
    }
    return results;
  }
  async capacity() {
    const info = await statfs(await this.root());
    return {
      available: Number(info.bavail) * Number(info.bsize),
      stored: (await this.files()).reduce((sum, file) => sum + file.bytes, 0),
    };
  }
  async cleanupWork(olderThan: number) {
    const directory = join(await this.root(), ".work");
    const names = await readdir(directory).catch(
      (error: NodeJS.ErrnoException) => {
        if (error.code === "ENOENT") return [];
        throw error;
      },
    );
    for (const name of names) {
      if (!/^creatorpulse-(render|narration)-[a-zA-Z0-9]+$/u.test(name))
        continue;
      const path = join(directory, name);
      const info = await lstat(path).catch(() => null);
      if (info?.isDirectory() && info.mtimeMs < olderThan)
        await rm(path, { recursive: true, force: true });
    }
  }
}
