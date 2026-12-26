import { and, desc, eq, like, ne, sql } from "drizzle-orm";

import { PASSWORD_RESET_RESEND_COOLDOWN_SECONDS } from "@/lib/auth/credentials";
import { getDb } from "@/lib/db";
import { verification } from "@/lib/db/schema";

export async function getPasswordResetCooldown(
  userId: string,
  now: Date = new Date(),
): Promise<number> {
  const db = getDb();
  const [row] = await db
    .select({ createdAt: verification.createdAt })
    .from(verification)
    .where(
      and(
        like(verification.identifier, "reset-password:%"),
        eq(verification.value, userId),
      ),
    )
    .orderBy(desc(verification.createdAt))
    .limit(1);

  if (!row) return 0;

  const remainingMs =
    row.createdAt.getTime() +
    PASSWORD_RESET_RESEND_COOLDOWN_SECONDS * 1000 -
    now.getTime();
  return remainingMs > 0 ? Math.ceil(remainingMs / 1000) : 0;
}

export async function enforceLatestPasswordResetToken(
  userId: string,
  currentToken: string,
): Promise<boolean> {
  const db = getDb();
  const currentIdentifier = `reset-password:${currentToken}`;

  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`password-reset-tokens:${userId}`}))`,
    );

    const [latest] = await tx
      .select({ identifier: verification.identifier })
      .from(verification)
      .where(
        and(
          eq(verification.value, userId),
          like(verification.identifier, "reset-password:%"),
        ),
      )
      .orderBy(desc(verification.createdAt), desc(verification.identifier))
      .limit(1);

    if (!latest) return false;

    await tx
      .delete(verification)
      .where(
        and(
          eq(verification.value, userId),
          like(verification.identifier, "reset-password:%"),
          ne(verification.identifier, latest.identifier),
        ),
      );

    return latest.identifier === currentIdentifier;
  });
}

export async function deletePasswordResetTokensForUser(
  userId: string,
): Promise<void> {
  const db = getDb();
  await db
    .delete(verification)
    .where(
      and(
        eq(verification.value, userId),
        like(verification.identifier, "reset-password:%"),
      ),
    );
}

export type PasswordResetTokenValidationStatus =
  "valid" | "invalid" | "expired";

export async function validatePasswordResetToken(
  rawToken: unknown,
): Promise<PasswordResetTokenValidationStatus> {
  const token = typeof rawToken === "string" ? rawToken.trim() : "";
  if (!token) return "invalid";

  const db = getDb();
  const [row] = await db
    .select({ expiresAt: verification.expiresAt })
    .from(verification)
    .where(eq(verification.identifier, `reset-password:${token}`))
    .limit(1);

  if (!row) return "invalid";
  if (row.expiresAt.getTime() <= Date.now()) return "expired";
  return "valid";
}
