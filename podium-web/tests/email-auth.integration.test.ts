import { verifyPassword } from "better-auth/crypto";
import { and, eq, like } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  AuthValidationError,
  EMAIL_RESEND_COOLDOWN_SECONDS,
  derivePlaceholderName,
} from "../src/lib/auth/credentials";
import {
  completeSignupWithPassword,
  deletePendingSignupForEmail,
  requestSignupVerification,
  validateSignupVerification,
} from "../src/lib/auth/email-verification";
import { reserveEmailSendClientCooldown } from "../src/lib/auth/email-cooldown";
import {
  completeProfileSetPassword,
  getUserAuthMethods,
  getUserProfile,
  requestProfileSetPassword,
  updateProfileName,
  userHasPassword,
  validateProfileSetPasswordToken,
} from "../src/lib/auth/profile";
import {
  getPasswordResetCooldown,
  validatePasswordResetToken,
} from "../src/lib/auth/password-reset-tokens";
import { getAuth } from "../src/lib/auth";
import { requestPasswordResetForEmail } from "../src/lib/auth/password-reset";
import { formatOAuthProviderList } from "../src/lib/auth/providers/catalog";
import { getDb } from "../src/lib/db";
import {
  account,
  member,
  organization,
  user,
  verification,
} from "../src/lib/db/schema";
import { setEmailProvider } from "../src/lib/email/provider";
import { StubEmailProvider } from "../src/lib/email/stub-provider";
import type { EmailMessage } from "../src/lib/email/types";

const describeDb = process.env.DATABASE_URL ? describe : describe.skip;

const trackedEmails = new Set<string>();
const trackedUserIds = new Set<string>();
const trackedOrganizationIds = new Set<string>();

function uniqueEmail(prefix: string): string {
  const email = `${prefix}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}@example.com`;
  trackedEmails.add(email);
  return email;
}

let emailProvider: StubEmailProvider;

type EmailKind = "signup" | "profile" | "reset";

const EMAIL_SUBJECTS: Record<EmailKind, string> = {
  signup: "Verify your email for Podium",
  profile: "Set a password for your Podium account",
  reset: "Reset your Podium password",
};

function emailsOf(kind: EmailKind): EmailMessage[] {
  return emailProvider.messages.filter(
    (message) => message.subject === EMAIL_SUBJECTS[kind],
  );
}

function emailCount(kind: EmailKind): number {
  return emailsOf(kind).length;
}

function latestEmail(kind: EmailKind): { to: string; token: string } {
  const messages = emailsOf(kind);
  expect(messages.length).toBeGreaterThan(0);
  const message = messages.at(-1)!;
  const match = /[?&]token=([^&\s]+)/.exec(message.text);
  expect(match).toBeTruthy();
  return { to: message.to, token: decodeURIComponent(match![1]) };
}

async function createOAuthUser(
  email: string,
  providers: string[] = ["google"],
): Promise<{ id: string; email: string }> {
  const db = getDb();
  const now = new Date();
  const id = crypto.randomUUID();
  trackedUserIds.add(id);
  await db.insert(user).values({
    id,
    name: "OAuth User",
    email,
    emailVerified: true,
    image: null,
    createdAt: now,
    updatedAt: now,
  });
  for (const providerId of providers) {
    await db.insert(account).values({
      id: crypto.randomUUID(),
      accountId: `${providerId}-${id}`,
      providerId,
      userId: id,
      password: null,
      createdAt: now,
      updatedAt: now,
    });
  }
  return { id, email };
}

async function cleanupTestData() {
  if (!process.env.DATABASE_URL) return;
  const db = getDb();
  for (const email of trackedEmails) {
    await db
      .delete(verification)
      .where(eq(verification.identifier, `email-signup:${email}`));
    await db.delete(user).where(eq(user.email, email));
  }
  for (const userId of trackedUserIds) {
    await db
      .delete(verification)
      .where(eq(verification.identifier, `set-password:${userId}`));
    await db.delete(user).where(eq(user.id, userId));
  }
  await db
    .delete(verification)
    .where(like(verification.identifier, "reset-password:%"));
  await db
    .delete(verification)
    .where(like(verification.identifier, "email-send-client-cooldown:%"));
  for (const organizationId of trackedOrganizationIds) {
    await db.delete(organization).where(eq(organization.id, organizationId));
  }
  trackedEmails.clear();
  trackedUserIds.clear();
  trackedOrganizationIds.clear();
}

