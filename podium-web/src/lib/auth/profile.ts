import { hashPassword } from "better-auth/crypto";
import { and, desc, eq, sql } from "drizzle-orm";

import {
  EMAIL_RESEND_COOLDOWN_SECONDS,
  SET_PASSWORD_TTL_SECONDS,
  AuthValidationError,
  validatePassword,
  validateProfileName,
} from "@/lib/auth/credentials";
import {
  releaseEmailSendClientCooldown,
  reserveEmailSendClientCooldown,
} from "@/lib/auth/email-cooldown";
import { getOAuthProviderIds } from "@/lib/auth/oauth-accounts";
import {
  buildPersonalOrganizationName,
  isPersonalOrganizationMetadata,
} from "@/lib/auth/organization-naming";
import {
  generateToken,
  hashToken,
  tokenMatches,
  type TokenValidationStatus,
} from "@/lib/auth/tokens";
import { getDb } from "@/lib/db";
import {
  account,
  member,
  organization,
  user,
  verification,
} from "@/lib/db/schema";
import { sendProfileSetPasswordEmail } from "@/lib/email/service";

const SET_PASSWORD_IDENTIFIER_PREFIX = "set-password:";

function setPasswordIdentifier(userId: string): string {
  return `${SET_PASSWORD_IDENTIFIER_PREFIX}${userId}`;
}

function secondsUntilRetry(createdAt: Date, now: Date): number | null {
  const remainingMs =
    createdAt.getTime() + EMAIL_RESEND_COOLDOWN_SECONDS * 1000 - now.getTime();
  return remainingMs > 0 ? Math.ceil(remainingMs / 1000) : null;
}

export async function userHasPassword(userId: string): Promise<boolean> {
  const db = getDb();
  const [row] = await db
    .select({ password: account.password })
    .from(account)
    .where(
      and(eq(account.userId, userId), eq(account.providerId, "credential")),
    )
    .limit(1);
  return Boolean(row?.password);
}

export type UserAuthMethods = {
  hasPassword: boolean;
  providers: string[];
};

export async function getUserAuthMethods(
  userId: string,
): Promise<UserAuthMethods> {
  const db = getDb();
  const rows = await db
    .select({
      providerId: account.providerId,
      password: account.password,
    })
    .from(account)
    .where(eq(account.userId, userId));

  const credential = rows.find((row) => row.providerId === "credential");
  return {
    hasPassword: Boolean(credential?.password),
    providers: getOAuthProviderIds(rows),
  };
}

export async function updateProfileName(
  userId: string,
  rawName: unknown,
): Promise<string> {
  const name = validateProfileName(rawName);
  const db = getDb();
  await db.transaction(async (tx) => {
    const [updatedUser] = await tx
      .update(user)
      .set({ name, updatedAt: new Date() })
      .where(eq(user.id, userId))
      .returning({ id: user.id, name: user.name, email: user.email });

    if (!updatedUser) return;

    const memberships = await tx
      .select({ organization })
      .from(member)
      .innerJoin(organization, eq(member.organizationId, organization.id))
      .where(eq(member.userId, userId));

    const personalName = buildPersonalOrganizationName(updatedUser);
    for (const row of memberships) {
      if (
        isPersonalOrganizationMetadata(row.organization.metadata) &&
        row.organization.name !== personalName
      ) {
        await tx
          .update(organization)
          .set({ name: personalName })
          .where(eq(organization.id, row.organization.id));
      }
    }
  });
  return name;
}

export async function getUserProfile(userId: string): Promise<{
  name: string;
  email: string;
  emailVerified: boolean;
  hasPassword: boolean;
  providers: string[];
} | null> {
  const db = getDb();
  const [userRecord] = await db
    .select({
      name: user.name,
      email: user.email,
      emailVerified: user.emailVerified,
    })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  if (!userRecord) return null;
  const methods = await getUserAuthMethods(userId);
  return { ...userRecord, ...methods };
}

export type SetPasswordRequestResult =
  | { status: "sent" }
  | { status: "already_set" }
  | { status: "not_found" }
  | { status: "rate_limited"; retryAfterSeconds: number }
  | { status: "send_failed" };

