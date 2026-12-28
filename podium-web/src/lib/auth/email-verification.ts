import { hashPassword } from "better-auth/crypto";
import { and, desc, eq, sql } from "drizzle-orm";

import {
  EMAIL_RESEND_COOLDOWN_SECONDS,
  EMAIL_VERIFICATION_TTL_SECONDS,
  AuthValidationError,
  derivePlaceholderName,
  normalizeEmail,
  validateEmail,
  validatePassword,
} from "@/lib/auth/credentials";
import {
  releaseEmailSendClientCooldown,
  reserveEmailSendClientCooldown,
} from "@/lib/auth/email-cooldown";
import { getOAuthProviderIds } from "@/lib/auth/oauth-accounts";
import {
  generateToken,
  hashToken,
  tokenMatches,
  type TokenValidationStatus,
} from "@/lib/auth/tokens";
import { getDb } from "@/lib/db";
import { isUniqueViolation } from "@/lib/db/errors";
import { account, user, verification } from "@/lib/db/schema";
import { getSafeReturnPath } from "@/lib/safe-redirect";
import { sendSignupVerificationEmail } from "@/lib/email/service";

const SIGNUP_IDENTIFIER_PREFIX = "email-signup:";

function signupIdentifier(email: string): string {
  return `${SIGNUP_IDENTIFIER_PREFIX}${email}`;
}

function secondsUntilRetry(createdAt: Date, now: Date): number | null {
  const remainingMs =
    createdAt.getTime() + EMAIL_RESEND_COOLDOWN_SECONDS * 1000 - now.getTime();
  return remainingMs > 0 ? Math.ceil(remainingMs / 1000) : null;
}

export type SignupRequestResult =
  | { status: "sent" }
  | { status: "existing_oauth"; providers: string[] }
  | { status: "existing_password" }
  | { status: "rate_limited"; retryAfterSeconds: number }
  | { status: "send_failed" };

