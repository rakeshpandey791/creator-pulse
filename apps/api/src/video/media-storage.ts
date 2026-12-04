import { constants } from "node:fs";
import { mkdir, open, realpath, unlink } from "node:fs/promises";
import { join, resolve } from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { BadRequestException } from "@nestjs/common";
import { VIDEO_LIMITS } from "@creator-pulse/contracts";
import type {
  VideoMedia,
  VideoStorageLocation,
} from "@creator-pulse/contracts";
import type { StorageContext } from "@creator-pulse/video";

export interface MediaStorage {
  put(bytes: Buffer, key?: string, context?: StorageContext): Promise<string>;
  read(key: string, location?: VideoStorageLocation): Promise<Buffer>;
  remove(key: string, location?: VideoStorageLocation): Promise<void>;
  location?(key: string): Promise<VideoStorageLocation>;
  signedRead?(media: VideoMedia): Promise<{ url: string; expiresAt: string }>;
}

/** Private flat namespace. Storage keys are never supplied by API clients. */
export class LocalMediaStorage implements MediaStorage {
  constructor(private readonly directory: string) {}
  private async path(key: string) {
    if (!/^[0-9a-f-]{36}\.bin$/u.test(key))
      throw new Error("Invalid storage key");
    await mkdir(resolve(this.directory), { recursive: true, mode: 0o700 });
    return join(await realpath(resolve(this.directory)), key);
  }
  async put(bytes: Buffer) {
    const key = `${randomUUID()}.bin`;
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
      const stat = await file.stat();
      if (!stat.isFile() || stat.size > 64 * 1024 * 1024)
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
}

/** VID-02 deliberately accepts PCM WAV only; additional decoders belong to VID-04. */
export function inspectNarration(bytes: Buffer, mimeType: string) {
  const invalid = () => {
    throw new BadRequestException(
      "Upload a valid uncompressed PCM WAV recording (30–60 seconds, up to 10 MiB).",
    );
  };
  if (
    !Buffer.isBuffer(bytes) ||
    !bytes.length ||
    bytes.length > VIDEO_LIMITS.maxUploadBytes ||
    mimeType !== "audio/wav"
  )
    return invalid();
  if (
    bytes.length < 44 ||
    bytes.toString("ascii", 0, 4) !== "RIFF" ||
    bytes.toString("ascii", 8, 12) !== "WAVE" ||
    bytes.readUInt32LE(4) + 8 !== bytes.length
  )
    return invalid();
  let format:
    | {
        channels: number;
        rate: number;
        byteRate: number;
        align: number;
        bits: number;
      }
    | undefined;
  let dataBytes = 0;
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const tag = bytes.toString("ascii", offset, offset + 4);
    const size = bytes.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (start + size > bytes.length) return invalid();
    if (tag === "fmt ") {
      if (format || size !== 16 || bytes.readUInt16LE(start) !== 1)
        return invalid();
      format = {
        channels: bytes.readUInt16LE(start + 2),
        rate: bytes.readUInt32LE(start + 4),
        byteRate: bytes.readUInt32LE(start + 8),
        align: bytes.readUInt16LE(start + 12),
        bits: bytes.readUInt16LE(start + 14),
      };
    } else if (tag === "data") {
      if (dataBytes || !size) return invalid();
      dataBytes = size;
    } else if (!["LIST", "JUNK"].includes(tag)) return invalid();
    offset = start + size + (size % 2);
  }
  if (
    offset !== bytes.length ||
    !format ||
    !dataBytes ||
    ![1, 2].includes(format.channels) ||
    ![8000, 16000, 22050, 24000, 44100, 48000].includes(format.rate) ||
    ![16, 24, 32].includes(format.bits) ||
    format.align !== (format.channels * format.bits) / 8 ||
    format.byteRate !== format.rate * format.align ||
    dataBytes % format.align !== 0
  )
    return invalid();
  const durationSeconds = dataBytes / format.byteRate;
  if (
    durationSeconds < VIDEO_LIMITS.minDuration ||
    durationSeconds > VIDEO_LIMITS.maxDuration
  )
    return invalid();
  return {
    durationSeconds,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  };
}
