import "reflect-metadata";
import { randomBytes, createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  InstagramService,
  instagramConfig,
} from "../apps/api/src/instagram/instagram.service.js";
import { MemoryInstagramStore } from "../apps/api/src/instagram/instagram-store.js";
import {
  InstagramAccessExpired,
  MetaInstagramProvider,
  type InstagramGrant,
} from "../apps/api/src/instagram/instagram-provider.js";

function fixture() {
  const store = new MemoryInstagramStore();
  let clock = 1_800_000_000_000;
  const config = {
    appId: "123456789",
    appSecret: "fixture-secret",
    configId: "987654321",
    encryptionKey: randomBytes(32).toString("base64"),
    redirectUri: "https://creator.example/instagram/callback",
    allowedCreators: new Set(["owner"]),
  };
  const grant: InstagramGrant = {
    token: "fixture-private-token",
    expiresAt: clock + 86400000,
    businessId: "23456789",
    subjectId: "12345678",
    accounts: [{ id: "34567890", username: "creatorpulse_official" }],
  };
  const provider = {
    authorize: (state: string) =>
      "https://www.facebook.com/v27.0/dialog/oauth?state=" + state,
    exchange: vi.fn(async () => structuredClone(grant)),
    inspect: vi.fn(async () => structuredClone(grant)),
    revoke: vi.fn(async () => {}),
  };
  const service = new InstagramService(store, provider, config, () => clock);
  async function start(session = "session") {
    const { authorizationUrl } = await service.connect(
      "owner",
      session,
      "/app/settings/profile",
    );
    return new URL(authorizationUrl).searchParams.get("state")!;
  }
  async function finish() {
    const state = await start();
    return service.complete("owner", "session", {
      state,
      code: "fixture-code",
    });
  }
  return {
    store,
    config,
    grant,
    provider,
    service,
    start,
    finish,
    advance: () => {
      clock += 86400001;
    },
  };
}
describe("IGP-02 connection lifecycle", () => {
  it("verifies signed Meta deauthorization and makes repeated notices safe", async () => {
    const f = fixture();
    await f.finish();
    const payload = Buffer.from(
      JSON.stringify({
        algorithm: "HMAC-SHA256",
        user_id: f.grant.subjectId,
        issued_at: 1_800_000_000,
      }),
    ).toString("base64url");
    const signature = createHmac("sha256", f.config.appSecret)
      .update(payload)
      .digest("base64url");
    await expect(f.service.deauthorize("invalid." + payload)).rejects.toThrow(
      "Invalid Meta",
    );
    expect((await f.service.status("owner")).status).toBe("connected");
    await f.service.deauthorize(signature + "." + payload);
    await f.service.deauthorize(signature + "." + payload);
    expect((await f.service.status("owner")).connection).toBeNull();
    expect(f.provider.revoke).toHaveBeenCalledTimes(1);
  });
  it("does not save an exchanged grant after the CreatorPulse session ends", async () => {
    const f = fixture();
    const state = await f.start();
    await expect(
      f.service.complete(
        "owner",
        "session",
        { state, code: "fixture" },
        async () => {
          throw Error("session ended");
        },
      ),
    ).rejects.toThrow("could not complete");
    expect((await f.service.status("owner")).connection).toBeNull();
    expect(f.provider.revoke).toHaveBeenCalledWith(f.grant.token);
  });
  it("rejects selecting an account outside the approved grant", async () => {
    const f = fixture();
    const state = await f.start();
    await expect(
      f.service.complete("owner", "session", {
        state,
        code: "fixture",
        accountId: "99999999",
      }),
    ).rejects.toThrow("eligible");
    expect((await f.service.status("owner")).connection).toBeNull();
  });
  it("encrypts tokens, exposes only safe status and prevents cross-owner and replay callbacks", async () => {
    const f = fixture();
    const state = await f.start();
    await expect(
      f.service.complete("owner", "another-session", { state, code: "x" }),
    ).rejects.toThrow("another session");
    const result = await f.service.complete("owner", "session", {
      state,
      code: "fixture",
    });
    expect(result).toMatchObject({
      status: "connected",
      connection: { username: "creatorpulse_official" },
    });
    expect(JSON.stringify(await f.store.read("owner"))).not.toContain(
      f.grant.token,
    );
    expect(JSON.stringify(result)).not.toMatch(
      /encryptedToken|businessId|fixture-private/,
    );
    expect((await f.service.status("other")).connection).toBeNull();
    await expect(
      f.service.complete("owner", "session", { state, code: "fixture" }),
    ).rejects.toThrow();
    await expect(
      f.service.connect("other", "session", "/app/settings/profile"),
    ).rejects.toThrow("not enabled");
    expect(f.provider.exchange).toHaveBeenCalledTimes(1);
    await f.service.refresh("owner");
    expect(f.provider.inspect).toHaveBeenCalledWith(f.grant.token);
  });
  it("consumes cancelled and expired authorizations without a provider call", async () => {
    const f = fixture();
    const state = await f.start();
    expect(
      await f.service.complete("owner", "session", {
        state,
        error: "access_denied",
      }),
    ).toMatchObject({ cancelled: true });
    expect(f.provider.exchange).not.toHaveBeenCalled();
    const expired = await f.start();
    f.advance();
    await expect(
      f.service.complete("owner", "session", { state: expired, code: "x" }),
    ).rejects.toThrow();
    await expect(
      f.service.connect("owner", "session", "https://evil.test/"),
    ).rejects.toThrow("return page");
  });
  it("preserves the exact export in a cancelled OAuth return and rejects extra URL parameters", async () => {
    const f = fixture();
    const project = "bb91d328-b72f-43b9-80a0-a72a563d9de2";
    const exportId = "c7c31e0c-9d40-42ad-8ef2-c25bcd892600";
    const path = `/app/videos/${project}?instagramExport=${exportId}`;
    const { authorizationUrl } = await f.service.connect(
      "owner",
      "session",
      path,
    );
    const state = new URL(authorizationUrl).searchParams.get("state");
    await expect(
      f.service.complete("owner", "session", { state, error: "access_denied" }),
    ).resolves.toMatchObject({ cancelled: true, returnPath: path });
    await expect(
      f.service.connect(
        "owner",
        "session",
        `${path}&next=https://example.test`,
      ),
    ).rejects.toThrow("return page");
  });
  it("consumes state atomically for simultaneous callbacks", async () => {
    const f = fixture();
    const state = await f.start();
    const results = await Promise.allSettled([
      f.service.complete("owner", "session", { state, code: "x" }),
      f.service.complete("owner", "session", { state, code: "x" }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(f.provider.exchange).toHaveBeenCalledTimes(1);
  });
  it("revokes on disconnect and preserves a durable retry after provider outage", async () => {
    const f = fixture();
    await f.finish();
    f.provider.revoke.mockRejectedValueOnce(
      new Error("fixture upstream unavailable"),
    );
    const disconnected = await f.service.disconnect("owner");
    expect(disconnected).toMatchObject({
      status: "disconnected",
      connection: null,
      revocationPending: true,
    });
    await expect(
      f.service.connect("owner", "session", "/app/settings/profile"),
    ).rejects.toThrow("Finish disconnecting");
    expect(await f.service.disconnect("owner")).toMatchObject({
      revocationPending: false,
    });
    expect(f.provider.revoke).toHaveBeenCalledWith(f.grant.token);
    expect((await f.store.read("owner")).pendingRevocations).toEqual([]);
  });
  it("does not restore a connection from an in-flight check or callback after disconnect", async () => {
    const f = fixture();
    await f.finish();
    let release!: () => void;
    f.provider.inspect.mockImplementationOnce(async () => {
      await new Promise<void>((r) => {
        release = r;
      });
      return f.grant;
    });
    const check = f.service.refresh("owner");
    await vi.waitFor(() => expect(release).toBeTypeOf("function"));
    await f.service.disconnect("owner");
    release();
    await expect(check).rejects.toThrow("changed");
    expect((await f.service.status("owner")).connection).toBeNull();

    const state = await f.start();
    f.provider.exchange.mockImplementationOnce(async () => {
      await new Promise<void>((r) => {
        release = r;
      });
      return f.grant;
    });
    const callback = f.service.complete("owner", "session", {
      state,
      code: "x",
    });
    await vi.waitFor(() =>
      expect(f.provider.exchange).toHaveBeenCalledTimes(2),
    );
    await f.service.disconnect("owner");
    release();
    await expect(callback).rejects.toThrow("changed");
    expect((await f.service.status("owner")).connection).toBeNull();
  });
  it("requires reconnect after expiry or removed asset and preserves old data on temporary outages", async () => {
    const f = fixture();
    await f.finish();
    const previous = (await f.service.status("owner")).connection?.id;
    f.provider.inspect.mockRejectedValueOnce(new Error("outage"));
    await expect(f.service.refresh("owner")).rejects.toThrow("unavailable");
    expect((await f.service.status("owner")).status).toBe("connected");
    f.provider.inspect.mockResolvedValueOnce({
      ...f.grant,
      accounts: [{ id: "99999999", username: "another" }],
    });
    expect((await f.service.refresh("owner")).status).toBe(
      "reconnect_required",
    );
    await f.finish();
    expect((await f.service.status("owner")).connection?.id).toBe(previous);
    f.advance();
    expect((await f.service.status("owner")).status).toBe("reconnect_required");
  });
  it("uses a new connection identity when the selected Instagram destination changes", async () => {
    const f = fixture();
    const first = await f.finish();
    f.grant.accounts = [{ id: "45678901", username: "new_destination" }];
    const next = await f.finish();
    expect(next.connection?.id).not.toBe(first.connection?.id);
  });
  it("rejects tampered ciphertext without leaking token errors", async () => {
    const f = fixture();
    await f.finish();
    const row = await f.store.read("owner");
    row.connection!.encryptedToken = "tampered";
    await f.store.replace({ ...row, revision: row.revision + 1 }, row.revision);
    await expect(f.service.refresh("owner")).rejects.toThrow(
      "status is unavailable",
    );
  });
  it("validates complete configuration and disables the integration by default", () => {
    expect(instagramConfig({})).toBeNull();
    expect(() => instagramConfig({ INSTAGRAM_ENABLED: "true" })).toThrow(
      "incomplete",
    );
  });
});

it("uses the Unified Login endpoints, scopes, expiry and destination instead of treating /me as Instagram", async () => {
  const f = fixture();
  const calls: string[] = [];
  const fetcher = vi.fn(
    async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input));
      calls.push(url.pathname);
      expect(url.origin).toBe("https://graph.facebook.com");
      expect(init?.headers).toHaveProperty("Authorization");
      const data = url.pathname.endsWith("/debug_token")
        ? {
            data: {
              is_valid: true,
              app_id: f.config.appId,
              user_id: "12345678",
              scopes: ["instagram_basic", "instagram_content_publish"],
              expires_at: 0,
              data_access_expires_at: 0,
            },
          }
        : url.pathname.endsWith("/assigned_instagram_accounts")
          ? { data: f.grant.accounts }
          : { client_business_id: f.grant.businessId };
      return Response.json(data);
    },
  );
  const provider = new MetaInstagramProvider(f.config, fetcher);
  const authorize = new URL(provider.authorize("fixture-state"));
  expect(authorize.origin + authorize.pathname).toBe(
    "https://www.facebook.com/dialog/oauth",
  );
  expect(authorize.searchParams.get("prompt")).toBe("login");
  expect(authorize.searchParams.get("display")).toBe("popup");
  expect(authorize.searchParams.get("response_type")).toBe("code");
  expect(authorize.searchParams.get("override_default_response_type")).toBe(
    "true",
  );
  expect(authorize.searchParams.get("redirect_uri")).toBe(f.config.redirectUri);
  expect(authorize.searchParams.has("scope")).toBe(false);
  expect(await provider.inspect("fixture-token")).toMatchObject({
    businessId: f.grant.businessId,
    accounts: f.grant.accounts,
    expiresAt: null,
  });
  expect(calls).toContain("/v27.0/me/assigned_instagram_accounts");
  fetcher.mockResolvedValueOnce(Response.json({ data: { is_valid: false } }));
  await expect(provider.inspect("revoked")).rejects.toBeInstanceOf(
    InstagramAccessExpired,
  );
});
