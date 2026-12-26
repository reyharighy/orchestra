import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { createTransport, sendMail } = vi.hoisted(() => {
  const sendMail = vi.fn();
  const createTransport = vi.fn(() => ({ sendMail }));
  return { createTransport, sendMail };
});
vi.mock("nodemailer", () => ({
  default: { createTransport },
}));
import {
  SOCIAL_PROVIDERS,
  filterConfiguredProviders,
  formatOAuthProviderList,
  getSocialProviderLabel,
} from "../src/lib/auth/providers/catalog";
import { createSocialProviderRegistry } from "../src/lib/auth/providers/config";
import { discordProvider } from "../src/lib/auth/providers/discord";
import { githubProvider } from "../src/lib/auth/providers/github";
import { googleProvider } from "../src/lib/auth/providers/google";
import { createStubSocialProvider } from "../src/lib/auth/providers/testing";
import type { EnvReader } from "../src/lib/auth/providers/types";
import { setEmailProvider } from "../src/lib/email/provider";
import {
  sendPasswordResetEmail,
  sendProfileSetPasswordEmail,
  sendSignupVerificationEmail,
} from "../src/lib/email/service";
import { createSmtpEmailProvider } from "../src/lib/email/smtp-provider";
import { StubEmailProvider } from "../src/lib/email/stub-provider";
import {
  buildSignupVerificationUrl,
  escapeHtml,
  renderPasswordResetEmail,
  renderProfileSetPasswordEmail,
  renderSignupVerificationEmail,
} from "../src/lib/email/templates";

function envFrom(values: Record<string, string>): EnvReader {
  return (name) => values[name];
}

describe("social provider definitions", () => {
  it("defines provider metadata and provider-specific sign-in prompts", () => {
    expect(SOCIAL_PROVIDERS.map((provider) => provider.id)).toEqual([
      "google",
      "github",
      "discord",
    ]);
    expect(googleProvider.label).toBe("Google");
    expect(googleProvider.description).toBe(
      "Use your Google account to sign in.",
    );
    expect(githubProvider.label).toBe("GitHub");
    expect(githubProvider.description).toBe(
      "Use your GitHub account to sign in.",
    );
    expect(discordProvider.label).toBe("Discord");
    expect(discordProvider.description).toBe(
      "Use your Discord account to sign in.",
    );

    expect(
      googleProvider.getAuthConfig(
        envFrom({
          GOOGLE_CLIENT_ID: "google-id",
          GOOGLE_CLIENT_SECRET: "google-secret",
        }),
      ),
    ).toEqual({
      clientId: "google-id",
      clientSecret: "google-secret",
      prompt: "select_account",
    });
    expect(
      githubProvider.getAuthConfig(
        envFrom({
          GITHUB_CLIENT_ID: "github-id",
          GITHUB_CLIENT_SECRET: "github-secret",
        }),
      ),
    ).toEqual({
      clientId: "github-id",
      clientSecret: "github-secret",
      prompt: "select_account",
    });
    expect(
      discordProvider.getAuthConfig(
        envFrom({
          DISCORD_CLIENT_ID: "discord-id",
          DISCORD_CLIENT_SECRET: "discord-secret",
        }),
      ),
    ).toEqual({
      clientId: "discord-id",
      clientSecret: "discord-secret",
      prompt: "consent",
    });
  });

  it("returns null config when either provider credential is missing", () => {
    expect(
      googleProvider.getAuthConfig(
        envFrom({ GOOGLE_CLIENT_ID: "only-id", GOOGLE_CLIENT_SECRET: "  " }),
      ),
    ).toBeNull();
    expect(githubProvider.getAuthConfig(envFrom({}))).toBeNull();
    expect(
      discordProvider.getAuthConfig(envFrom({ DISCORD_CLIENT_ID: "only-id" })),
    ).toBeNull();
  });

  it("uses the catalog for provider labels and provider lists", () => {
    expect(getSocialProviderLabel("google")).toBe("Google");
    expect(getSocialProviderLabel("github")).toBe("GitHub");
    expect(getSocialProviderLabel("saml")).toBe("saml");
    expect(formatOAuthProviderList(["google"])).toBe("Google");
    expect(formatOAuthProviderList(["github", "google"])).toBe(
      "GitHub or Google",
    );
    expect(formatOAuthProviderList(["google", "github", "saml"])).toBe(
      "Google, GitHub, or saml",
    );
    expect(formatOAuthProviderList(["google", "github", "discord"])).toBe(
      "Google, GitHub, or Discord",
    );
    expect(
      filterConfiguredProviders({
        google: true,
        github: false,
        discord: true,
      }).map((provider) => provider.id),
    ).toEqual(["google", "discord"]);
  });
});

