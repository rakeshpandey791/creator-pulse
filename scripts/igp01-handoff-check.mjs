import assert from "node:assert/strict";
import { spawn, execFile } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { runContainerCheck } from "./lib/instagram-receipt.mjs";
import { createServer } from "node:http";
import { once } from "node:events";
import { promisify } from "node:util";
import { request } from "node:https";
import { isIP } from "node:net";
import { resolve } from "node:path";

const sha = (value) => createHash("sha256").update(value).digest("hex");
const [filePath, tunnelBinary] = process.argv.slice(2);
if (!filePath || !tunnelBinary)
  throw Error("Pass an approved MP4 and a verified cloudflared binary.");
const file = await readFile(resolve(filePath));
const digest = sha(file);
const path = "/media/" + randomBytes(32).toString("base64url") + ".mp4";
const live = process.argv.includes("--meta-container");
const receiptPath = live
  ? process.argv[process.argv.indexOf("--meta-container") + 1]
  : null;
if (live && (!receiptPath || receiptPath.startsWith("--")))
  throw Error("A receipt path is required after --meta-container.");
let token;
if (live) {
  let input = "";
  for await (const chunk of process.stdin) input += chunk;
  token = input.trim();
  if (!/^[A-Za-z0-9_-]{30,2048}$/.test(token))
    throw new Error("No usable tester token was supplied.");
}
let expiry = Date.now() + (live ? 480000 : 120000);
let mediaFetches = 0;
const server = createServer((request, response) => {
  const end = (status) => response.writeHead(status).end();
  if (request.url !== path || Date.now() >= expiry) return end(404);
  if (!["GET", "HEAD"].includes(request.method)) return end(405);
  let start = 0,
    endByte = file.length - 1;
  if (request.headers.range) {
    const range = /^bytes=(\d+)-(\d*)$/u.exec(request.headers.range);
    start = Number(range?.[1]);
    endByte = range?.[2] ? Math.min(Number(range[2]), endByte) : endByte;
    if (!Number.isSafeInteger(start) || start > endByte) {
      response.setHeader("Content-Range", `bytes */${file.length}`);
      return end(416);
    }
    response.setHeader(
      "Content-Range",
      `bytes ${start}-${endByte}/${file.length}`,
    );
  }
  response.writeHead(request.headers.range ? 206 : 200, {
    "Accept-Ranges": "bytes",
    "Content-Length": endByte - start + 1,
    "Content-Type": "video/mp4",
    "Cache-Control": "private, no-store",
  });
  if (request.method === "GET") mediaFetches += 1;
  response.end(
    request.method === "HEAD" ? undefined : file.subarray(start, endByte + 1),
  );
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const cmd = resolve(tunnelBinary);
const child = spawn(
  cmd,
  [
    "tunnel",
    "--no-autoupdate",
    "--config",
    "/dev/null",
    "--protocol",
    "http2",
    "--url",
    `http://127.0.0.1:${server.address().port}`,
  ],
  { stdio: ["ignore", "pipe", "pipe"] },
);
let log = "";
let timer;
try {
  const base = await new Promise((resolve, reject) => {
    timer = setTimeout(
      () => reject(new Error("Quick Tunnel did not assign a hostname")),
      30000,
    );
    const match = (data) => {
      log = (log + data.toString()).slice(-20000);
      const origin = log.match(
        /\|\s+(https:\/\/[a-z0-9-]+\.trycloudflare\.com)\s+\|/u,
      )?.[1];
      if (origin) resolve(origin);
    };
    child.stdout.on("data", match);
    child.stderr.on("data", match);
    child.once("error", reject);
    child.once("exit", (code) =>
      reject(Error(`Quick Tunnel exited (${code})`)),
    );
  });
  clearTimeout(timer);
  const target = base + path;
  const dns = promisify(execFile);
  const hostname = new URL(base).hostname;
  let address, dnsStatus;
  async function get(url, options = {}) {
    if (!address) {
      const reply = await dns("/usr/bin/dig", [
        "+short",
        "+time=3",
        "+tries=1",
        "@1.1.1.1",
        hostname,
        "A",
      ]).catch(() => null);
      address = reply?.stdout.split("\n").find((line) => isIP(line) === 4);
      if (!address) {
        const doh = await fetch(
          "https://cloudflare-dns.com/dns-query?name=" +
            encodeURIComponent(hostname) +
            "&type=A",
          {
            headers: { accept: "application/dns-json" },
            signal: AbortSignal.timeout(4000),
          },
        )
          .then((r) => r.json())
          .catch(() => null);
        dnsStatus = doh?.Status;
        address = doh?.Answer?.map(({ data }) => data).find(
          (value) => isIP(value) === 4,
        );
      }
    }
    if (!address)
      return fetch(url, {
        signal: AbortSignal.timeout(5500),
        redirect: "error",
        ...options,
      });
    return new Promise((resolve, reject) => {
      const call = request(
        url,
        {
          ...options,
          lookup: (_hostname, opts, callback) =>
            opts.all
              ? callback(null, [{ address, family: 4 }])
              : callback(null, address, 4),
          signal: AbortSignal.timeout(7500),
        },
        (res) => {
          const chunks = [];
          res.on("data", (chunk) => chunks.push(chunk));
          res.on("end", () =>
            resolve({
              status: res.statusCode,
              headers: new Headers(res.headers),
              arrayBuffer: () => Buffer.concat(chunks),
            }),
          );
          res.on("error", reject);
        },
      );
      call.on("error", reject).end();
    });
  }
  let head, lastNetworkCode;
  for (let i = 0; i < 12; i += 1) {
    head = await get(target, { method: "HEAD" }).catch((error) => {
      lastNetworkCode = error.cause?.code ?? error.name;
      return null;
    });
    if (head?.status === 200) break;
    await new Promise((resolve) => setTimeout(resolve, 1700));
  }
  if (head?.status !== 200) {
    console.error(
      JSON.stringify({
        status: head?.status,
        lastNetworkCode,
        publicDnsResolution: Boolean(address),
        dnsStatus,
        tunnelMessages: log
          .split("\n")
          .filter((line) =>
            /warning|error|ERR|registered|connection|proxy/i.test(line),
          )
          .map((line) => line.replace(/https?:\/\/[^\s]+/gu, "[redacted-url]"))
          .slice(-7),
      }),
    );
  }
  assert.equal(head?.status, 200, "public origin readiness");
  assert.equal(head.headers.get("content-type"), "video/mp4");
  assert.equal(Number(head.headers.get("content-length")), file.length);
  const response = await get(target);
  assert.equal(response.status, 200);
  assert.equal(sha(Buffer.from(await response.arrayBuffer())), digest);
  const range = await get(target, { headers: { Range: "bytes=0-95" } });
  assert.equal(range.status, 206);
  assert.equal(range.headers.get("content-range"), `bytes 0-95/${file.length}`);
  assert.deepEqual(
    Buffer.from(await range.arrayBuffer()),
    file.subarray(0, 96),
  );
  assert.equal((await get(base + "/v1/video/projects")).status, 404);
  const preflightFetches = mediaFetches;
  let meta;
  try {
    if (live) {
      meta = await runContainerCheck(
        {
          provider: "unified",
          token,
          username: "creatorpulse_official",
          videoUrl: target,
        },
        receiptPath,
      );
    }
  } finally {
    expiry = Date.now();
    assert.equal((await get(target)).status, 404);
  }
  console.log(
    JSON.stringify({
      publicHttps: true,
      head: 200,
      exactDownload: 200,
      byteRange: 206,
      libraryPath: 404,
      expired: 404,
      sha256: digest,
      ...(meta
        ? { meta, requestsAfterPreflight: mediaFetches - preflightFetches }
        : {}),
    }),
  );
} finally {
  clearTimeout(timer);
  child.kill();
  server.closeAllConnections();
  server.close();
}
