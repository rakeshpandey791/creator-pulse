import "reflect-metadata";
import { randomUUID } from "node:crypto";
import {
  Module,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { MongoClient } from "mongodb";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { IdentityService } from "../apps/api/src/identity/identity.service.js";
import {
  MetaInstagramPublisher,
  MetaPublishError,
  type PublishAccess,
} from "../apps/api/src/instagram/publish-provider.js";
import { InstagramPublishController } from "../apps/api/src/instagram/publish.controller.js";
import { InstagramPublishRunner } from "../apps/api/src/instagram/publish-runner.js";
import { InstagramPublishing } from "../apps/api/src/instagram/publish.service.js";
import {
  InstagramPublishStore,
  type InstagramPublishJob,
} from "../apps/api/src/instagram/publish-store.js";
import { InstagramPublishRuntime } from "../apps/api/src/instagram/publish-runtime.js";
import type { HandoffBinding } from "../apps/api/src/instagram/media-handoff.js";

// The same lifecycle scenarios can use the migrated database and its real unique indexes.
class MemoryPublishStore {
  readonly jobs = new Map<string, InstagramPublishJob>();
  async get(owner: string, id: string) {
    const job = this.jobs.get(id);
    return job?.owner === owner ? structuredClone(job) : null;
  }
  async byKey(owner: string, key: string) {
    return structuredClone(
      [...this.jobs.values()].find(
        (job) =>
          job.owner === owner &&
          job.requests.some((entry) => entry.key === key),
      ) ?? null,
    );
  }
  async byTarget(
    target: Pick<InstagramPublishJob, "owner" | "exportId" | "accountId">,
  ) {
    return structuredClone(
      [...this.jobs.values()].find(
        (job) =>
          job.owner === target.owner &&
          job.exportId === target.exportId &&
          job.accountId === target.accountId,
      ) ?? null,
    );
  }
  async list(owner: string, projectId: string, exportId: string) {
    return structuredClone(
      [...this.jobs.values()].filter(
        (job) =>
          job.owner === owner &&
          job.projectId === projectId &&
          job.exportId === exportId,
      ),
    );
  }
  private keysClash(job: InstagramPublishJob) {
    return [...this.jobs.values()].some(
      (other) =>
        other.owner === job.owner &&
        other._id !== job._id &&
        other.requests.some((otherRequest) =>
          job.requests.some((request) => request.key === otherRequest.key),
        ),
    );
  }
  async insert(job: InstagramPublishJob) {
    if (
      [...this.jobs.values()].some(
        (other) =>
          other.owner === job.owner &&
          other.exportId === job.exportId &&
          other.accountId === job.accountId,
      ) ||
      this.keysClash(job)
    )
      return false;
    this.jobs.set(job._id, structuredClone(job));
    return true;
  }
  async edit(
    job: InstagramPublishJob,
    patch: Parameters<InstagramPublishStore["edit"]>[1],
  ) {
    const current = this.jobs.get(job._id);
    const next = { ...job, ...patch, version: job.version + 1 };
    if (current?.version !== job.version || this.keysClash(next)) return null;
    this.jobs.set(job._id, structuredClone(next));
    return next;
  }
  async claim(id: string, leaseId: string, now: number, leaseMs: number) {
    const job = this.jobs.get(id);
    if (
      !job ||
      job.nextRunAt === null ||
      job.nextRunAt > now ||
      job.leaseUntil > now
    )
      return null;
    return this.edit(job, { leaseId, leaseUntil: now + leaseMs });
  }
  async save(
    id: string,
    leaseId: string,
    now: number,
    patch: Parameters<InstagramPublishStore["save"]>[3],
  ) {
    const job = this.jobs.get(id);
    return job?.leaseId === leaseId && job.leaseUntil > now
      ? this.edit(job, { ...patch, updatedAt: now })
      : null;
  }
  async release(id: string, leaseId: string) {
    const job = this.jobs.get(id);
    if (job?.leaseId === leaseId)
      await this.edit(job, { leaseId: null, leaseUntil: 0 });
  }
  async due(now: number) {
    return [...this.jobs.values()]
      .filter(
        (job) =>
          job.nextRunAt !== null &&
          job.nextRunAt <= now &&
          job.leaseUntil <= now,
      )
      .map((job) => job._id);
  }
  async permitsMedia(binding: HandoffBinding) {
    const row = this.jobs.get(binding.jobId);
    return (
      !!row &&
      ["creating", "processing"].includes(row.status) &&
      row.attemptId === binding.attemptId &&
      row.owner === binding.owner &&
      row.projectId === binding.projectId &&
      row.exportId === binding.exportId &&
      row.sourceSha256 === binding.sourceSha256 &&
      row.connectionId === binding.connectionId
    );
  }
}

const uri = process.env.IGP04_TEST_MONGO_URI;
const redis = process.env.IGP04_TEST_REDIS_URL;
let client: MongoClient | undefined;
beforeAll(async () => {
  if (uri) client = await new MongoClient(uri).connect();
});
afterAll(async () => {
  await client?.close();
});

it("admits only confirmed, attributed test narration when resumable publishing is enabled", async () => {
  try {
    vi.stubEnv("INSTAGRAM_NONCOMMERCIAL_TEST_ENABLED", "false");
    vi.stubEnv("INSTAGRAM_UPLOAD_MODE", "resumable");
    const f = fixture(false, true);
    const attributed = { ...f.input, caption: "QA sample · elevenlabs.io" };
    await expect(
      f.submit(randomUUID(), {
        ...attributed,
        nonCommercialTestConfirmed: true,
      }),
    ).rejects.toThrow(/non-commercial testing/);
    vi.stubEnv("INSTAGRAM_NONCOMMERCIAL_TEST_ENABLED", "true");
    await expect(f.submit(randomUUID(), attributed)).rejects.toThrow(
      /non-commercial testing/,
    );
    await expect(
      f.submit(randomUUID(), {
        ...attributed,
        caption: "QA sample\nNarration by elevenlabs.io",
        nonCommercialTestConfirmed: true,
      }),
    ).rejects.toThrow(/first line/);
    const job = await f.submit(randomUUID(), {
      ...attributed,
      nonCommercialTestConfirmed: true,
    });
    await f.runner(true).process(job.id);
    expect(f.provider.createUpload).toHaveBeenCalledOnce();
    expect(f.provider.publish).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllEnvs();
  }
});

function fixture(wallClock = false, testVoice = false) {
  const store = client
    ? new InstagramPublishStore(
        client.db().collection("instagram_publish_jobs"),
      )
    : new MemoryPublishStore();
  const owner = randomUUID(),
    projectId = randomUUID(),
    exportId = randomUUID();
  const access: PublishAccess = {
    connectionId: randomUUID(),
    accountId: "12345678901",
    businessId: "23456789012",
    username: "example_creator",
    token: "private-fixture",
  };
  let destination: PublishAccess | null = access;
  let enabled = true;
  let time = Date.now();
  const now = () => (wallClock ? Date.now() : time);
  const input = {
    confirmed: true,
    sourceSha256: "a".repeat(64),
    connectionId: access.connectionId,
    caption: "Look at the middle.",
    shareToFeed: false,
  };
  const media = {
    _id: randomUUID(),
    sha256: input.sourceSha256,
    mimeType: "video/mp4",
  };
  const prepared = {
    media,
    bytes: Buffer.from("approved-fixture-bytes"),
    export: {
      manifest: {
        narration: testVoice
          ? { synthesis: { license: "noncommercial_test" } }
          : {},
      },
    },
  };
  const open = vi.fn(async (id: string, project: string) => {
    if (id !== owner || project !== projectId) throw new NotFoundException();
    return prepared;
  });
  const grant = {
    issue: vi.fn(async (_binding: HandoffBinding) => ({
      url: "https://private.fixture/secret.mp4",
      expiresAt: new Date(now() + 480000).toISOString(),
    })),
    revokeJob: vi.fn<
      (owner: string, jobId: string, attemptId?: string) => Promise<void>
    >(async () => {}),
  };
  const provider = {
    createUpload: vi.fn(async () => "34567890123"),
    upload: vi.fn(
      async (_access: PublishAccess, _container: string, _bytes: Buffer) => {},
    ),
    quota: vi.fn(async () => ({ used: 3, limit: 10 })),
    create: vi.fn(async () => "34567890123"),
    status: vi.fn<
      () => Promise<
        "FINISHED" | "IN_PROGRESS" | "PUBLISHED" | "EXPIRED" | "ERROR"
      >
    >(async () => "FINISHED"),
    publish: vi.fn(async () => "45678901234"),
    permalink: vi.fn(async () => "https://www.instagram.com/reel/fixture/"),
  };
  const authorize = vi.fn(async (id: string) =>
    id === owner ? destination : null,
  );
  const publishing = new InstagramPublishing(
    store,
    { exportOutput: open } as never,
    authorize,
    () => enabled,
    now,
  );
  const verifyDelivery = vi.fn(async (_url: string, _sha: string) => {});
  const runner = (direct = false) =>
    new InstagramPublishRunner(
      store,
      { readExportOutput: open } as never,
      grant,
      authorize,
      provider,
      () => enabled,
      now,
      verifyDelivery,
      direct,
      async () => ({ passes: true }),
    );
  const submit = (key = randomUUID(), payload: unknown = input) =>
    publishing.submit(owner, projectId, exportId, key, payload);
  return {
    verifyDelivery,
    store,
    owner,
    projectId,
    exportId,
    access,
    input,
    open,
    media,
    grant,
    provider,
    publishing,
    runner,
    submit,
    authorize,
    setAccess: (value: PublishAccess | null) => {
      destination = value;
    },
    disable: () => {
      enabled = false;
    },
    advance: (ms = 60_000) => {
      time += ms;
    },
    now,
  };
}

it("registers one destination intent for concurrent confirmations and binds all supplied replay keys", async () => {
  const f = fixture();
  const keys = Array.from({ length: 5 }, randomUUID);
  const results = await Promise.all(keys.map((key) => f.submit(key)));
  expect(new Set(results.map(({ id }) => id)).size).toBe(1);
  expect(
    (await f.publishing.list(f.owner, f.projectId, f.exportId)).items,
  ).toHaveLength(1);
  for (const key of keys)
    await expect(
      f.submit(key, { ...f.input, caption: "Changed" }),
    ).rejects.toMatchObject({ status: 409 });
  await expect(
    f.submit(randomUUID(), { ...f.input, shareToFeed: true }),
  ).rejects.toMatchObject({ status: 409 });
  await expect(
    f.publishing.submit(
      randomUUID(),
      f.projectId,
      f.exportId,
      randomUUID(),
      f.input,
    ),
  ).rejects.toMatchObject({ status: 404 });
  await expect(
    f.publishing.get(randomUUID(), results[0]!.id),
  ).rejects.toMatchObject({ status: 404 });
  expect(f.provider.create).not.toHaveBeenCalled();
});

it("persists the container before polling and publishes once even when queue delivery is duplicated", async () => {
  const f = fixture();
  const job = await f.submit();
  await Promise.all([f.runner().process(job.id), f.runner().process(job.id)]);
  expect(f.provider.create).toHaveBeenCalledTimes(1);
  expect(f.provider.create).toHaveBeenCalledWith(f.access, {
    videoUrl: "https://private.fixture/secret.mp4",
    caption: f.input.caption,
    shareToFeed: false,
  });
  expect((await f.store.get(f.owner, job.id))?.containerId).toBe("34567890123");
  expect(f.provider.status).not.toHaveBeenCalled();
  f.provider.status.mockResolvedValueOnce("IN_PROGRESS");
  await f.runner().process(job.id);
  await f.runner().process(job.id);
  expect(f.provider.status).toHaveBeenCalledTimes(1);
  f.advance();
  f.provider.publish.mockImplementationOnce(async () => {
    expect((await f.store.get(f.owner, job.id))?.status).toBe("publishing");
    return "45678901234";
  });
  await Promise.all([f.runner().process(job.id), f.runner().process(job.id)]);
  expect(f.provider.publish).toHaveBeenCalledTimes(1);
  await f.runner().process(job.id);
  const receipt = await f.publishing.get(f.owner, job.id);
  expect(receipt).toMatchObject({
    status: "published",
    receipt: {
      mediaId: "45678901234",
      permalink: "https://www.instagram.com/reel/fixture/",
    },
  });
  expect(receipt).not.toHaveProperty("containerId");
  expect(JSON.stringify(receipt)).not.toMatch(
    /private\.fixture|private-fixture|leaseId/,
  );
  expect(f.grant.revokeJob).toHaveBeenCalledWith(
    f.owner,
    job.id,
    expect.any(String),
  );
  expect((await f.submit()).id).toBe(job.id);
});

it("stops before creating a Meta container when public delivery fails verification", async () => {
  const f = fixture();
  f.verifyDelivery.mockRejectedValueOnce(Error("Truncated public download"));
  const job = await f.submit();
  await f.runner().process(job.id);
  expect(await f.publishing.get(f.owner, job.id)).toMatchObject({
    status: "failed",
    failure: "integration_unavailable",
  });
  expect(f.provider.create).not.toHaveBeenCalled();
  expect(f.provider.publish).not.toHaveBeenCalled();
  expect(f.grant.revokeJob).toHaveBeenCalled();
});

it("pauses queued and processed uploads when publishing is disabled and preserves saved requests", async () => {
  for (const processed of [false, true]) {
    const f = fixture();
    const key = randomUUID();
    const job = await f.submit(key);
    if (processed) await f.runner().process(job.id);
    f.disable();
    await expect(f.submit()).rejects.toThrow("not available");
    expect((await f.submit(key)).id).toBe(job.id);
    await f.runner().process(job.id);
    expect(f.provider.create).toHaveBeenCalledTimes(processed ? 1 : 0);
    expect(f.provider.publish).not.toHaveBeenCalled();
    expect((await f.publishing.get(f.owner, job.id)).status).toBe(
      processed ? "processing" : "queued",
    );
  }
});

it("reconciles a lost publish reply with the same container and a receipt without a guessed media ID", async () => {
  const f = fixture();
  const job = await f.submit();
  await f.runner().process(job.id);
  f.provider.publish.mockRejectedValueOnce(new MetaPublishError("unavailable"));
  await f.runner().process(job.id);
  expect(await f.publishing.get(f.owner, job.id)).toMatchObject({
    status: "checking",
    retryable: false,
  });
  f.disable();
  f.provider.status.mockResolvedValueOnce("PUBLISHED");
  f.advance();
  await f.runner().process(job.id);
  expect(await f.publishing.get(f.owner, job.id)).toMatchObject({
    status: "published",
    receipt: { mediaId: null, permalink: null },
  });
  expect(f.provider.publish).toHaveBeenCalledTimes(1);
  expect(f.provider.permalink).not.toHaveBeenCalled();
});

it("never publishes an errored upload if Meta later reports that container ready", async () => {
  const f = fixture();
  const job = await f.submit();
  await f.runner().process(job.id);
  f.provider.status.mockResolvedValueOnce("ERROR");
  await f.runner().process(job.id);
  expect(await f.publishing.get(f.owner, job.id)).toMatchObject({
    status: "failed",
    failure: "container_failed",
  });
  f.advance();
  await f.runner().process(job.id);
  expect(f.provider.status).toHaveBeenCalledTimes(1);
  expect(f.provider.create).toHaveBeenCalledTimes(1);
  expect(f.provider.publish).not.toHaveBeenCalled();
});

it("keeps an error reported after a lost publish reply in read-only reconciliation", async () => {
  const f = fixture();
  const job = await f.submit();
  await f.runner().process(job.id);
  f.provider.publish.mockRejectedValueOnce(new MetaPublishError("unavailable"));
  await f.runner().process(job.id);
  f.provider.status.mockResolvedValue("ERROR");
  for (let poll = 0; poll < 5; poll++) {
    f.advance();
    await f.runner().process(job.id);
  }
  expect(await f.publishing.get(f.owner, job.id)).toMatchObject({
    status: "checking",
    canCheck: true,
    retryable: false,
  });
  expect((await f.submit()).id).toBe(job.id);
  expect(f.provider.create).toHaveBeenCalledTimes(1);
  expect(f.provider.publish).toHaveBeenCalledTimes(1);
});

it("recovers a stale publishing lease without ever sending a new publish request", async () => {
  const f = fixture();
  const job = await f.submit();
  await f.runner().process(job.id);
  const lease = randomUUID();
  await f.store.claim(job.id, lease, f.now(), 120_000);
  await f.store.save(job.id, lease, f.now(), {
    status: "publishing",
    nextRunAt: f.now() + 60_000,
  });
  f.advance(120_001);
  f.provider.status.mockResolvedValueOnce("PUBLISHED");
  await f.runner().process(job.id);
  expect(await f.publishing.get(f.owner, job.id)).toMatchObject({
    status: "published",
  });
  expect(f.provider.publish).not.toHaveBeenCalled();
});

it("keeps the published receipt recoverable if storing the successful provider response fails", async () => {
  const f = fixture();
  const job = await f.submit();
  await f.runner().process(job.id);
  const original = f.store.save.bind(f.store);
  const failing = vi
    .spyOn(f.store, "save")
    .mockImplementation(async (id, lease, now, patch) => {
      if (patch.status === "published")
        throw Error("Mongo interrupted receipt write");
      return original(id, lease, now, patch);
    });
  try {
    await expect(f.runner().process(job.id)).rejects.toThrow(
      "interrupted receipt write",
    );
  } finally {
    failing.mockRestore();
  }
  expect((await f.store.get(f.owner, job.id))?.status).toBe("publishing");
  f.advance();
  f.provider.status.mockResolvedValueOnce("PUBLISHED");
  await f.runner().process(job.id);
  expect(await f.publishing.get(f.owner, job.id)).toMatchObject({
    status: "published",
    receipt: { mediaId: null },
  });
  expect(f.provider.publish).toHaveBeenCalledTimes(1);
});

it("refuses to publish if the confirmed export changes after Meta has processed it", async () => {
  const f = fixture();
  const job = await f.submit();
  await f.runner().process(job.id);
  f.media.sha256 = "b".repeat(64);
  await f.runner().process(job.id);
  expect(await f.publishing.get(f.owner, job.id)).toMatchObject({
    status: "failed",
    failure: "export_unavailable",
  });
  expect(f.provider.publish).not.toHaveBeenCalled();
});

it("blocks unsent publishes when the account disconnects after the quota check", async () => {
  const f = fixture();
  const job = await f.submit();
  await f.runner().process(job.id);
  f.provider.quota.mockImplementationOnce(async () => {
    f.setAccess(null);
    return { used: 3, limit: 10 };
  });
  await f.runner().process(job.id);
  expect(await f.publishing.get(f.owner, job.id)).toMatchObject({
    status: "reconnect_required",
    failure: "connection_changed",
    retryable: true,
  });
  expect(f.provider.publish).not.toHaveBeenCalled();
});

it("cannot revive a previous attempt’s media grant after a fresh confirmation", async () => {
  const f = fixture();
  const job = await f.submit();
  await f.runner().process(job.id);
  const original = f.grant.issue.mock.calls[0]?.[0] as HandoffBinding;
  expect(await f.store.permitsMedia(original)).toBe(true);
  expect(
    await f.store.permitsMedia({ ...original, exportId: randomUUID() }),
  ).toBe(false);
  f.provider.status.mockResolvedValueOnce("ERROR");
  await f.runner().process(job.id);
  expect(await f.store.permitsMedia(original)).toBe(false);
  await f.submit();
  await f.runner().process(job.id);
  const fresh = f.grant.issue.mock.calls[1]?.[0] as HandoffBinding;
  expect(fresh.attemptId).not.toBe(original.attemptId);
  expect(await f.store.permitsMedia(original)).toBe(false);
  expect(await f.store.permitsMedia(fresh)).toBe(true);
});

it("stops on provider quota, classifies rate limits and expires a container without publishing", async () => {
  const f = fixture();
  const key = randomUUID();
  const job = await f.submit(key);
  f.provider.quota.mockResolvedValueOnce({ used: 10, limit: 10 });
  await f.runner().process(job.id);
  expect(await f.publishing.get(f.owner, job.id)).toMatchObject({
    status: "failed",
    failure: "quota_reached",
    retryable: true,
  });
  expect(f.provider.create).not.toHaveBeenCalled();
  expect((await f.submit(key)).status).toBe("failed");
  expect((await f.submit()).status).toBe("queued");
  f.provider.create.mockRejectedValueOnce(new MetaPublishError("rate_limit"));
  await f.runner().process(job.id);
  expect(await f.publishing.get(f.owner, job.id)).toMatchObject({
    status: "failed",
    failure: "rate_limited",
  });
  await f.submit();
  await f.runner().process(job.id);
  f.provider.status.mockResolvedValueOnce("EXPIRED");
  await f.runner().process(job.id);
  expect(await f.publishing.get(f.owner, job.id)).toMatchObject({
    status: "expired",
    failure: "container_expired",
    retryable: true,
  });
  expect(f.provider.publish).not.toHaveBeenCalled();
});

it("bounds ambiguous polling and resumes read-only after an owner check", async () => {
  const f = fixture();
  const job = await f.submit();
  await f.runner().process(job.id);
  f.provider.publish.mockRejectedValueOnce(new MetaPublishError("rejected"));
  await f.runner().process(job.id);
  for (let i = 0; i < 6; i++) {
    f.advance();
    await f.runner().process(job.id);
  }
  expect(f.provider.status).toHaveBeenCalledTimes(6);
  expect(await f.publishing.get(f.owner, job.id)).toMatchObject({
    status: "checking",
    canCheck: true,
    retryable: false,
  });
  expect((await f.submit()).status).toBe("checking");
  await f.publishing.check(f.owner, job.id);
  f.setAccess({
    ...f.access,
    connectionId: randomUUID(),
    token: "refreshed-fixture",
  });
  f.provider.status.mockResolvedValueOnce("PUBLISHED");
  await f.runner().process(job.id);
  expect((await f.publishing.get(f.owner, job.id)).status).toBe("published");
  expect(f.provider.publish).toHaveBeenCalledTimes(1);
});

it("exposes owner-scoped 202 confirmation, history and receipt reads over HTTP", async () => {
  const f = fixture();
  const identity = {
    authenticate: async (token: string) => {
      if (token === "owner") return { id: f.owner };
      if (token === "other") return { id: randomUUID() };
      throw new UnauthorizedException();
    },
  };
  class TestModule {}
  Module({
    controllers: [InstagramPublishController],
    providers: [
      { provide: IdentityService, useValue: identity },
      { provide: InstagramPublishing, useValue: f.publishing },
    ],
  })(TestModule);
  const app = await NestFactory.create(TestModule, { logger: false });
  app.setGlobalPrefix("v1");
  await app.listen(0, "127.0.0.1");
  try {
    const base = `${await app.getUrl()}/v1`;
    const path = `/video/projects/${f.projectId}/exports/${f.exportId}/instagram-publishes`;
    const request = (token = "owner", body: unknown = f.input) =>
      fetch(`${base}${path}`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
          "idempotency-key": randomUUID(),
        },
        body: JSON.stringify(body),
      });
    expect((await request("anonymous")).status).toBe(401);
    expect(
      (await request("owner", { ...f.input, confirmed: false })).status,
    ).toBe(400);
    const accepted = await request();
    expect(accepted.status).toBe(202);
    expect(accepted.headers.get("cache-control")).toContain("no-store");
    const job = await accepted.json();
    expect(
      (
        await fetch(`${base}/instagram-publishes/${job.id}`, {
          headers: { authorization: "Bearer other" },
        })
      ).status,
    ).toBe(404);
    const history = await fetch(`${base}${path}`, {
      headers: { authorization: "Bearer owner" },
    });
    expect(await history.json()).toMatchObject({
      enabled: true,
      items: [{ id: job.id, status: "queued" }],
    });
    expect(f.provider.publish).not.toHaveBeenCalled();
  } finally {
    await app.close();
  }
});