export async function requestProfileSetPassword(
  userId: string,
  options: { clientKey?: string } = {},
): Promise<SetPasswordRequestResult> {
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
  const identifier = setPasswordIdentifier(userId);

  type PendingOutcome =
    | { status: "pending_created"; token: string; email: string }
    | Exclude<SetPasswordRequestResult, { status: "sent" | "send_failed" }>;

  const outcome = await db.transaction(async (tx): Promise<PendingOutcome> => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${identifier}))`,
    );

    const [userRecord] = await tx
      .select({ email: user.email })
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);
    if (!userRecord) return { status: "not_found" };

    const [credential] = await tx
      .select({ password: account.password })
      .from(account)
      .where(
        and(eq(account.userId, userId), eq(account.providerId, "credential")),
      )
      .limit(1);
    if (credential?.password) return { status: "already_set" };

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
      expiresAt: new Date(now.getTime() + SET_PASSWORD_TTL_SECONDS * 1000),
      createdAt: now,
      updatedAt: now,
    });

    return {
      status: "pending_created",
      token,
      email: userRecord.email,
    };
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
    await sendProfileSetPasswordEmail({
      to: outcome.email,
      token: outcome.token,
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

export async function validateProfileSetPasswordToken(
  userId: string,
  rawToken: unknown,
): Promise<TokenValidationStatus> {
  const token = typeof rawToken === "string" ? rawToken.trim() : "";
  if (!token) return "invalid";
  const db = getDb();
  const identifier = setPasswordIdentifier(userId);
  const [pending] = await db
    .select({
      value: verification.value,
      expiresAt: verification.expiresAt,
    })
    .from(verification)
    .where(eq(verification.identifier, identifier))
    .orderBy(desc(verification.createdAt))
    .limit(1);
  if (!pending) return "invalid";
  if (pending.expiresAt.getTime() <= Date.now()) return "expired";
  if (!tokenMatches(pending.value, token)) return "invalid";
  return "valid";
}

export type CompleteSetPasswordResult =
  | { status: "success" }
  | {
      status: "error";
      code: "validation" | "invalid" | "expired" | "already_set";
      message: string;
    };

export async function completeProfileSetPassword(input: {
  userId: string;
  token: unknown;
  password: unknown;
  confirmPassword: unknown;
}): Promise<CompleteSetPasswordResult> {
  let password: string;
  try {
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
      message: "This confirmation link is invalid.",
    };
  }

  const passwordHash = await hashPassword(password);
  const db = getDb();
  const now = new Date();
  const identifier = setPasswordIdentifier(input.userId);

  return db.transaction(async (tx): Promise<CompleteSetPasswordResult> => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${identifier}))`,
    );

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
        message: "This confirmation link is invalid.",
      };
    }
    if (pending.expiresAt.getTime() <= now.getTime()) {
      await tx
        .delete(verification)
        .where(eq(verification.identifier, identifier));
      return {
        status: "error",
        code: "expired",
        message:
          "This confirmation link has expired. Request a new one from your profile.",
      };
    }
    if (!tokenMatches(pending.value, token)) {
      return {
        status: "error",
        code: "invalid",
        message: "This confirmation link is invalid.",
      };
    }

    const [credential] = await tx
      .select({
        id: account.id,
        password: account.password,
      })
      .from(account)
      .where(
        and(
          eq(account.userId, input.userId),
          eq(account.providerId, "credential"),
        ),
      )
      .limit(1);

    if (credential?.password) {
      await tx
        .delete(verification)
        .where(eq(verification.identifier, identifier));
      return {
        status: "error",
        code: "already_set",
        message: "A password is already set for this account.",
      };
    }

    if (credential) {
      await tx
        .update(account)
        .set({ password: passwordHash, updatedAt: now })
        .where(eq(account.id, credential.id));
    } else {
      await tx.insert(account).values({
        id: crypto.randomUUID(),
        accountId: input.userId,
        providerId: "credential",
        userId: input.userId,
        password: passwordHash,
        createdAt: now,
        updatedAt: now,
      });
    }

    await tx
      .delete(verification)
      .where(eq(verification.identifier, identifier));

    return { status: "success" };
  });
}
