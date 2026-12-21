import { pathToFileURL } from "node:url";

// Used only by the isolated LIVE deployment; existing development Compose is unchanged.
export function validateLiveConfig(role, env) {
  const errors = [];
  const need = (key) => {
    if (!env[key]?.trim()) errors.push(`${key} is required`);
  };
  const httpsUrl = (key, originOnly = false) => {
    need(key);
    if (!env[key]) return;
    try {
      const url = new URL(env[key]);
      if (
        url.protocol !== "https:" ||
        url.username ||
        url.password ||
        /^(localhost|127\.|\[::1\]|0\.0\.0\.0)/i.test(url.hostname) ||
        (originOnly && (url.pathname !== "/" || url.search || url.hash))
      )
        throw new Error("invalid");
    } catch {
      errors.push(
        `${key} must be a public HTTPS ${originOnly ? "origin" : "URL"}`,
      );
    }
  };
  const secret = (key) => {
    need(key);
    if (
      env[key] &&
      (env[key].length < 32 ||
        /^(replace|change|local|example|test)/i.test(env[key]))
    )
      errors.push(
        `${key} must be a non-placeholder secret of at least 32 characters`,
      );
  };
  if (!["web-build", "api", "worker"].includes(role))
    return ["unknown live configuration role"];
  if (role === "web-build") {
    httpsUrl("NEXT_PUBLIC_API_URL");
    if (env.NEXT_PUBLIC_API_URL && !env.NEXT_PUBLIC_API_URL.endsWith("/v1"))
      errors.push("NEXT_PUBLIC_API_URL must end in /v1");
    return errors;
  }
  for (const key of ["MONGODB_URI", "MONGODB_DB", "REDIS_URL"]) need(key);
  const sameHost = env.LIVE_HOST_NETWORK === "loopback";
  for (const [key, protocols] of [
    ["MONGODB_URI", ["mongodb:", "mongodb+srv:"]],
    ["REDIS_URL", ["redis:", "rediss:"]],
  ]) {
    if (!env[key]) continue;
    try {
      const input = env[key];
      const separator = input.indexOf("://");
      const protocol = input.slice(0, separator + 1);
      if (separator < 0 || !protocols.includes(protocol))
        throw new Error("invalid");
      const authority = input.slice(separator + 3).split(/[/?#]/, 1)[0];
      const servers = authority
        .slice(authority.lastIndexOf("@") + 1)
        .split(",");
      if (key === "REDIS_URL" && servers.length !== 1)
        throw new Error("invalid");
      for (const server of servers) {
        const host = new URL(`http://${server}`).hostname;
        const localRedis =
          key === "REDIS_URL" && sameHost && host === "127.0.0.1";
        if (
          !host ||
          (!localRedis && /^(localhost|127\.|\[::1\]|0\.0\.0\.0)/i.test(host))
        )
          throw new Error("invalid");
      }
    } catch {
      errors.push(`${key} must point to a valid non-local service`);
    }
  }
  if (env.REDIS_URL) {
    try {
      const redis = new URL(env.REDIS_URL);
      if (decodeURIComponent(redis.password).length < 32)
        errors.push(
          "REDIS_URL must include an authentication secret of at least 32 characters",
        );
      if (
        redis.protocol === "redis:" &&
        redis.hostname !== "redis" &&
        !(sameHost && redis.hostname === "127.0.0.1")
      )
        errors.push(
          "REDIS_URL must use TLS outside the private Compose Redis service",
        );
    } catch {
      // The address validation above already reports malformed URLs.
    }
  }
  secret("GENERATION_WORKER_SECRET");
  if (role === "worker") {
    need("GENERATION_API_URL");
    try {
      const url = new URL(env.GENERATION_API_URL ?? "");
      if (
        !["http:", "https:"].includes(url.protocol) ||
        url.username ||
        url.password ||
        (!(sameHost && url.hostname === "127.0.0.1") &&
          /^(localhost|127\.|\[::1\]|0\.0\.0\.0)/i.test(url.hostname))
      )
        throw new Error("invalid");
    } catch {
      errors.push("GENERATION_API_URL must address the internal API service");
    }
  }
  if (role === "api") {
    secret("AUTH_SECRET");
    if (env.BETA_INVITES_ENABLED === "true") {
      secret("BETA_SIGNUP_CODE");
      const emails = (env.BETA_SIGNUP_EMAILS ?? "")
        .split(",")
        .map((email) => email.trim().toLowerCase());
      if (
        emails.length > 3 ||
        emails.some((email) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ||
        new Set(emails).size !== emails.length
      ) {
        errors.push(
          "BETA_SIGNUP_EMAILS must contain one to three distinct email addresses",
        );
      }
    } else if (
      env.BETA_SIGNUP_EMAILS !== undefined ||
      env.BETA_SIGNUP_CODE !== undefined
    ) {
      errors.push(
        "Set BETA_INVITES_ENABLED=true to build the beta signup form",
      );
    }
    const mailProvider = env.PASSWORD_RESET_MAIL_PROVIDER;
    if (mailProvider && mailProvider !== "resend" && mailProvider !== "webhook")
      errors.push("PASSWORD_RESET_MAIL_PROVIDER must be resend or webhook");
    if (mailProvider === "resend") {
      need("RESEND_API_KEY");
      const sender = env.PASSWORD_RESET_FROM ?? "";
      const senderDomain = sender.split("@").at(-1)?.toLowerCase();
      const domain = env.PUBLIC_WEB_HOST?.toLowerCase();
      if (
        !domain ||
        !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/u.test(sender) ||
        (senderDomain !== domain && !senderDomain?.endsWith(`.${domain}`))
      )
        errors.push("PASSWORD_RESET_FROM must be an address on the web domain");
    } else if (
      mailProvider === "webhook" ||
      env.BETA_INVITES_ENABLED !== "true" ||
      env.PASSWORD_RESET_MAIL_WEBHOOK_URL ||
      env.PASSWORD_RESET_ENABLED === "true"
    ) {
      httpsUrl("PASSWORD_RESET_MAIL_WEBHOOK_URL");
    }
    const origins = (env.CORS_ORIGINS ?? "")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
    if (!origins.length) errors.push("CORS_ORIGINS is required");
    for (const origin of origins) {
      const result = validateLiveOrigin(origin);
      if (!result)
        errors.push("CORS_ORIGINS must contain exact public HTTPS origins");
    }
    need("PUBLIC_WEB_HOST");
    need("PUBLIC_API_HOST");
    httpsUrl("NEXT_PUBLIC_API_URL");
    if (
      env.PUBLIC_WEB_HOST &&
      !origins.includes(`https://${env.PUBLIC_WEB_HOST}`)
    )
      errors.push("PUBLIC_WEB_HOST must match an allowed CORS origin");
    if (
      env.PUBLIC_API_HOST &&
      env.NEXT_PUBLIC_API_URL !== `https://${env.PUBLIC_API_HOST}/v1`
    )
      errors.push(
        "NEXT_PUBLIC_API_URL must match PUBLIC_API_HOST and end in /v1",
      );
    const provider = env.AI_PROVIDER?.toLowerCase();
    if (!["groq", "gemini"].includes(provider))
      errors.push("AI_PROVIDER must be groq or gemini");
    if (provider === "groq") need("GROQ_API_KEY");
    if (provider === "gemini") need("GEMINI_API_KEY");
  }
  if (env.VIDEO_JOBS_ENABLED === "true") {
    if (env.VIDEO_STORAGE_PROVIDER !== "r2")
      errors.push("Live video requires private R2 storage");
    for (const key of [
      "R2_ACCOUNT_ID",
      "R2_BUCKET",
      "R2_ACCESS_KEY_ID",
      "R2_SECRET_ACCESS_KEY",
      "R2_NAMESPACE",
    ])
      need(key);
  }
  return errors;
}

function validateLiveOrigin(origin) {
  try {
    const url = new URL(origin);
    return (
      url.protocol === "https:" &&
      url.origin === origin &&
      !url.username &&
      !url.password &&
      !/^(localhost|127\.|\[::1\]|0\.0\.0\.0)/i.test(url.hostname)
    );
  } catch {
    return false;
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const errors = validateLiveConfig(process.argv[2], process.env);
  if (errors.length) {
    console.error(`Live configuration invalid:\n- ${errors.join("\n- ")}`);
    process.exitCode = 1;
  }
}
