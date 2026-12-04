import "reflect-metadata";
import { Module, UnauthorizedException } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { randomBytes } from "node:crypto";
import { expect, it, vi } from "vitest";
import { IdentityService } from "../apps/api/src/identity/identity.service.js";
import { InstagramController } from "../apps/api/src/instagram/instagram.controller.js";
import { InstagramService } from "../apps/api/src/instagram/instagram.service.js";
import { MemoryInstagramStore } from "../apps/api/src/instagram/instagram-store.js";

it("authenticates every owner route and completes the connection over HTTP without returning secrets", async () => {
  const store = new MemoryInstagramStore();
  const config = {
    appId: "123",
    appSecret: "fixture",
    configId: "456",
    redirectUri: "https://example.com/instagram/callback",
    encryptionKey: randomBytes(32).toString("base64"),
    allowedCreators: new Set(["owner"]),
  };
  const provider = {
    authorize: (state: string) =>
      "https://www.facebook.com/v27.0/dialog/oauth?state=" + state,
    exchange: vi.fn(async () => ({
      token: "private-fixture-token",
      subjectId: "12345678",
      businessId: "23456789",
      expiresAt: null,
      accounts: [{ id: "34567890", username: "creatorpulse_official" }],
    })),
    inspect: vi.fn(),
    revoke: vi.fn(async () => {}),
  };
  const service = new InstagramService(store, provider, config);
  const authenticate = vi.fn(async (token: string) => {
    if (!["owner", "other"].includes(token)) throw new UnauthorizedException();
    return { id: token };
  });
  class TestModule {}
  Module({
    controllers: [InstagramController],
    providers: [
      { provide: InstagramService, useValue: service },
      { provide: IdentityService, useValue: { authenticate } },
    ],
  })(TestModule);
  const app = await NestFactory.create(TestModule, { logger: false });
  app.setGlobalPrefix("v1");
  await app.listen(0, "127.0.0.1");
  const base = (await app.getUrl()) + "/v1/integrations/instagram";
  const request = (
    suffix = "",
    method = "GET",
    body?: unknown,
    token = "owner",
  ) =>
    fetch(base + suffix, {
      method,
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      ...(body && method !== "GET" ? { body: JSON.stringify(body) } : {}),
    });
  try {
    for (const [suffix, method] of [
      ["", "GET"],
      ["/connect", "POST"],
      ["/complete", "POST"],
      ["/refresh", "POST"],
      ["", "DELETE"],
    ])
      expect((await request(suffix, method, {}, "invalid")).status).toBe(401);
    expect(
      (
        await request("/connect", "POST", {
          returnPath: "/app/settings/profile",
          token: "unexpected",
        })
      ).status,
    ).toBe(400);
    const start = await (
      await request("/connect", "POST", { returnPath: "/app/settings/profile" })
    ).json();
    const state = new URL(start.authorizationUrl).searchParams.get("state");
    expect(
      (await request("/complete", "POST", { state, code: "x" }, "other"))
        .status,
    ).toBe(503);
    const completion = await request("/complete", "POST", { state, code: "x" });
    expect(completion.status).toBe(201);
    const summary = await completion.json();
    expect(summary.status).toBe("connected");
    expect(JSON.stringify(summary)).not.toMatch(
      /private-fixture-token|encryptedToken|subjectId|businessId/,
    );
    const status = await request();
    expect(status.headers.get("cache-control")).toContain("no-store");
    expect(
      (await (await request("", "GET", undefined, "other")).json()).connection,
    ).toBeNull();
    expect(
      (await request("/complete", "POST", { state, code: "x" })).status,
    ).toBe(403);
    expect((await (await request("", "DELETE")).json()).status).toBe(
      "disconnected",
    );
    expect(provider.revoke).toHaveBeenCalledWith("private-fixture-token");
    expect(
      (
        await request(
          "/deauthorize",
          "POST",
          { signed_request: "invalid" },
          "invalid",
        )
      ).status,
    ).toBe(403);
  } finally {
    await app.close();
  }
});