export async function requestSignupVerification(
  rawEmail: unknown,
  options: { clientKey?: string; next?: string } = {},
): Promise<SignupRequestResult> {
  const email = validateEmail(rawEmail);
  const nextPath = getSafeReturnPath(options.next) ?? undefined;
  const now = new Date();
  let cooldownReservation: { markerId: string } | null = null;

  if (options.clientKey) {
    const cooldown = await reserveEmailSendClientCooldown(
      options.clientKey,
      now,
    );
    if (cooldown.status === "rate_limited") {
      return {
        status: "rate_limited",
        retryAfterSeconds: cooldown.retryAfterSeconds,
      };
    }
    cooldownReservation = { markerId: cooldown.markerId };
  }

  const db = getDb();
  const identifier = signupIdentifier(email);

  type PendingOutcome =
    | { status: "pending_created"; token: string }
    | Exclude<SignupRequestResult, { status: "sent" | "send_failed" }>;

  const outcome = await db.transaction(async (tx): Promise<PendingOutcome> => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${identifier}))`,
    );

    const [existingUser] = await tx
      .select({ id: user.id })
      .from(user)
      .where(eq(user.email, email))
      .limit(1);

    if (existingUser) {
      const accounts = await tx
        .select({ providerId: account.providerId })
        .from(account)
        .where(eq(account.userId, existingUser.id));
      await tx
        .delete(verification)
        .where(eq(verification.identifier, identifier));
      const providers = getOAuthProviderIds(accounts);
      if (providers.length > 0) {
        return { status: "existing_oauth", providers };
      }
      return { status: "existing_password" };
    }

    const [pending] = await tx
      .select({ createdAt: verification.createdAt })
      .from(verification)
      .where(eq(verification.identifier, identifier))
      .orderBy(desc(verification.createdAt))
      .limit(1);

    if (pending) {
      const retryAfterSeconds = secondsUntilRetry(pending.createdAt, now);
      if (retryAfterSeconds !== null) {
        return { status: "rate_limited", retryAfterSeconds };
      }
    }

    await tx
      .delete(verification)
      .where(eq(verification.identifier, identifier));

    const token = generateToken();
    await tx.insert(verification).values({
      id: crypto.randomUUID(),
      identifier,
      value: hashToken(token),
      expiresAt: new Date(
        now.getTime() + EMAIL_VERIFICATION_TTL_SECONDS * 1000,
      ),
      createdAt: now,
      updatedAt: now,
    });

    return { status: "pending_created", token };
  });

  if (outcome.status !== "pending_created") {
    if (options.clientKey && cooldownReservation) {
      await releaseEmailSendClientCooldown(
        options.clientKey,
        cooldownReservation.markerId,
      );
    }
    return outcome;
  }

  try {
    await sendSignupVerificationEmail({
      to: email,
      token: outcome.token,
      next: nextPath,
    });
  } catch {
    await db
      .delete(verification)
      .where(
        and(
          eq(verification.identifier, identifier),
          eq(verification.value, hashToken(outcome.token)),
        ),
      );
    if (options.clientKey && cooldownReservation) {
      await releaseEmailSendClientCooldown(
        options.clientKey,
        cooldownReservation.markerId,
      );
    }
    return { status: "send_failed" };
  }

  return { status: "sent" };
}

export async function validateSignupVerification(
  rawEmail: unknown,
  rawToken: unknown,
): Promise<TokenValidationStatus> {
  const email = normalizeEmail(rawEmail);
  const token = typeof rawToken === "string" ? rawToken.trim() : "";
  if (!email || !token) return "invalid";

  const db = getDb();
  const [existingUser] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, email))
    .limit(1);

  if (existingUser) {
    await db
      .delete(verification)
      .where(eq(verification.identifier, signupIdentifier(email)));
    return "already_registered";
  }

  const [pending] = await db
    .select({
      value: verification.value,
      expiresAt: verification.expiresAt,
    })
    .from(verification)
    .where(eq(verification.identifier, signupIdentifier(email)))
    .orderBy(desc(verification.createdAt))
    .limit(1);

  if (!pending) return "invalid";
  if (pending.expiresAt.getTime() <= Date.now()) return "invalid";
  if (!tokenMatches(pending.value, token)) return "invalid";
  return "valid";
}

const INVALID_OR_EXPIRED_VERIFICATION_MESSAGE =
  "This verification link is invalid or has expired. Request a new one.";

export type CompleteSignupResult =
  | { status: "success"; email: string }
  | {
      status: "error";
      code: "validation" | "invalid" | "already_registered";
      message: string;
    };

export async function completeSignupWithPassword(input: {
  email: unknown;
  token: unknown;
  password: unknown;
  confirmPassword: unknown;
}): Promise<CompleteSignupResult> {
  let email: string;
  let password: string;

  try {
    email = validateEmail(input.email);
    password = validatePassword(input.password, input.confirmPassword);
  } catch (error) {
    if (error instanceof AuthValidationError) {
      return { status: "error", code: "validation", message: error.message };
    }
    throw error;
  }

  const token = typeof input.token === "string" ? input.token.trim() : "";
  if (!token) {
    return {
      status: "error",
      code: "invalid",
      message: INVALID_OR_EXPIRED_VERIFICATION_MESSAGE,
    };
  }

  const name = derivePlaceholderName(email);
  const passwordHash = await hashPassword(password);
  const db = getDb();
  const now = new Date();
  const identifier = signupIdentifier(email);

  try {
    return await db.transaction(async (tx): Promise<CompleteSignupResult> => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${identifier}))`,
      );

      const [existingUser] = await tx
        .select({ id: user.id })
        .from(user)
        .where(eq(user.email, email))
        .limit(1);

      if (existingUser) {
        await tx
          .delete(verification)
          .where(eq(verification.identifier, identifier));
        return {
          status: "error",
          code: "already_registered",
          message: "This email is already registered. Sign in instead.",
        };
      }

      const [pending] = await tx
        .select({
          value: verification.value,
          expiresAt: verification.expiresAt,
        })
        .from(verification)
        .where(eq(verification.identifier, identifier))
        .orderBy(desc(verification.createdAt))
        .limit(1);

      if (!pending) {
        return {
          status: "error",
          code: "invalid",
          message: INVALID_OR_EXPIRED_VERIFICATION_MESSAGE,
        };
      }

      if (pending.expiresAt.getTime() <= now.getTime()) {
        await tx
          .delete(verification)
          .where(eq(verification.identifier, identifier));
        return {
          status: "error",
          code: "invalid",
          message: INVALID_OR_EXPIRED_VERIFICATION_MESSAGE,
        };
      }

      if (!tokenMatches(pending.value, token)) {
        return {
          status: "error",
          code: "invalid",
          message: INVALID_OR_EXPIRED_VERIFICATION_MESSAGE,
        };
      }

      const userId = crypto.randomUUID();
      await tx.insert(user).values({
        id: userId,
        name,
        email,
        emailVerified: true,
        image: null,
        createdAt: now,
        updatedAt: now,
      });
      await tx.insert(account).values({
        id: crypto.randomUUID(),
        accountId: userId,
        providerId: "credential",
        userId,
        password: passwordHash,
        createdAt: now,
        updatedAt: now,
      });
      await tx
        .delete(verification)
        .where(eq(verification.identifier, identifier));

      return { status: "success", email };
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return {
        status: "error",
        code: "already_registered",
        message: "This email is already registered. Sign in instead.",
      };
    }
    throw error;
  }
}

export async function deletePendingSignupForEmail(
  rawEmail: unknown,
): Promise<void> {
  const email = normalizeEmail(rawEmail);
  if (!email) return;
  const db = getDb();
  await db
    .delete(verification)
    .where(eq(verification.identifier, signupIdentifier(email)));
}