it("uses fixed Graph endpoints and keeps the handoff URL and credentials out of provider request URLs", async () => {
  const f = fixture();
  const request = vi.fn<typeof fetch>();
  request.mockResolvedValueOnce(
    Response.json({ data: [{ quota_usage: 5, config: { quota_total: 25 } }] }),
  );
  request.mockResolvedValueOnce(Response.json({ id: "34567890123" }));
  request.mockResolvedValueOnce(Response.json({ status_code: "FINISHED" }));
  request.mockResolvedValueOnce(Response.json({ id: "45678901234" }));
  request.mockResolvedValueOnce(
    Response.json({
      id: "45678901234",
      permalink: "https://attacker.example/reel/fixture",
    }),
  );
  const adapter = new MetaInstagramPublisher(request);
  expect(await adapter.quota(f.access)).toEqual({ used: 5, limit: 25 });
  expect(
    await adapter.create(f.access, {
      videoUrl: "https://private.fixture/media.mp4",
      caption: "Science",
      shareToFeed: true,
    }),
  ).toBe("34567890123");
  expect(await adapter.status(f.access, "34567890123")).toBe("FINISHED");
  expect(await adapter.publish(f.access, "34567890123")).toBe("45678901234");
  expect(await adapter.permalink(f.access, "45678901234")).toBeNull();
  for (const [url, init] of request.mock.calls) {
    expect(String(url)).toMatch(/^https:\/\/graph\.facebook\.com\/v27\.0\//);
    expect(String(url)).not.toMatch(/private-fixture|private\.fixture/);
    expect(init?.headers).toMatchObject({
      Authorization: "Bearer private-fixture",
    });
  }
  expect(String(request.mock.calls[1]?.[1]?.body)).toContain(
    "share_to_feed=true",
  );
  expect(String(request.mock.calls[3]?.[1]?.body)).toBe(
    "creation_id=34567890123",
  );
});

it.skipIf(!uri || !redis)(
  "recovers a durable confirmation created while the Redis consumer is stopped",
  async () => {
    const f = fixture(true);
    const job = await f.submit();
    expect((await f.publishing.get(f.owner, job.id)).status).toBe("queued");
    const runtime = new InstagramPublishRuntime(redis!, f.store, f.runner());
    runtime.onModuleInit();
    try {
      await vi.waitFor(
        async () => {
          expect(await f.publishing.get(f.owner, job.id)).toMatchObject({
            status: "published",
          });
        },
        { timeout: 13_000, interval: 100 },
      );
      expect(f.provider.publish).toHaveBeenCalledTimes(1);
    } finally {
      await runtime.onModuleDestroy();
    }
  },
  20_000,
);

it("persists the resumable container and uploads exact bytes without a public grant", async () => {
  const f = fixture();
  const job = await f.submit();
  f.provider.upload.mockImplementationOnce(async (_access, container) => {
    expect((await f.store.get(f.owner, job.id))?.containerId).toBe(container);
  });
  await f.runner(true).process(job.id);
  expect(f.grant.issue).not.toHaveBeenCalled();
  expect(f.verifyDelivery).not.toHaveBeenCalled();
  expect(f.provider.create).not.toHaveBeenCalled();
  expect(f.provider.upload).toHaveBeenCalledWith(
    f.access,
    "34567890123",
    Buffer.from("approved-fixture-bytes"),
  );
  await f.runner(true).process(job.id);
  expect(f.provider.publish).toHaveBeenCalledTimes(1);
});

it("keeps a failed byte upload terminal even if the container later reports ready", async () => {
  const f = fixture();
  f.provider.upload.mockRejectedValueOnce(Error("Upload interrupted"));
  const job = await f.submit();
  await f.runner(true).process(job.id);
  await f.runner(true).process(job.id);
  expect((await f.publishing.get(f.owner, job.id)).status).toBe("failed");
  expect(f.provider.publish).not.toHaveBeenCalled();
  expect(f.provider.status).not.toHaveBeenCalled();
});

it("sends resumable bytes only to the fixed Meta upload endpoint and requires success", async () => {
  const request = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ id: "34567890123" }))
    .mockResolvedValueOnce(Response.json({ success: true }))
    .mockResolvedValueOnce(Response.json({ success: false }));
  const provider = new MetaInstagramPublisher(request);
  const access = fixture().access;
  const container = await provider.createUpload(access, {
    caption: "Caption",
    shareToFeed: false,
  });
  const bytes = Buffer.from("MP4 bytes");
  await provider.upload(access, container, bytes);
  expect(request.mock.calls[0][1]?.body?.toString()).toContain(
    "upload_type=resumable",
  );
  expect(request.mock.calls[1][0]).toBe(
    "https://rupload.facebook.com/ig-api-upload/v27.0/34567890123",
  );
  expect(request.mock.calls[1][1]).toMatchObject({
    headers: {
      Authorization: "OAuth " + access.token,
      offset: "0",
      file_size: String(bytes.length),
    },
    body: new Uint8Array(bytes),
    redirect: "error",
  });
  await expect(provider.upload(access, container, bytes)).rejects.toThrow();
});
