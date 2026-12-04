export type InstagramGrant = {
  token: string;
  expiresAt: number | null;
  businessId: string;
  subjectId: string;
  accounts: Array<{ id: string; username: string }>;
};
export interface InstagramProvider {
  authorize(state: string): string;
  exchange(code: string): Promise<InstagramGrant>;
  inspect(token: string): Promise<InstagramGrant>;
  revoke(token: string): Promise<void>;
}
export type InstagramConfig = {
  appId: string;
  appSecret: string;
  configId: string;
  redirectUri: string;
  encryptionKey: string;
  allowedCreators: Set<string>;
};
export class MetaInstagramProvider implements InstagramProvider {
  constructor(
    private config: InstagramConfig,
    private fetcher = fetch,
  ) {}
  authorize(state: string) {
    const url = new URL("https://www.facebook.com/dialog/oauth");
    url.search = new URLSearchParams({
      client_id: this.config.appId,
      config_id: this.config.configId,
      redirect_uri: this.config.redirectUri,
      response_type: "code",
      override_default_response_type: "true",
      display: "popup",
      prompt: "login",
      state,
    }).toString();
    return url.href;
  }
  private async graph(
    path: string,
    token: string,
    params: Record<string, string> = {},
    method = "GET",
  ) {
    const url = new URL("https://graph.facebook.com/v27.0/" + path);
    url.search = new URLSearchParams(params).toString();
    const result = await this.fetcher(url, {
      method,
      headers: { Authorization: "Bearer " + token },
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    const body = await result.json().catch(() => ({}));
    if (!result.ok || body.error) {
      if (body.error?.code === 190) throw new InstagramAccessExpired();
      throw new Error("Instagram request failed");
    }
    return body;
  }
  async exchange(code: string) {
    const response = await this.graph(
      "oauth/access_token",
      this.config.appId + "|" + this.config.appSecret,
      {
        client_id: this.config.appId,
        client_secret: this.config.appSecret,
        redirect_uri: this.config.redirectUri,
        code,
      },
    );
    if (typeof response.access_token !== "string" || !response.access_token)
      throw new Error("Missing token");
    return this.inspect(response.access_token);
  }
  async inspect(token: string): Promise<InstagramGrant> {
    const debug = await this.graph(
      "debug_token",
      this.config.appId + "|" + this.config.appSecret,
      { input_token: token },
    );
    const info = debug.data;
    if (
      !info?.is_valid ||
      !/^\d+$/.test(String(info.user_id)) ||
      String(info.app_id) !== this.config.appId ||
      !Array.isArray(info.scopes) ||
      !["instagram_basic", "instagram_content_publish"].every((scope) =>
        info.scopes?.includes(scope),
      )
    )
      throw new InstagramAccessExpired();
    const [business, accounts] = await Promise.all([
      this.graph("me", token, { fields: "client_business_id" }),
      this.graph("me/assigned_instagram_accounts", token, {
        fields: "id,username",
        limit: "25",
      }),
    ]);
    if (!/^\d+$/.test(String(business.client_business_id)))
      throw new InstagramAccessExpired();
    const list = (accounts.data ?? []).filter(
      (item: { id?: unknown; username?: unknown }) =>
        typeof item.id === "string" &&
        /^\d+$/.test(item.id) &&
        typeof item.username === "string" &&
        /^[\w.]{1,30}$/.test(item.username),
    );
    if (!list.length) throw new InstagramAccessExpired();
    const expirations = [info.expires_at, info.data_access_expires_at].filter(
      (x) => typeof x === "number" && x > 0,
    );
    return {
      token,
      subjectId: String(info.user_id),
      businessId: String(business.client_business_id),
      accounts: list,
      expiresAt: expirations.length ? Math.min(...expirations) * 1000 : null,
    };
  }
  async revoke(token: string) {
    const result = await this.graph("me/permissions", token, {}, "DELETE");
    if (result.success !== true)
      throw new Error("Instagram revocation is unconfirmed");
  }
}
export class InstagramAccessExpired extends Error {}
