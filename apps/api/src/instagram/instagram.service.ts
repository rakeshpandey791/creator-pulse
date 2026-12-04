import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { isInstagramReturnPath } from "@creator-pulse/contracts";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  timingSafeEqual,
  randomBytes,
  randomUUID,
} from "node:crypto";
import {
  InstagramAccessExpired,
  type InstagramConfig,
  type InstagramGrant,
  type InstagramProvider,
} from "./instagram-provider.js";
import type { InstagramRecord, InstagramStore } from "./instagram-store.js";
import type { PublishAccess } from "./publish-provider.js";

const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export class InstagramService {
  constructor(
    private store: InstagramStore,
    private provider: InstagramProvider | null,
    private config: InstagramConfig | null,
    private now = () => Date.now(),
  ) {}
  private enabled(owner: string) {
    return Boolean(this.provider && this.config?.allowedCreators.has(owner));
  }
  private check(owner: string) {
    if (!this.enabled(owner))
      throw new ServiceUnavailableException(
        "Instagram connection is not enabled for this account.",
      );
  }
  private async save(row: InstagramRecord, revision: number) {
    if (
      !(await this.store.replace({ ...row, revision: revision + 1 }, revision))
    )
      throw new ConflictException(
        "Instagram connection changed. Reload and try again.",
      );
  }
  private seal(owner: string, id: string, token: string) {
    const iv = randomBytes(12);
    const cipher = createCipheriv(
      "aes-256-gcm",
      Buffer.from(this.config!.encryptionKey, "base64"),
      iv,
    );
    cipher.setAAD(Buffer.from(owner + "|" + id));
    return Buffer.concat([
      iv,
      cipher.update(token, "utf8"),
      cipher.final(),
      cipher.getAuthTag(),
    ]).toString("base64");
  }
  private open(owner: string, id: string, token: string) {
    const data = Buffer.from(token, "base64");
    const decipher = createDecipheriv(
      "aes-256-gcm",
      Buffer.from(this.config!.encryptionKey, "base64"),
      data.subarray(0, 12),
    );
    decipher.setAAD(Buffer.from(owner + "|" + id));
    decipher.setAuthTag(data.subarray(-16));
    return Buffer.concat([
      decipher.update(data.subarray(12, -16)),
      decipher.final(),
    ]).toString("utf8");
  }
  async status(owner: string) {
    const row = await this.store.read(owner);
    const c = row.connection;
    const expired =
      c?.expiresAt !== null &&
      c?.expiresAt !== undefined &&
      c.expiresAt <= this.now();
    return {
      enabled: this.enabled(owner),
      status: c ? (expired ? "reconnect_required" : c.status) : "disconnected",
      connection: c
        ? {
            id: c.id,
            username: c.username,
            expiresAt: c.expiresAt,
            checkedAt: c.checkedAt,
          }
        : null,
      revocationPending: row.pendingRevocations.length > 0,
    };
  }
  async handoffDestination(owner: string) {
    const connection = await this.status(owner);
    return connection.enabled && connection.status === "connected"
      ? (connection.connection?.id ?? null)
      : null;
  }
  async publishAccess(owner: string): Promise<PublishAccess | null> {
    if (!this.enabled(owner)) return null;
    const { connection } = await this.store.read(owner);
    if (
      !connection ||
      connection.status !== "connected" ||
      (connection.expiresAt !== null && connection.expiresAt <= this.now())
    )
      return null;
    try {
      return {
        token: this.open(owner, connection.id, connection.encryptedToken),
        connectionId: connection.id,
        accountId: connection.accountId,
        businessId: connection.businessId,
        username: connection.username,
      };
    } catch {
      return null;
    }
  }
  async connect(owner: string, session: string, returnPath: unknown) {
    this.check(owner);
    if (!isInstagramReturnPath(returnPath))
      throw new BadRequestException("Choose a valid return page.");
    const row = await this.store.read(owner);
    if (row.pendingRevocations.length)
      throw new ConflictException(
        "Finish disconnecting Instagram before connecting again.",
      );
    const state = randomBytes(32).toString("base64url");
    await this.save(
      {
        ...row,
        attempt: {
          stateHash: hash(state),
          sessionHash: hash(session),
          expiresAt: this.now() + 10 * 60_000,
          returnPath,
        },
      },
      row.revision,
    );
    return { authorizationUrl: this.provider!.authorize(state) };
  }
  async complete(
    owner: string,
    session: string,
    body: {
      state?: unknown;
      code?: unknown;
      error?: unknown;
      accountId?: unknown;
    },
    revalidateSession: () => Promise<unknown> = async () => {},
  ) {
    this.check(owner);
    const row = await this.store.read(owner);
    const a = row.attempt;
    if (
      !a ||
      typeof body.state !== "string" ||
      a.stateHash !== hash(body.state) ||
      a.sessionHash !== hash(session) ||
      a.expiresAt <= this.now()
    )
      throw new ForbiddenException(
        "Instagram authorization expired or belongs to another session. Connect again.",
      );
    await this.save({ ...row, attempt: null }, row.revision);
    const revision = row.revision + 1;
    if (body.error)
      return {
        ...(await this.status(owner)),
        returnPath: a.returnPath,
        cancelled: true,
      };
    if (typeof body.code !== "string" || !body.code || body.code.length > 4096)
      throw new BadRequestException("Instagram authorization code is missing.");
    let grant: InstagramGrant | undefined;
    try {
      grant = await this.provider!.exchange(body.code);
      if (grant.accounts.length !== 1 && typeof body.accountId !== "string")
        throw new BadRequestException(
          "Authorize one Instagram account, then connect again.",
        );
      const account =
        body.accountId !== undefined
          ? grant.accounts.find((c) => c.id === body.accountId)
          : grant.accounts[0];
      await revalidateSession();
      if (
        !account ||
        (grant.expiresAt !== null && grant.expiresAt <= this.now())
      )
        throw new BadRequestException("Choose an eligible Instagram account.");
      const id =
        row.connection?.accountId === account.id
          ? row.connection.id
          : randomUUID();
      await this.save(
        {
          ...row,
          attempt: null,
          connection: {
            id,
            accountId: account.id,
            subjectId: grant.subjectId,
            username: account.username,
            businessId: grant.businessId,
            configId: this.config!.configId,
            encryptedToken: this.seal(owner, id, grant.token),
            expiresAt: grant.expiresAt,
            checkedAt: this.now(),
            status: "connected",
          },
        },
        revision,
      );
    } catch (error) {
      // A code exchange can finish after logout/disconnect. Retain its encrypted
      // credential for removal without replacing a newer authorization attempt.
      if (grant) {
        const latest = await this.store.read(owner);
        if (
          !latest.connection &&
          !latest.attempt &&
          latest.pendingRevocations.length < 4
        ) {
          const id = randomUUID();
          try {
            await this.save(
              {
                ...latest,
                pendingRevocations: [
                  ...latest.pendingRevocations,
                  { id, encryptedToken: this.seal(owner, id, grant.token) },
                ],
              },
              latest.revision,
            );
            await this.disconnect(owner);
          } catch {
            // A failed provider removal remains durable for the owner's retry.
            // A competing save owns the latest authorization decision.
          }
        }
      }
      if (
        error instanceof ConflictException ||
        error instanceof BadRequestException
      )
        throw error;
      throw new ServiceUnavailableException(
        "Instagram could not complete the connection. Please connect again.",
      );
    }
    return {
      ...(await this.status(owner)),
      returnPath: a.returnPath,
      cancelled: false,
    };
  }
  async refresh(owner: string) {
    this.check(owner);
    const row = await this.store.read(owner);
    const c = row.connection;
    if (!c) return this.status(owner);
    if (c.expiresAt !== null && c.expiresAt <= this.now()) {
      await this.save(
        { ...row, connection: { ...c, status: "reconnect_required" } },
        row.revision,
      );
      return this.status(owner);
    }
    try {
      // Unified Login uses a configuration-bound system-user token, not ig_refresh_token.
      // Revalidate its expiry, granted scopes and the exact destination.
      const grant = await this.provider!.inspect(
        this.open(owner, c.id, c.encryptedToken),
      );
      const account = grant.accounts.find((a) => a.id === c.accountId);
      if (!account || grant.businessId !== c.businessId)
        throw new InstagramAccessExpired();
      await this.save(
        {
          ...row,
          connection: {
            ...c,
            username: account.username,
            expiresAt: grant.expiresAt,
            checkedAt: this.now(),
            status: "connected",
          },
        },
        row.revision,
      );
    } catch (error) {
      if (error instanceof ConflictException) throw error;
      if (error instanceof InstagramAccessExpired)
        await this.save(
          { ...row, connection: { ...c, status: "reconnect_required" } },
          row.revision,
        );
      else
        throw new ServiceUnavailableException(
          "Instagram status is unavailable. Try checking again.",
        );
    }
    return this.status(owner);
  }
  async deauthorize(signed: unknown) {
    if (!this.config || typeof signed !== "string" || signed.length > 16000)
      throw new ForbiddenException("Invalid Meta authorization notice.");
    const parts = signed.split(".");
    if (parts.length !== 2)
      throw new ForbiddenException("Invalid Meta authorization notice.");
    const [signature, payload] = parts as [string, string];
    const supplied = Buffer.from(signature, "base64url");
    const expected = createHmac("sha256", this.config.appSecret)
      .update(payload)
      .digest();
    if (
      supplied.length !== expected.length ||
      !timingSafeEqual(supplied, expected)
    )
      throw new ForbiddenException("Invalid Meta authorization notice.");
    let data;
    try {
      data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    } catch {
      throw new ForbiddenException("Invalid Meta authorization notice.");
    }
    if (
      !data ||
      typeof data !== "object" ||
      data.algorithm !== "HMAC-SHA256" ||
      !/^\d+$/.test(String(data.user_id)) ||
      !Number.isFinite(data.issued_at) ||
      data.issued_at * 1000 > this.now() + 60000 ||
      this.now() - data.issued_at * 1000 > 86400000
    )
      throw new ForbiddenException("Invalid Meta authorization notice.");
    for (const owner of await this.store.ownersForSubject(String(data.user_id)))
      await this.disconnect(owner);
    return { success: true };
  }
  async disconnect(owner: string) {
    // A disconnected or disabled integration can still finish pending provider revocation.
    const row = await this.store.read(owner);
    if (!this.config || !this.provider) {
      if (row.connection || row.pendingRevocations.length)
        throw new ServiceUnavailableException(
          "Restore Instagram configuration to finish disconnecting.",
        );
      return this.status(owner);
    }
    const c = row.connection;
    if (c) {
      if (row.pendingRevocations.length >= 4)
        throw new ConflictException(
          "Finish pending Instagram revocation first.",
        );
      row.pendingRevocations.push({
        id: c.id,
        encryptedToken: c.encryptedToken,
      });
    }
    await this.save({ ...row, attempt: null, connection: null }, row.revision);
    for (const pending of row.pendingRevocations) {
      try {
        await this.provider.revoke(
          this.open(owner, pending.id, pending.encryptedToken),
        );
      } catch (error) {
        if (!(error instanceof InstagramAccessExpired)) continue;
      }
      const latest = await this.store.read(owner);
      await this.save(
        {
          ...latest,
          pendingRevocations: latest.pendingRevocations.filter(
            (p) => p.id !== pending.id,
          ),
        },
        latest.revision,
      );
    }
    return this.status(owner);
  }
}

