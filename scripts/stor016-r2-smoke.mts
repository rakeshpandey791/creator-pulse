import { createHash, randomUUID } from "node:crypto";
import { mkdtemp, rm, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  LocalVideoStorage,
  MemoryStorageRegistry,
  RoutedVideoStorage,
  r2Config,
} from "../packages/video/src/index.js";
import { createVideoRenderer } from "../apps/worker/src/video/renderer.js";
import { renderFixture } from "../tests/fixtures/vid03.js";
import type { VideoMedia } from "@creator-pulse/contracts";

// This uses only synthetic audio and a newly generated namespace in an explicitly named test bucket.
if (
  process.env.STOR016_ALLOW_LIVE !== "true" ||
  !process.env.R2_BUCKET ||
  process.env.STOR016_R2_TEST_BUCKET !== process.env.R2_BUCKET
)
  throw Error(
    "Set STOR016_ALLOW_LIVE=true and STOR016_R2_TEST_BUCKET to the exact private test bucket name",
  );
const namespace = `stor016-${randomUUID().replaceAll("-", "").slice(0, 20)}`;
const environment = {
  ...process.env,
  VIDEO_STORAGE_PROVIDER: "r2",
  R2_NAMESPACE: namespace,
};
const config = r2Config(environment);
if (!config) throw Error("R2 test configuration is incomplete");
const dir = await mkdtemp(join(tmpdir(), "creatorpulse-stor016-"));
const storage = new RoutedVideoStorage(
  new LocalVideoStorage(dir),
  new MemoryStorageRegistry(),
  config,
  "r2",
);
const keys: string[] = [];
const checks: Record<string, boolean> = {};
let failed = false;
const digest = (bytes: Buffer) =>
  createHash("sha256").update(bytes).digest("hex");
try {
  const { manifest, bytes } = renderFixture(30);
  const owner = manifest.project.creatorId,
    project = manifest.project._id;
  const expiresAt = new Date(Date.now() + 3600000).toISOString();
  const audioKey = `${randomUUID()}.bin`;
  keys.push(audioKey);
  await storage.put(bytes, audioKey, {
    owner,
    project,
    kind: "narration",
    mimeType: "audio/wav",
    expiresAt,
  });
  const audio = await storage.read(audioKey);
  if (digest(audio) !== digest(bytes)) throw Error("Audio verification failed");
  checks.audioRoundTripChecksum = true;
  const rendered = await createVideoRenderer({
    ...environment,
    VIDEO_RENDER_WORK_ROOT: dir,
  }).render(manifest, audio);
  const videoKey = `${randomUUID()}.bin`;
  keys.push(videoKey);
  await storage.put(rendered.bytes, videoKey, {
    owner,
    project,
    kind: "export",
    mimeType: "video/mp4",
    expiresAt,
  });
  const location = await storage.location(videoKey);
  const media: VideoMedia = {
    _id: randomUUID(),
    schemaVersion: 1,
    creatorId: owner,
    projectId: project,
    kind: "export",
    storageKey: videoKey,
    storageLocation: location,
    mimeType: "video/mp4",
    bytes: rendered.bytes.length,
    sha256: rendered.sha256,
    durationSeconds: rendered.durationSeconds,
    createdAt: new Date().toISOString(),
    expiresAt,
  };
  const access = await storage.signedRead(media);
  const response = await fetch(access.url, {
    redirect: "error",
    signal: AbortSignal.timeout(60000),
  });
  if (
    !response.ok ||
    digest(Buffer.from(await response.arrayBuffer())) !== rendered.sha256
  )
    throw Error("Signed download verification failed");
  checks.signedDownloadChecksum = true;
  const range = await fetch(access.url, {
    headers: { Range: "bytes=0-31" },
    redirect: "error",
    signal: AbortSignal.timeout(30000),
  });
  if (
    range.status !== 206 ||
    Buffer.from(await range.arrayBuffer()).length !== 32
  )
    throw Error("Signed range request failed");
  checks.signedRangeRequest = true;
  const unsigned = new URL(access.url);
  unsigned.search = "";
  const denied = await fetch(unsigned, {
    redirect: "manual",
    signal: AbortSignal.timeout(30000),
  });
  if (denied.ok) throw Error("Bucket allows unsigned download");
  checks.unsignedRequestDenied = true;
  checks.workerRenderer = true;
} catch {
  failed = true;
  console.error(
    "STOR-01.6 live R2 smoke failed; verify the isolated bucket, renderer and provider configuration. Credentials and URLs are not printed.",
  );
} finally {
  let cleanup = true;
  for (const key of keys) {
    try {
      await storage.remove(key);
    } catch {
      cleanup = false;
    }
  }
  checks.syntheticObjectsRemoved = cleanup;
  failed ||= !cleanup;
  await rm(dir, { recursive: true, force: true });
  const output = resolve(".ci-artifacts/stor01/live-r2-smoke.json");
  await mkdir(resolve(".ci-artifacts/stor01"), { recursive: true });
  await writeFile(
    output,
    JSON.stringify(
      {
        completedAt: new Date().toISOString(),
        status: failed ? "failed" : "passed",
        checks,
        cleanupNamespace: cleanup ? undefined : namespace,
      },
      null,
      2,
    ),
  );
}
if (failed) process.exitCode = 1;
else
  console.log(
    "STOR-01.6 isolated R2 and renderer smoke passed; redacted evidence saved.",
  );