describe("social provider registry", () => {
  it("configures providers through the interface using an env reader", () => {
    const registry = createSocialProviderRegistry([
      googleProvider,
      githubProvider,
    ]);
    const env = envFrom({
      GOOGLE_CLIENT_ID: "google-id",
      GOOGLE_CLIENT_SECRET: "google-secret",
    });

    expect(registry.isConfigured(env)).toEqual({
      google: true,
      github: false,
    });
    expect(registry.getAuthConfigs(env)).toEqual({
      google: {
        clientId: "google-id",
        clientSecret: "google-secret",
        prompt: "select_account",
      },
    });
  });

  it("allows tests to substitute a stub provider without real provider config", () => {
    const stub = createStubSocialProvider({
      id: "acme",
      label: "Acme",
      description: "Acme SSO",
    });
    const registry = createSocialProviderRegistry([stub]);

    expect(
      registry.isConfigured(
        envFrom({
          ACME_CLIENT_ID: "stub-id",
          ACME_CLIENT_SECRET: "stub-secret",
        }),
      ),
    ).toEqual({ acme: true });
    expect(
      registry.getAuthConfigs(
        envFrom({
          ACME_CLIENT_ID: "stub-id",
          ACME_CLIENT_SECRET: "stub-secret",
        }),
      ),
    ).toEqual({
      acme: {
        clientId: "stub-id",
        clientSecret: "stub-secret",
        prompt: "select_account",
      },
    });
  });

  it("lets a test stub override provider config behavior", () => {
    const hidden = createStubSocialProvider({
      id: "hidden",
      getAuthConfig: () => null,
    });
    const registry = createSocialProviderRegistry([hidden]);

    expect(registry.isConfigured(envFrom({}))).toEqual({ hidden: false });
    expect(registry.getAuthConfigs(envFrom({}))).toEqual({});
  });
});

const ORIGINAL_ENV = { ...process.env };

describe("email rendering", () => {
  beforeEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it("escapes HTML special characters", () => {
    expect(escapeHtml('<a href="x">&\'</a>')).toBe(
      "&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;",
    );
  });

  it("builds signup verification URLs from the app origin", () => {
    process.env.BETTER_AUTH_URL = "https://podium.example.com/";
    expect(buildSignupVerificationUrl("user+tag@example.com", "abc123")).toBe(
      "https://podium.example.com/verify-email?email=user%2Btag%40example.com&token=abc123",
    );
  });

  it("renders signup verification content with expiry information", () => {
    const rendered = renderSignupVerificationEmail(
      "https://podium.example.com/verify-email?email=a%40b.com&token=t",
    );
    expect(rendered.subject).toBe("Verify your email for Podium");
    expect(rendered.text).toContain("15 minutes");
    expect(rendered.text).toContain(
      "https://podium.example.com/verify-email?email=a%40b.com&token=t",
    );
    expect(rendered.html).toContain("Verify email and set password");
  });

  it("renders profile set-password content with expiry information", () => {
    const rendered = renderProfileSetPasswordEmail(
      "https://podium.example.com/profile/set-password?token=t",
    );
    expect(rendered.subject).toBe("Set a password for your Podium account");
    expect(rendered.text).toContain("15 minutes");
    expect(rendered.html).toContain("profile/set-password?token=t");
  });

  it("renders password reset content with expiry information", () => {
    const rendered = renderPasswordResetEmail(
      "https://podium.example.com/reset-password?token=t",
    );
    expect(rendered.subject).toBe("Reset your Podium password");
    expect(rendered.text).toContain("15 minutes");
    expect(rendered.html).toContain("reset-password?token=t");
  });
});