export function instagramConfig(
  env: NodeJS.ProcessEnv,
): InstagramConfig | null {
  if (env.INSTAGRAM_ENABLED !== "true") return null;
  const {
    META_APP_ID: appId,
    META_APP_SECRET: appSecret,
    INSTAGRAM_CONFIG_ID: configId,
    INSTAGRAM_REDIRECT_URI: redirectUri,
    INSTAGRAM_TOKEN_ENCRYPTION_KEY: encryptionKey,
  } = env;
  if (
    !appId ||
    !/^\d+$/.test(appId) ||
    !appSecret ||
    !configId ||
    !/^\d+$/.test(configId) ||
    !redirectUri ||
    !encryptionKey
  )
    throw new Error("Instagram enabled but configuration is incomplete.");
  const uri = new URL(redirectUri);
  if (
    uri.protocol !== "https:" ||
    uri.username ||
    uri.password ||
    uri.search ||
    uri.hash ||
    uri.pathname !== "/instagram/callback" ||
    Buffer.from(encryptionKey, "base64").length !== 32
  )
    throw new Error(
      "Instagram needs a fixed HTTPS callback and a 32-byte encryption key.",
    );
  return {
    appId,
    appSecret,
    configId,
    redirectUri,
    encryptionKey,
    allowedCreators: new Set(
      (env.INSTAGRAM_CREATOR_IDS ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  };
}
