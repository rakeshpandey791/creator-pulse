import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { inspectInstagramExport } from "@creator-pulse/video";
export { mp4Boxes } from "@creator-pulse/video";

if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
) {
  try {
    if (!process.argv[2]) throw Error("A local MP4 is required.");
    const bytes = await readFile(process.argv[2]);
    const result = await inspectInstagramExport(
      bytes,
      process.env.VIDEO_FFPROBE_PATH || "ffprobe",
    );
    console.log(JSON.stringify(result, null, 2));
    if (!result.passes) process.exitCode = 2;
  } catch {
    console.error("Unable to inspect the local MP4.");
    process.exitCode = 1;
  }
}
