import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mediaProcess } from "./process.js";

export const INSTAGRAM_MEDIA_MAX_BYTES = 64 * 1024 * 1024;
const containers = new Set(["moov", "trak", "mdia", "minf", "stbl", "edts"]);

type Box = { type: string; offset: number; size: number };
export function mp4Boxes(bytes: Buffer, begin = 0, end = bytes.length): Box[] {
  const entries: Box[] = [];
  function visit(start: number, limit: number, depth: number) {
    for (let offset = start; offset < limit;) {
      if (offset + 8 > limit) throw Error("Truncated MP4 box");
      let size = bytes.readUInt32BE(offset);
      const type = bytes.toString("ascii", offset + 4, offset + 8);
      let header = 8;
      if (size === 1) {
        if (offset + 16 > limit) throw Error("Truncated extended MP4 box");
        size = Number(bytes.readBigUInt64BE(offset + 8));
        header = 16;
      }
      if (size === 0) size = limit - offset;
      if (!Number.isSafeInteger(size) || size < header || offset + size > limit)
        throw Error("Invalid MP4 box size");
      if (depth > 8 || entries.length >= 10000)
        throw Error("Invalid MP4 layout");
      entries.push({ type, offset, size });
      if (containers.has(type))
        visit(offset + header, offset + size, depth + 1);
      offset += size;
    }
  }
  visit(begin, end, 0);
  return entries;
}

type Stream = {
  codec_type?: string;
  codec_name?: string;
  pix_fmt?: string;
  field_order?: string;
  width?: number;
  height?: number;
  avg_frame_rate?: string;
  sample_rate?: string;
  channels?: number;
  bit_rate?: string;
};

export async function inspectInstagramExport(
  bytes: Buffer,
  ffprobe = "ffprobe",
) {
  if (!bytes.length || bytes.length > INSTAGRAM_MEDIA_MAX_BYTES)
    throw Error("Instagram export size is invalid");
  const boxes = mp4Boxes(bytes);
  const directory = await mkdtemp(
    join(tmpdir(), "creatorpulse-instagram-probe-"),
  );
  try {
    const path = join(directory, "video.mp4");
    await writeFile(path, bytes, { mode: 0o600 });
    const probe = JSON.parse(
      await mediaProcess(
        ffprobe,
        [
          "-v",
          "error",
          "-protocol_whitelist",
          "file,pipe",
          "-f",
          "mov",
          "-show_streams",
          "-show_format",
          "-of",
          "json",
          path,
        ],
        undefined,
        15_000,
      ),
    ) as { streams: Stream[]; format: { duration?: string } };
    const video = probe.streams.find((s) => s.codec_type === "video");
    const audio = probe.streams.find((s) => s.codec_type === "audio");
    const [frames = 0, units = 0] = (video?.avg_frame_rate ?? "0/0")
      .split("/")
      .map(Number);
    const fps = frames / units;
    const seconds = Number(probe.format.duration);
    const checks = {
      mp4: boxes[0]?.type === "ftyp",
      faststart:
        (boxes.find((b) => b.type === "moov")?.offset ?? Infinity) <
        (boxes.find((b) => b.type === "mdat")?.offset ?? -1),
      noEditLists: !boxes.some((b) => b.type === "elst"),
      streamCount: probe.streams.length === 2,
      videoCodec: ["h264", "hevc"].includes(video?.codec_name ?? ""),
      pixels:
        video?.pix_fmt === "yuv420p" && video.field_order === "progressive",
      vertical: video?.width === 720 && video.height === 1280,
      fps: fps >= 23 && fps <= 60,
      audio:
        audio?.codec_name === "aac" &&
        Number(audio.sample_rate) > 0 &&
        Number(audio.sample_rate) <= 48000 &&
        [1, 2].includes(audio.channels ?? 0),
      bitrate:
        Number(video?.bit_rate) > 0 &&
        Number(video?.bit_rate) <= 25000000 &&
        Number(audio?.bit_rate) > 0 &&
        Number(audio?.bit_rate) <= 128000,
      // The reviewed source is capped at 60s. MP4 may also carry AAC priming/padding.
      duration: seconds >= 30 && seconds <= 60.15,
      fileSize: bytes.length <= INSTAGRAM_MEDIA_MAX_BYTES,
    };
    return {
      sha256: createHash("sha256").update(bytes).digest("hex"),
      bytes: bytes.length,
      seconds,
      checks,
      passes: Object.values(checks).every(Boolean),
    };
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
