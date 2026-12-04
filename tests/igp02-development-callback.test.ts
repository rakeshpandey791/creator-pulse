import { createServer } from "node:http";
import { expect, it } from "vitest";
import {
  developmentCallbackHandler,
  startInstagramDevelopmentCallback,
} from "../apps/api/src/instagram/development-callback.js";

it("returns OAuth to the existing local web session and exposes no other path", async () => {
  const server = createServer(developmentCallbackHandler);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string")
    throw Error("Missing test server");
  const origin = `http://127.0.0.1:${address.port}`;
  try {
    const state = "a".repeat(43);
    const response = await fetch(
      `${origin}/instagram/callback?state=${state}&code=fixture-code&redirect_uri=https://untrusted.example`,
      { redirect: "manual" },
    );
    expect(response.status).toBe(303);
    const location = new URL(response.headers.get("location")!);
    expect(location.origin + location.pathname).toBe(
      "http://localhost:3000/instagram/callback",
    );
    expect(location.searchParams.get("code")).toBe("fixture-code");
    expect(location.searchParams.get("state")).toBe(state);
    expect(location.searchParams.has("redirect_uri")).toBe(false);
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect((await fetch(`${origin}/v1/auth/me`)).status).toBe(404);
    expect((await fetch(`${origin}/instagram/callback?code=x`)).status).toBe(
      400,
    );
    expect(
      (await fetch(`${origin}/instagram/callback?state=${state}`)).status,
    ).toBe(400);
    expect(
      (
        await fetch(
          `${origin}/instagram/callback?state=${state}&code=${"a".repeat(4097)}`,
        )
      ).status,
    ).toBe(400);
    expect(
      (await fetch(`${origin}/instagram/callback`, { method: "POST" })).status,
    ).toBe(404);
    const denied = await fetch(
      `${origin}/instagram/callback?state=${state}&error=access_denied`,
      { redirect: "manual" },
    );
    expect(
      new URL(denied.headers.get("location")!).searchParams.get("error"),
    ).toBe("access_denied");
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

it("does not start local TLS in production and requires the fixed development callback", async () => {
  expect(
    await startInstagramDevelopmentCallback({
      NODE_ENV: "production",
      INSTAGRAM_ENABLED: "true",
      INSTAGRAM_REDIRECT_URI: "https://localhost:3443/instagram/callback",
    }),
  ).toBeNull();
  expect(
    await startInstagramDevelopmentCallback({ INSTAGRAM_ENABLED: "false" }),
  ).toBeNull();
  expect(
    await startInstagramDevelopmentCallback({
      INSTAGRAM_ENABLED: "true",
      INSTAGRAM_REDIRECT_URI: "https://public.example/instagram/callback",
    }),
  ).toBeNull();
  await expect(
    startInstagramDevelopmentCallback({
      INSTAGRAM_ENABLED: "true",
      INSTAGRAM_REDIRECT_URI: "https://localhost:3443/other",
      INSTAGRAM_DEV_TLS_CERT: "unused",
      INSTAGRAM_DEV_TLS_KEY: "unused",
    }),
  ).rejects.toThrow("Local Instagram login needs");
});
