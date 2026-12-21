type PasswordResetMessage = {
  to: string;
  token: string;
  expiresAt: Date;
};

export interface PasswordResetMailer {
  sendPasswordReset(message: PasswordResetMessage): Promise<void>;
}

export class ResendPasswordResetMailer implements PasswordResetMailer {
  private readonly origin: string;
  private readonly from: string;

  constructor(
    private readonly apiKey: string,
    from: string,
    publicHost: string,
  ) {
    const url = new URL(`https://${publicHost}`);
    const host = url.hostname;
    const senderDomain = from.split("@").at(-1)?.toLowerCase();
    if (
      !apiKey.trim() ||
      !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/u.test(from) ||
      url.origin !== `https://${publicHost}` ||
      !host.includes(".") ||
      !senderDomain ||
      (senderDomain !== host && !senderDomain.endsWith(`.${host}`))
    ) {
      throw new Error("Configure a public web host and a sender on its domain");
    }
    this.origin = url.origin;
    this.from = `ReelRahi <${from}>`;
  }

  async sendPasswordReset(message: PasswordResetMessage): Promise<void> {
    const link = new URL("/reset-password", this.origin);
    link.hash = new URLSearchParams({ token: message.token }).toString();
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: this.from,
        to: [message.to],
        subject: "Reset your ReelRahi password",
        text: [
          "Use this one-time link to reset your ReelRahi password.",
          link.href,
          `The link expires at ${message.expiresAt.toISOString()} (UTC).`,
          "If you did not ask to reset your password, you can ignore this email.",
        ].join("\n\n"),
      }),
    });
    if (!response.ok) {
      throw new Error(
        `Password reset mail adapter returned ${response.status}`,
      );
    }
  }
}

export class DevelopmentMailSink implements PasswordResetMailer {
  readonly messages: Array<{ to: string; token: string; expiresAt: Date }> = [];

  async sendPasswordReset(message: {
    to: string;
    token: string;
    expiresAt: Date;
  }): Promise<void> {
    this.messages.push({ ...message });
  }
}

export class WebhookPasswordResetMailer implements PasswordResetMailer {
  constructor(private readonly webhookUrl: string) {}

  async sendPasswordReset(message: {
    to: string;
    token: string;
    expiresAt: Date;
  }): Promise<void> {
    const response = await fetch(this.webhookUrl, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
      headers: { "content-type": "application/json" },
      body: JSON.stringify(message),
    });
    if (!response.ok) {
      throw new Error(
        `Password reset mail adapter returned ${response.status}`,
      );
    }
  }
}