describeDb("email authentication with a real database", () => {
  beforeEach(() => {
    emailProvider = new StubEmailProvider();
    setEmailProvider(emailProvider);
  });

  afterEach(async () => {
    setEmailProvider(null);
    await cleanupTestData();
  });

  afterAll(async () => {
    setEmailProvider(null);
    await cleanupTestData();
    await getDb().$client.end();
  });

  it("signs up with email verification, then creates a verified password account", async () => {
    const email = uniqueEmail("signup");
    const result = await requestSignupVerification(`  ${email.toUpperCase()} `);
    expect(result).toEqual({ status: "sent" });
    expect(emailCount("signup")).toBe(1);

    const sent = latestEmail("signup");
    expect(sent.to).toBe(email);
    expect(sent.token.length).toBeGreaterThanOrEqual(32);

    const [pending] = await getDb()
      .select()
      .from(verification)
      .where(eq(verification.identifier, `email-signup:${email}`));
    expect(pending).toBeTruthy();
    expect(pending.value).not.toBe(sent.token);
    expect(pending.expiresAt.getTime() - pending.createdAt.getTime()).toBe(
      15 * 60 * 1000,
    );

    expect(await validateSignupVerification(email, "wrong-token")).toBe(
      "invalid",
    );
    expect(await validateSignupVerification(email, sent.token)).toBe("valid");

    const mismatch = await completeSignupWithPassword({
      email,
      token: sent.token,
      password: "Password1!",
      confirmPassword: "Different1!",
    });
    expect(mismatch).toMatchObject({ status: "error", code: "validation" });
    expect(await validateSignupVerification(email, sent.token)).toBe("valid");

    const shortPassword = await completeSignupWithPassword({
      email,
      token: sent.token,
      password: "short",
      confirmPassword: "short",
    });
    expect(shortPassword).toMatchObject({
      status: "error",
      code: "validation",
    });
    expect(await validateSignupVerification(email, sent.token)).toBe("valid");

    const completed = await completeSignupWithPassword({
      email,
      token: sent.token,
      password: "Password1!",
      confirmPassword: "Password1!",
    });
    expect(completed).toEqual({ status: "success", email });

    const db = getDb();
    const [createdUser] = await db
      .select()
      .from(user)
      .where(eq(user.email, email));
    expect(createdUser.emailVerified).toBe(true);
    expect(createdUser.name).toBe(derivePlaceholderName(email));

    const accounts = await db
      .select()
      .from(account)
      .where(eq(account.userId, createdUser.id));
    expect(accounts).toHaveLength(1);
    expect(accounts[0]).toMatchObject({
      accountId: createdUser.id,
      providerId: "credential",
    });
    expect(
      await verifyPassword({
        hash: accounts[0].password ?? "",
        password: "Password1!",
      }),
    ).toBe(true);
    expect(
      await verifyPassword({
        hash: accounts[0].password ?? "",
        password: "wrong-password",
      }),
    ).toBe(false);

    expect(await validateSignupVerification(email, sent.token)).toBe(
      "already_registered",
    );
    expect(await requestSignupVerification(email)).toEqual({
      status: "existing_password",
    });
    expect(emailCount("signup")).toBe(1);
  });

  it("rejects duplicate sign-up for an existing OAuth account", async () => {
    const email = uniqueEmail("oauth-existing");
    await createOAuthUser(email, ["github", "google"]);

    const result = await requestSignupVerification(email);
    expect(result).toEqual({
      status: "existing_oauth",
      providers: ["github", "google"],
    });
    expect(emailCount("signup")).toBe(0);
    expect(formatOAuthProviderList(["google"])).toBe("Google");
    expect(formatOAuthProviderList(["github", "google"])).toBe(
      "GitHub or Google",
    );
    expect(formatOAuthProviderList(["google", "github", "saml"])).toBe(
      "Google, GitHub, or saml",
    );
  });

  it("enforces the resend cooldown and rotates verification tokens", async () => {
    const email = uniqueEmail("resend");
    expect(await requestSignupVerification(email)).toEqual({ status: "sent" });
    const first = latestEmail("signup");

    const immediate = await requestSignupVerification(email);
    expect(immediate.status).toBe("rate_limited");
    if (immediate.status === "rate_limited") {
      expect(immediate.retryAfterSeconds).toBeGreaterThan(0);
      expect(immediate.retryAfterSeconds).toBeLessThanOrEqual(60);
    }
    expect(emailCount("signup")).toBe(1);

    await getDb()
      .update(verification)
      .set({ createdAt: new Date(Date.now() - 61_000) })
      .where(eq(verification.identifier, `email-signup:${email}`));

    expect(await requestSignupVerification(email)).toEqual({ status: "sent" });
    expect(emailCount("signup")).toBe(2);
    const second = latestEmail("signup");
    expect(second.token).not.toBe(first.token);

    expect(await validateSignupVerification(email, first.token)).toBe(
      "invalid",
    );
    expect(await validateSignupVerification(email, second.token)).toBe("valid");
  });

  it("preserves a safe return path through signup verification emails", async () => {
    const email = uniqueEmail("signup-next");
    expect(
      await requestSignupVerification(email, {
        next: "/invitations/token-abc",
      }),
    ).toEqual({ status: "sent" });
    const mail = emailsOf("signup").at(-1)!;
    expect(mail.text).toContain("next=%2Finvitations%2Ftoken-abc");

    const unsafeEmail = uniqueEmail("signup-unsafe-next");
    expect(
      await requestSignupVerification(unsafeEmail, {
        next: "https://evil.example/steal",
      }),
    ).toEqual({ status: "sent" });
    const unsafeMail = emailsOf("signup").at(-1)!;
    expect(unsafeMail.text).not.toContain("next=");
    expect(unsafeMail.text).not.toContain("evil.example");
  });

  it("treats expired verification tokens as invalid and removes them", async () => {
    const email = uniqueEmail("expired");
    await requestSignupVerification(email);
    const sent = latestEmail("signup");

    await getDb()
      .update(verification)
      .set({ expiresAt: new Date(Date.now() - 1_000) })
      .where(eq(verification.identifier, `email-signup:${email}`));

    expect(await validateSignupVerification(email, sent.token)).toBe("invalid");
    const completed = await completeSignupWithPassword({
      email,
      token: sent.token,
      password: "Password1!",
      confirmPassword: "Password1!",
    });
    expect(completed).toEqual({
      status: "error",
      code: "invalid",
      message:
        "This verification link is invalid or has expired. Request a new one.",
    });

    const remaining = await getDb()
      .select()
      .from(verification)
      .where(eq(verification.identifier, `email-signup:${email}`));
    expect(remaining).toHaveLength(0);
  });

  it("returns the same invalid outcome for expired and missing tokens across auth flows", async () => {
    const db = getDb();
    const emailExpired = uniqueEmail("parity-expired");
    const emailMissing = uniqueEmail("parity-missing");
    await requestSignupVerification(emailExpired);
    const sent = latestEmail("signup");
    await db
      .update(verification)
      .set({ expiresAt: new Date(Date.now() - 1_000) })
      .where(eq(verification.identifier, `email-signup:${emailExpired}`));

    expect(await validateSignupVerification(emailExpired, sent.token)).toBe(
      "invalid",
    );
    expect(await validateSignupVerification(emailMissing, "missing")).toBe(
      "invalid",
    );
    const completeExpired = await completeSignupWithPassword({
      email: emailExpired,
      token: sent.token,
      password: "Password1!",
      confirmPassword: "Password1!",
    });
    const completeMissing = await completeSignupWithPassword({
      email: emailMissing,
      token: "missing",
      password: "Password1!",
      confirmPassword: "Password1!",
    });
    expect(completeExpired).toEqual(completeMissing);
    expect(completeExpired).toMatchObject({
      status: "error",
      code: "invalid",
      message:
        "This verification link is invalid or has expired. Request a new one.",
    });

    const oauthUser = await createOAuthUser(uniqueEmail("parity-profile"), [
      "google",
    ]);
    expect(await requestProfileSetPassword(oauthUser.id)).toEqual({
      status: "sent",
    });
    const profileMail = latestEmail("profile");
    await db
      .update(verification)
      .set({ expiresAt: new Date(Date.now() - 1_000) })
      .where(eq(verification.identifier, `set-password:${oauthUser.id}`));
    expect(
      await validateProfileSetPasswordToken(oauthUser.id, profileMail.token),
    ).toBe("invalid");
    expect(await validateProfileSetPasswordToken(oauthUser.id, "missing")).toBe(
      "invalid",
    );
    const profileExpired = await completeProfileSetPassword({
      userId: oauthUser.id,
      token: profileMail.token,
      password: "Password1!",
      confirmPassword: "Password1!",
    });
    const profileMissing = await completeProfileSetPassword({
      userId: oauthUser.id,
      token: "missing",
      password: "Password1!",
      confirmPassword: "Password1!",
    });
    expect(profileExpired).toEqual(profileMissing);
    expect(profileExpired).toMatchObject({
      status: "error",
      code: "invalid",
      message:
        "This confirmation link is invalid or has expired. Request a new one from your profile.",
    });

    await db.insert(verification).values({
      id: crypto.randomUUID(),
      identifier: "reset-password:expired-reset-token",
      value: "some-user",
      expiresAt: new Date(Date.now() - 1_000),
      createdAt: new Date(Date.now() - 2_000),
      updatedAt: new Date(Date.now() - 2_000),
    });
    expect(await validatePasswordResetToken("expired-reset-token")).toBe(
      "invalid",
    );
    expect(await validatePasswordResetToken("missing-reset-token")).toBe(
      "invalid",
    );
  });

  it("rolls back the pending token when sending the sign-up email fails", async () => {
    const email = uniqueEmail("smtp-fail");
    emailProvider.failNext(new Error("smtp down"));

    expect(await requestSignupVerification(email)).toEqual({
      status: "send_failed",
    });
    expect(await validateSignupVerification(email, "anything")).toBe("invalid");

    expect(await requestSignupVerification(email)).toEqual({ status: "sent" });
  });

  it("invalidates a pending sign-up when OAuth claims the email", async () => {
    const email = uniqueEmail("oauth-claim");
    await requestSignupVerification(email);
    const sent = latestEmail("signup");

    await createOAuthUser(email, ["google"]);

    expect(await validateSignupVerification(email, sent.token)).toBe(
      "already_registered",
    );
    expect(await validateSignupVerification(email, sent.token)).toBe(
      "already_registered",
    );

    const secondEmail = uniqueEmail("oauth-delete");
    await requestSignupVerification(secondEmail);
    const second = latestEmail("signup");
    await deletePendingSignupForEmail(secondEmail);
    expect(await validateSignupVerification(secondEmail, second.token)).toBe(
      "invalid",
    );
  });

  it("sets a password from an OAuth-only account after email confirmation", async () => {
    const email = uniqueEmail("profile");
    const oauthUser = await createOAuthUser(email, ["google"]);

    expect(await userHasPassword(oauthUser.id)).toBe(false);
    expect(await getUserAuthMethods(oauthUser.id)).toEqual({
      hasPassword: false,
      providers: ["google"],
    });

    expect(await requestProfileSetPassword(oauthUser.id)).toEqual({
      status: "sent",
    });
    const sent = latestEmail("profile");
    expect(sent.to).toBe(email);

    expect(await validateProfileSetPasswordToken(oauthUser.id, "wrong")).toBe(
      "invalid",
    );
    expect(
      await validateProfileSetPasswordToken(oauthUser.id, sent.token),
    ).toBe("valid");

    const mismatch = await completeProfileSetPassword({
      userId: oauthUser.id,
      token: sent.token,
      password: "Password1!",
      confirmPassword: "Different1!",
    });
    expect(mismatch).toMatchObject({ status: "error", code: "validation" });
    expect(
      await validateProfileSetPasswordToken(oauthUser.id, sent.token),
    ).toBe("valid");

    expect(
      await completeProfileSetPassword({
        userId: oauthUser.id,
        token: sent.token,
        password: "Password1!",
        confirmPassword: "Password1!",
      }),
    ).toEqual({ status: "success" });

    expect(await userHasPassword(oauthUser.id)).toBe(true);
    expect(await getUserAuthMethods(oauthUser.id)).toEqual({
      hasPassword: true,
      providers: ["google"],
    });

    const [credential] = await getDb()
      .select()
      .from(account)
      .where(
        and(
          eq(account.userId, oauthUser.id),
          eq(account.providerId, "credential"),
        ),
      );
    expect(
      await verifyPassword({
        hash: credential.password ?? "",
        password: "Password1!",
      }),
    ).toBe(true);

    expect(
      await validateProfileSetPasswordToken(oauthUser.id, sent.token),
    ).toBe("invalid");
    expect(await requestProfileSetPassword(oauthUser.id)).toEqual({
      status: "already_set",
    });

    const reuse = await completeProfileSetPassword({
      userId: oauthUser.id,
      token: sent.token,
      password: "AnotherPass1!",
      confirmPassword: "AnotherPass1!",
    });
    expect(reuse).toMatchObject({ status: "error", code: "invalid" });
  });

  it("enforces profile set-password cooldown, expiry, and send failure rollback", async () => {
    const email = uniqueEmail("profile-limits");
    const oauthUser = await createOAuthUser(email, ["github"]);

    expect(await requestProfileSetPassword(oauthUser.id)).toEqual({
      status: "sent",
    });
    const first = latestEmail("profile");
    const immediate = await requestProfileSetPassword(oauthUser.id);
    expect(immediate.status).toBe("rate_limited");
    if (immediate.status === "rate_limited") {
      expect(immediate.retryAfterSeconds).toBeGreaterThan(0);
    }
    expect(emailCount("profile")).toBe(1);

    await getDb()
      .update(verification)
      .set({ createdAt: new Date(Date.now() - 61_000) })
      .where(eq(verification.identifier, `set-password:${oauthUser.id}`));

    expect(await requestProfileSetPassword(oauthUser.id)).toEqual({
      status: "sent",
    });
    expect(emailCount("profile")).toBe(2);
    const second = latestEmail("profile");
    expect(second.token).not.toBe(first.token);
    expect(
      await validateProfileSetPasswordToken(oauthUser.id, first.token),
    ).toBe("invalid");

    await getDb()
      .update(verification)
      .set({ expiresAt: new Date(Date.now() - 1_000) })
      .where(eq(verification.identifier, `set-password:${oauthUser.id}`));

    expect(
      await validateProfileSetPasswordToken(oauthUser.id, second.token),
    ).toBe("invalid");
    expect(
      await completeProfileSetPassword({
        userId: oauthUser.id,
        token: second.token,
        password: "Password1!",
        confirmPassword: "Password1!",
      }),
    ).toMatchObject({
      status: "error",
      code: "invalid",
      message:
        "This confirmation link is invalid or has expired. Request a new one from your profile.",
    });

    emailProvider.failNext(new Error("smtp down"));
    expect(await requestProfileSetPassword(oauthUser.id)).toEqual({
      status: "send_failed",
    });

    expect(await requestProfileSetPassword(oauthUser.id)).toEqual({
      status: "sent",
    });
  });

  it("shares the client cooldown with authenticated profile link actions", async () => {
    const email = uniqueEmail("profile-shared-cooldown");
    const oauthUser = await createOAuthUser(email, ["google"]);
    const clientKey = `profile-client-${crypto.randomUUID()}`;

    expect(
      await requestProfileSetPassword(oauthUser.id, { clientKey }),
    ).toEqual({ status: "sent" });
    expect(emailCount("profile")).toBe(1);

    expect(
      await requestProfileSetPassword(oauthUser.id, { clientKey }),
    ).toMatchObject({ status: "rate_limited" });
    expect(
      await requestPasswordResetForEmail(email, { clientKey }),
    ).toMatchObject({ status: "rate_limited" });
    expect(emailCount("profile")).toBe(1);
  });

  it("updates and reads profile names with validation", async () => {
    const email = uniqueEmail("profile-name");
    const oauthUser = await createOAuthUser(email, ["google"]);

    const initial = await getUserProfile(oauthUser.id);
    expect(initial).toMatchObject({
      email,
      name: "OAuth User",
      emailVerified: true,
      hasPassword: false,
      providers: ["google"],
    });

    expect(await updateProfileName(oauthUser.id, "  Ada   Lovelace ")).toBe(
      "Ada Lovelace",
    );
    expect((await getUserProfile(oauthUser.id))?.name).toBe("Ada Lovelace");
    await expect(updateProfileName(oauthUser.id, "   ")).rejects.toBeInstanceOf(
      AuthValidationError,
    );
    expect(await getUserProfile("missing-user-id")).toBeNull();
  });

  it("updates the profile name without creating an organization", async () => {
    const email = uniqueEmail("profile-org-free");
    const oauthUser = await createOAuthUser(email, ["google"]);

    expect(await updateProfileName(oauthUser.id, "Grace Hopper")).toBe(
      "Grace Hopper",
    );
    const memberships = await getDb()
      .select()
      .from(member)
      .where(eq(member.userId, oauthUser.id));
    expect(memberships).toEqual([]);
  });

  it("sends password reset only for accounts with an active password", async () => {
    const oauthEmail = uniqueEmail("reset-oauth");
    await createOAuthUser(oauthEmail, ["google"]);
    const auth = getAuth();

    await auth.api.requestPasswordReset({
      body: { email: oauthEmail },
    });
    expect(emailCount("reset")).toBe(0);

    const passwordEmail = uniqueEmail("reset-password");
    await requestSignupVerification(passwordEmail);
    const verificationEmail = latestEmail("signup");
    const completed = await completeSignupWithPassword({
      email: passwordEmail,
      token: verificationEmail.token,
      password: "Password1!",
      confirmPassword: "Password1!",
    });
    expect(completed.status).toBe("success");

    await auth.api.requestPasswordReset({
      body: { email: passwordEmail },
    });
    expect(emailCount("reset")).toBe(1);
    const resetEmail = latestEmail("reset");
    expect(resetEmail.to).toBe(passwordEmail);

    const [resetUser] = await getDb()
      .select()
      .from(user)
      .where(eq(user.email, passwordEmail));
    const initialCooldown = await getPasswordResetCooldown(resetUser.id);
    expect(initialCooldown).toBeGreaterThan(0);
    expect(initialCooldown).toBeLessThanOrEqual(15);

    await getDb()
      .update(verification)
      .set({ createdAt: new Date(Date.now() - 16_000) })
      .where(
        and(
          like(verification.identifier, "reset-password:%"),
          eq(verification.value, resetUser.id),
        ),
      );
    expect(await getPasswordResetCooldown(resetUser.id)).toBe(0);

    await auth.api.resetPassword({
      body: { token: resetEmail.token, newPassword: "NewPassword1!" },
    });

    const [credential] = await getDb()
      .select()
      .from(account)
      .where(eq(account.userId, resetUser.id));
    expect(
      await verifyPassword({
        hash: credential.password ?? "",
        password: "NewPassword1!",
      }),
    ).toBe(true);
    expect(
      await verifyPassword({
        hash: credential.password ?? "",
        password: "Password1!",
      }),
    ).toBe(false);
  });

  it("enforces client cooldown and keeps only the latest reset link valid", async () => {
    const email = uniqueEmail("reset-latest");
    const clientKey = `reset-latest-client-${crypto.randomUUID()}`;
    await requestSignupVerification(email);
    const signupEmail = latestEmail("signup");
    const completed = await completeSignupWithPassword({
      email,
      token: signupEmail.token,
      password: "Password1!",
      confirmPassword: "Password1!",
    });
    expect(completed.status).toBe("success");
    emailProvider.clear();

    const first = await requestPasswordResetForEmail(
      `  ${email.toUpperCase()} `,
      { clientKey },
    );
    expect(first).toEqual({
      status: "accepted",
      retryAfterSeconds: EMAIL_RESEND_COOLDOWN_SECONDS,
    });
    expect(emailCount("reset")).toBe(1);
    const firstReset = latestEmail("reset");
    expect(firstReset.to).toBe(email);

    const blocked = await requestPasswordResetForEmail(email, { clientKey });
    expect(blocked.status).toBe("rate_limited");
    if (blocked.status === "rate_limited") {
      expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
      expect(blocked.retryAfterSeconds).toBeLessThanOrEqual(
        EMAIL_RESEND_COOLDOWN_SECONDS,
      );
    }
    expect(emailCount("reset")).toBe(1);

    await getDb()
      .update(verification)
      .set({ expiresAt: new Date(Date.now() - 1_000) })
      .where(like(verification.identifier, "email-send-client-cooldown:%"));

    const second = await requestPasswordResetForEmail(email, { clientKey });
    expect(second).toEqual({
      status: "accepted",
      retryAfterSeconds: EMAIL_RESEND_COOLDOWN_SECONDS,
    });
    expect(emailCount("reset")).toBe(2);
    const secondReset = latestEmail("reset");
    expect(secondReset.to).toBe(email);
    expect(secondReset.token).not.toBe(firstReset.token);

    expect(await validatePasswordResetToken(firstReset.token)).toBe("invalid");
    expect(await validatePasswordResetToken(secondReset.token)).toBe("valid");

    const [resetUser] = await getDb()
      .select()
      .from(user)
      .where(eq(user.email, email));
    const resetRows = await getDb()
      .select({ identifier: verification.identifier })
      .from(verification)
      .where(
        and(
          eq(verification.value, resetUser.id),
          like(verification.identifier, "reset-password:%"),
        ),
      );
    expect(resetRows).toEqual([
      { identifier: `reset-password:${secondReset.token}` },
    ]);

    await expect(
      getAuth().api.resetPassword({
        body: { token: secondReset.token, newPassword: "weakpassword1" },
      }),
    ).rejects.toThrow("Password must include an uppercase letter.");
    expect(await validatePasswordResetToken(secondReset.token)).toBe("valid");

    await expect(
      getAuth().api.resetPassword({
        body: { token: firstReset.token, newPassword: "NewPassword1!" },
      }),
    ).rejects.toThrow();
    await expect(
      getAuth().api.resetPassword({
        body: { token: secondReset.token, newPassword: "NewPassword1!" },
      }),
    ).resolves.toMatchObject({ status: true });
    expect(await validatePasswordResetToken(secondReset.token)).toBe("invalid");
  });

  it("enforces a 60-second client cooldown for email sends", async () => {
    const clientKey = `client-${crypto.randomUUID()}`;
    const now = new Date();

    const first = await reserveEmailSendClientCooldown(clientKey, now);
    expect(first.status).toBe("reserved");

    const blocked = await reserveEmailSendClientCooldown(clientKey, now);
    expect(blocked.status).toBe("rate_limited");
    if (blocked.status === "rate_limited") {
      expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
      expect(blocked.retryAfterSeconds).toBeLessThanOrEqual(
        EMAIL_RESEND_COOLDOWN_SECONDS,
      );
    }

    const afterWindow = await reserveEmailSendClientCooldown(
      clientKey,
      new Date(now.getTime() + (EMAIL_RESEND_COOLDOWN_SECONDS + 1) * 1000),
    );
    expect(afterWindow.status).toBe("reserved");
  });

  it("shares the per-client cooldown across different emails and both public flows", async () => {
    const resetClientKey = `reset-client-${crypto.randomUUID()}`;
    expect(
      await requestPasswordResetForEmail(uniqueEmail("client-reset"), {
        clientKey: resetClientKey,
      }),
    ).toEqual({
      status: "accepted",
      retryAfterSeconds: EMAIL_RESEND_COOLDOWN_SECONDS,
    });
    expect(
      await requestPasswordResetForEmail(uniqueEmail("client-reset"), {
        clientKey: resetClientKey,
      }),
    ).toMatchObject({ status: "rate_limited" });
    expect(
      await requestSignupVerification(uniqueEmail("client-signup"), {
        clientKey: resetClientKey,
      }),
    ).toMatchObject({ status: "rate_limited" });
    expect(emailCount("reset")).toBe(0);
    expect(emailCount("signup")).toBe(0);

    const signupClientKey = `signup-client-${crypto.randomUUID()}`;
    expect(
      await requestSignupVerification(uniqueEmail("client-signup"), {
        clientKey: signupClientKey,
      }),
    ).toEqual({ status: "sent" });
    expect(
      await requestSignupVerification(uniqueEmail("client-signup"), {
        clientKey: signupClientKey,
      }),
    ).toMatchObject({ status: "rate_limited" });
    expect(emailCount("signup")).toBe(1);
  });

  it("asks configured social providers for their sign-in prompts", async () => {
    const origin = process.env.BETTER_AUTH_URL ?? "http://localhost:3100";
    const providers = [
      {
        provider: "google",
        configured: Boolean(
          process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
        ),
        hostname: "accounts.google.com",
        expectedPrompt: "select_account",
      },
      {
        provider: "github",
        configured: Boolean(
          process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET,
        ),
        hostname: "github.com",
        expectedPrompt: "select_account",
      },
      {
        provider: "discord",
        configured: Boolean(
          process.env.DISCORD_CLIENT_ID && process.env.DISCORD_CLIENT_SECRET,
        ),
        hostname: "discord.com",
        expectedPrompt: "consent",
      },
    ];

    for (const item of providers) {
      if (!item.configured) continue;

      const response = await getAuth().handler(
        new Request(`${origin}/api/auth/sign-in/social`, {
          method: "POST",
          headers: { "content-type": "application/json", origin },
          body: JSON.stringify({
            provider: item.provider,
            callbackURL: "/dashboard",
          }),
        }),
      );
      expect(response.status).toBe(200);
      const body = (await response.json()) as { url?: string };
      expect(body.url).toBeTruthy();
      const authorizationUrl = new URL(body.url ?? "");
      expect(authorizationUrl.hostname).toBe(item.hostname);
      expect(authorizationUrl.searchParams.get("prompt")).toBe(
        item.expectedPrompt,
      );
      expect(authorizationUrl.searchParams.get("redirect_uri")).toBe(
        `${origin}/api/auth/callback/${item.provider}`,
      );
      const state = authorizationUrl.searchParams.get("state");
      expect(state).toBeTruthy();
      if (state) {
        await getDb()
          .delete(verification)
          .where(eq(verification.identifier, `auth-state:${state}`));
      }
    }
  });

  it("changes the password only with the current password and revokes other sessions", async () => {
    const email = uniqueEmail("change-password");
    await requestSignupVerification(email);
    const verificationEmail = latestEmail("signup");
    const completed = await completeSignupWithPassword({
      email,
      token: verificationEmail.token,
      password: "Password1!",
      confirmPassword: "Password1!",
    });
    expect(completed.status).toBe("success");

    const auth = getAuth();
    const origin = process.env.BETTER_AUTH_URL ?? "http://localhost:3100";

    function responseCookieHeader(response: Response): string {
      const headers = response.headers as Headers & {
        getSetCookie?: () => string[];
      };
      const cookies =
        typeof headers.getSetCookie === "function"
          ? headers.getSetCookie()
          : [headers.get("set-cookie") ?? ""];
      return cookies
        .filter(Boolean)
        .map((cookie) => cookie.split(";")[0])
        .join("; ");
    }

    async function signIn(password: string) {
      const response = await auth.handler(
        new Request(`${origin}/api/auth/sign-in/email`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin,
          },
          body: JSON.stringify({ email, password }),
        }),
      );
      return { response, cookie: responseCookieHeader(response) };
    }

    async function sessionFor(cookie: string) {
      const response = await auth.handler(
        new Request(`${origin}/api/auth/get-session`, {
          headers: { cookie },
        }),
      );
      return response.json() as Promise<unknown>;
    }

    async function changePassword(
      cookie: string,
      body: { currentPassword: string; newPassword: string },
    ) {
      return auth.handler(
        new Request(`${origin}/api/auth/change-password`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin,
            cookie,
          },
          body: JSON.stringify({ ...body, revokeOtherSessions: true }),
        }),
      );
    }

    const sessionA = await signIn("Password1!");
    const sessionB = await signIn("Password1!");
    expect(sessionA.response.status).toBe(200);
    expect(sessionB.response.status).toBe(200);
    expect(sessionA.cookie).not.toBe("");
    expect(sessionB.cookie).not.toBe("");
    expect(await sessionFor(sessionA.cookie)).toBeTruthy();
    expect(await sessionFor(sessionB.cookie)).toBeTruthy();

    const weakNewPassword = await changePassword(sessionA.cookie, {
      currentPassword: "Password1!",
      newPassword: "weakpassword1",
    });
    expect(weakNewPassword.status).toBe(400);
    expect(await weakNewPassword.json()).toMatchObject({
      message: "Password must include an uppercase letter.",
    });
    expect(await sessionFor(sessionA.cookie)).toBeTruthy();

    const wrongCurrent = await changePassword(sessionA.cookie, {
      currentPassword: "wrongpassword",
      newPassword: "NewPassword1!",
    });
    expect(wrongCurrent.status).toBe(400);
    expect(await wrongCurrent.json()).toMatchObject({
      code: "INVALID_PASSWORD",
    });

    const changed = await changePassword(sessionA.cookie, {
      currentPassword: "Password1!",
      newPassword: "NewPassword1!",
    });
    expect(changed.status).toBe(200);
    const replacementCookie = responseCookieHeader(changed);
    expect(replacementCookie).not.toBe("");

    expect(await sessionFor(replacementCookie)).toBeTruthy();
    expect(await sessionFor(sessionA.cookie)).toBeNull();
    expect(await sessionFor(sessionB.cookie)).toBeNull();

    expect((await signIn("Password1!")).response.status).toBe(401);
    expect((await signIn("NewPassword1!")).response.status).toBe(200);

    const [changedUser] = await getDb()
      .select()
      .from(user)
      .where(eq(user.email, email));
    const [credential] = await getDb()
      .select()
      .from(account)
      .where(
        and(
          eq(account.userId, changedUser.id),
          eq(account.providerId, "credential"),
        ),
      );
    expect(
      await verifyPassword({
        hash: credential.password ?? "",
        password: "NewPassword1!",
      }),
    ).toBe(true);
    expect(
      await verifyPassword({
        hash: credential.password ?? "",
        password: "Password1!",
      }),
    ).toBe(false);
  });
});
