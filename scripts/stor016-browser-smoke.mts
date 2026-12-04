import { createHash, randomUUID } from "node:crypto";
import { readFile, mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import sharp from "sharp";
import {
  LocalVideoStorage,
  MemoryStorageRegistry,
  RoutedVideoStorage,
  r2Config,
} from "../packages/video/src/index.js";
import type { VideoMedia } from "@creator-pulse/contracts";

if (
  process.env.STOR016_ALLOW_LIVE !== "true" ||
  !process.env.R2_BUCKET ||
  process.env.STOR016_R2_TEST_BUCKET !== process.env.R2_BUCKET
)
  throw Error(
    "Set STOR016_ALLOW_LIVE=true and STOR016_R2_TEST_BUCKET to the exact private test bucket name",
  );
const namespace = `stor016-browser-${randomUUID().replaceAll("-", "").slice(0, 16)}`;
const config = r2Config({
  ...process.env,
  VIDEO_STORAGE_PROVIDER: "r2",
  R2_NAMESPACE: namespace,
});
if (!config) throw Error("R2 test configuration is incomplete");
const dir = await mkdtemp(join(tmpdir(), "creatorpulse-stor016-browser-"));
const registry = new MemoryStorageRegistry();
const storage = new RoutedVideoStorage(
  new LocalVideoStorage(dir),
  registry,
  config,
  "r2",
);
const key = `${randomUUID()}.bin`;
const checks: Record<string, boolean> = {};
let failed = false;
function appleScript(javascript: string) {
  const script = `tell application "Google Chrome"\nrepeat with w in windows\nrepeat with t in tabs of w\nif URL of t starts with "http://localhost:3000/" then return execute t javascript ${JSON.stringify(javascript)}\nend repeat\nend repeat\nreturn "no-localhost-tab"\nend tell`;
  const result = spawnSync("osascript", [], {
    input: script,
    encoding: "utf8",
    timeout: 10000,
  });
  if (result.status !== 0) throw Error("Chrome automation unavailable");
  return result.stdout.trim();
}
try {
  const fixture = join(dir, "fixture.mp4");
  const image = join(dir, "fixture.png");
  await sharp({
    create: { width: 160, height: 288, channels: 3, background: "#132f33" },
  })
    .png()
    .toFile(image);
  const rendered = spawnSync(
    process.env.VIDEO_FFMPEG_PATH ?? "ffmpeg",
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-loop",
      "1",
      "-framerate",
      "5",
      "-i",
      image,
      "-t",
      "30",
      "-c:v",
      process.env.VIDEO_H264_ENCODER ?? "libopenh264",
      "-pix_fmt",
      "yuv420p",
      "-y",
      fixture,
    ],
    { timeout: 60000 },
  );
  if (rendered.status !== 0)
    throw Error("Could not create browser test fixture");
  const bytes = await readFile(fixture);
  const owner = randomUUID(),
    project = randomUUID(),
    expiresAt = new Date(Date.now() + 3600000).toISOString();
  await storage.put(bytes, key, {
    owner,
    project,
    kind: "export",
    mimeType: "video/mp4",
    expiresAt,
  });
  const location = await storage.location(key);
  const media: VideoMedia = {
    _id: randomUUID(),
    schemaVersion: 1,
    creatorId: owner,
    projectId: project,
    kind: "export",
    storageKey: key,
    storageLocation: location,
    mimeType: "video/mp4",
    bytes: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    durationSeconds: 30,
    createdAt: new Date().toISOString(),
    expiresAt,
  };
  const valid = await storage.signedRead(media);
  const record = (await registry.snapshot()).objects[key]!;
  const client = new S3Client({
    region: "auto",
    forcePathStyle: true,
    endpoint: `https://${config.account}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });
  const expired = await getSignedUrl(
    client,
    new GetObjectCommand({ Bucket: record.bucket, Key: record.objectKey }),
    { expiresIn: 30, signingDate: new Date(Date.now() - 600000) },
  );
  const code = `(()=>{window.__creatorPulseR2Check={status:"pending"};(async()=>{let expiredRejected=false;try{const r=await fetch(${JSON.stringify(expired)},{credentials:"omit",cache:"no-store"});expiredRejected=!r.ok}catch{expiredRejected=true}const range=await fetch(${JSON.stringify(valid.url)},{headers:{Range:"bytes=0-31"},credentials:"omit",cache:"no-store"});const rangeOk=range.status===206&&(await range.arrayBuffer()).byteLength===32;const seekOk=await new Promise((resolve)=>{const v=document.createElement("video");v.muted=true;v.preload="auto";v.style.display="none";document.body.appendChild(v);let done=false;const finish=x=>{if(done)return;done=true;v.remove();resolve(x)};v.onerror=()=>finish(false);v.onloadedmetadata=()=>{try{v.currentTime=10}catch{finish(false)}};v.onseeked=()=>finish(Math.abs(v.currentTime-10)<1);setTimeout(()=>finish(false),20000);v.src=${JSON.stringify(valid.url)};v.load()});window.__creatorPulseR2Check={status:"done",expiredRejected,rangeOk,seekOk}})().catch(()=>{window.__creatorPulseR2Check={status:"failed"}});return "started"})()`;
  if (appleScript(code) !== "started")
    throw Error("No CreatorPulse localhost tab is open");
  let result: {
    status: string;
    expiredRejected?: boolean;
    rangeOk?: boolean;
    seekOk?: boolean;
  } = { status: "pending" };
  for (let i = 0; i < 25 && result.status === "pending"; i++) {
    await new Promise((done) => setTimeout(done, 1000));
    result = JSON.parse(
      appleScript(
        "JSON.stringify(window.__creatorPulseR2Check||{status:'pending'})",
      ),
    );
  }
  checks.expiredLinkRejected = result.expiredRejected === true;
  checks.browserRange = result.rangeOk === true;
  checks.browserVideoSeek = result.seekOk === true;
  if (result.status !== "done" || Object.values(checks).some((value) => !value))
    throw Error("Browser playback verification failed");
} catch {
  failed = true;
  console.error(
    "STOR-01.6 Chrome/R2 playback check failed; verify localhost, bucket CORS and browser access. No signed links are printed.",
  );
} finally {
  let removed = true;
  try {
    await storage.remove(key);
  } catch {
    removed = false;
  }
  checks.syntheticObjectRemoved = removed;
  failed ||= !removed;
  await rm(dir, { recursive: true, force: true });
  await mkdir(resolve(".ci-artifacts/stor01"), { recursive: true });
  await writeFile(
    resolve(".ci-artifacts/stor01/browser-r2-smoke.json"),
    JSON.stringify(
      {
        completedAt: new Date().toISOString(),
        status: failed ? "failed" : "passed",
        checks,
        cleanupNamespace: removed ? undefined : namespace,
      },
      null,
      2,
    ),
  );
}
if (failed) process.exitCode = 1;
else
  console.log(
    "STOR-01.6 Chrome/R2 playback and seek check passed; redacted evidence saved.",
  );
