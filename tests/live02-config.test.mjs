import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { validateLiveConfig } from "../scripts/live-config.mjs";

const valid = {
  MONGODB_URI: "mongodb://db.internal/test",
  MONGODB_DB: "staging",
  REDIS_URL: `redis://default:${"r".repeat(48)}@redis:6379`,
  GENERATION_WORKER_SECRET: "g".repeat(48),
  AUTH_SECRET: "a".repeat(48),
  PASSWORD_RESET_MAIL_WEBHOOK_URL: "https://mail.example.com/reset",
  CORS_ORIGINS: "https://staging.example.com",
  PUBLIC_WEB_HOST: "staging.example.com",
  PUBLIC_API_HOST: "api.staging.example.com",
  NEXT_PUBLIC_API_URL: "https://api.staging.example.com/v1",
  AI_PROVIDER: "groq",
  GROQ_API_KEY: "synthetic-provider-key",
  GENERATION_API_URL: "http://api:3001",
};

test("live API and worker accept complete isolated configuration", () => {
  assert.deepEqual(validateLiveConfig("api", valid), []);
  assert.deepEqual(validateLiveConfig("worker", valid), []);
});

test("live recovery requires a Resend key and a sender on the public web domain", () => {
  const resend = {
    ...valid,
    PASSWORD_RESET_MAIL_WEBHOOK_URL: "",
    PASSWORD_RESET_MAIL_PROVIDER: "resend",
    PASSWORD_RESET_FROM: "recovery@mail.staging.example.com",
    RESEND_API_KEY: "synthetic-resend-key",
  };
  assert.deepEqual(validateLiveConfig("api", resend), []);
  const errors = validateLiveConfig("api", {
    ...resend,
    PASSWORD_RESET_FROM: "recovery@other.example",
    RESEND_API_KEY: "",
  });
  assert.ok(errors.some((error) => error.includes("PASSWORD_RESET_FROM")));
  assert.ok(errors.some((error) => error.includes("RESEND_API_KEY")));
});

test("live API rejects missing secrets, localhost origins, and fake AI", () => {
  const errors = validateLiveConfig("api", {
    ...valid,
    AUTH_SECRET: "local-compose-secret-not-for-production",
    GENERATION_WORKER_SECRET: "",
    CORS_ORIGINS: "http://localhost:3000,https://example.com/path",
    AI_PROVIDER: "fake",
    PASSWORD_RESET_MAIL_WEBHOOK_URL: "http://localhost:3002",
  });
  for (const field of [
    "AUTH_SECRET",
    "GENERATION_WORKER_SECRET",
    "CORS_ORIGINS",
    "AI_PROVIDER",
    "PASSWORD_RESET_MAIL_WEBHOOK_URL",
  ])
    assert.ok(
      errors.some((error) => error.includes(field)),
      field,
    );
});

test("web build requires a non-local HTTPS API URL", () => {
  assert.deepEqual(
    validateLiveConfig("web-build", {
      NEXT_PUBLIC_API_URL: "https://api.example.com/v1",
    }),
    [],
  );
  for (const url of [
    "http://localhost:3001/v1",
    "https://127.0.0.1/v1",
    "https://api.example.com",
    "",
  ]) {
    assert.ok(
      validateLiveConfig("web-build", { NEXT_PUBLIC_API_URL: url }).length,
      url,
    );
  }
});

test("worker refuses to start without its generation queue connection", () => {
  const result = spawnSync(
    process.execPath,
    ["scripts/live-config.mjs", "worker"],
    {
      env: { ...valid, GENERATION_API_URL: "", GENERATION_WORKER_SECRET: "" },
      encoding: "utf8",
    },
  );
  assert.equal(result.status, 1);
  assert.match(result.stderr, /GENERATION_API_URL/);
  assert.match(result.stderr, /GENERATION_WORKER_SECRET/);
  assert.doesNotMatch(result.stderr, /synthetic-provider-key/);
});

test("rejects invalid and loopback database and queue addresses", () => {
  const errors = validateLiveConfig("api", {
    ...valid,
    MONGODB_URI: "mongodb://localhost:27017/test",
    REDIS_URL: "https://redis.example.com",
  });
  assert.ok(errors.some((error) => error.includes("MONGODB_URI")));
  assert.ok(errors.some((error) => error.includes("REDIS_URL")));
  assert.deepEqual(
    validateLiveConfig("api", {
      ...valid,
      MONGODB_URI:
        "mongodb://first.internal:27017,second.internal:27017/test?replicaSet=rs0",
    }),
    [],
  );
});

test("live Redis requires authentication and TLS for external hosts", () => {
  for (const url of [
    "redis://redis:6379",
    `redis://:${"r".repeat(48)}@remote.example:6379`,
  ]) {
    assert.ok(
      validateLiveConfig("worker", { ...valid, REDIS_URL: url }).some((error) =>
        error.includes("REDIS_URL"),
      ),
    );
  }
  assert.deepEqual(
    validateLiveConfig("worker", {
      ...valid,
      REDIS_URL: `rediss://:${"r".repeat(48)}@remote.example:6380`,
    }),
    [],
  );
});

test("live video requires complete private R2 configuration on both services", () => {
  for (const role of ["api", "worker"]) {
    const errors = validateLiveConfig(role, {
      ...valid,
      VIDEO_JOBS_ENABLED: "true",
      VIDEO_STORAGE_PROVIDER: "local",
    });
    assert.ok(errors.some((error) => error.includes("R2 storage")));
    assert.ok(errors.some((error) => error.includes("R2_NAMESPACE")));
  }
});