describe("SMTP email provider", () => {
  beforeEach(() => {
    process.env = { ...ORIGINAL_ENV };
    createTransport.mockClear();
    sendMail.mockReset();
    sendMail.mockResolvedValue(undefined);
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it("sends through the configured SMTP server", async () => {
    process.env.SMTP_HOST = "mailpit";
    process.env.SMTP_PORT = "1025";
    process.env.SMTP_SECURE = "false";
    process.env.EMAIL_FROM = "Podium <no-reply@podium.local>";

    await createSmtpEmailProvider().send({
      to: "user@example.com",
      subject: "Subject",
      text: "Text",
      html: "<p>Html</p>",
    });

    expect(createTransport).toHaveBeenCalledWith({
      host: "mailpit",
      port: 1025,
      secure: false,
    });
    expect(sendMail).toHaveBeenCalledWith({
      from: "Podium <no-reply@podium.local>",
      to: "user@example.com",
      subject: "Subject",
      text: "Text",
      html: "<p>Html</p>",
    });
  });

  it("passes SMTP auth credentials when configured", async () => {
    process.env.SMTP_HOST = "smtp.example.com";
    process.env.SMTP_PORT = "465";
    process.env.SMTP_SECURE = "true";
    process.env.SMTP_USER = "smtp-user";
    process.env.SMTP_PASSWORD = "smtp-pass";

    await createSmtpEmailProvider().send({
      to: "user@example.com",
      subject: "Subject",
      text: "Text",
      html: "<p>Html</p>",
    });

    expect(createTransport).toHaveBeenCalledWith({
      host: "smtp.example.com",
      port: 465,
      secure: true,
      auth: { user: "smtp-user", pass: "smtp-pass" },
    });
  });

  it("fails clearly when SMTP_HOST is missing", async () => {
    delete process.env.SMTP_HOST;
    await expect(
      createSmtpEmailProvider().send({
        to: "user@example.com",
        subject: "Subject",
        text: "Text",
        html: "<p>Html</p>",
      }),
    ).rejects.toThrow("SMTP_HOST is not configured");
  });
});

describe("transactional email service with stub provider", () => {
  let stub: StubEmailProvider;

  beforeEach(() => {
    process.env = { ...ORIGINAL_ENV };
    process.env.BETTER_AUTH_URL = "https://podium.example.com";
    stub = new StubEmailProvider();
    setEmailProvider(stub);
  });

  afterEach(() => {
    setEmailProvider(null);
    process.env = { ...ORIGINAL_ENV };
  });

  it("builds the expected links for signup, profile, and reset emails", async () => {
    await sendSignupVerificationEmail({
      to: "signup@example.com",
      token: "signup-token",
    });
    await sendProfileSetPasswordEmail({
      to: "profile@example.com",
      token: "profile-token",
    });
    await sendPasswordResetEmail({
      to: "reset@example.com",
      token: "reset-token",
    });

    expect(stub.messages).toHaveLength(3);
    expect(stub.messages[0].to).toBe("signup@example.com");
    expect(stub.messages[0].text).toContain(
      "https://podium.example.com/verify-email?email=signup%40example.com&token=signup-token",
    );
    expect(stub.messages[1].to).toBe("profile@example.com");
    expect(stub.messages[1].text).toContain(
      "https://podium.example.com/profile/set-password?token=profile-token",
    );
    expect(stub.messages[2].to).toBe("reset@example.com");
    expect(stub.messages[2].text).toContain(
      "https://podium.example.com/reset-password?token=reset-token",
    );
  });

  it("propagates a failing provider send", async () => {
    stub.failNext(new Error("smtp down"));
    await expect(
      sendPasswordResetEmail({ to: "reset@example.com", token: "token" }),
    ).rejects.toThrow("smtp down");
    expect(stub.messages).toHaveLength(0);
  });
});
