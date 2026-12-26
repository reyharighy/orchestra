import { createHash } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";

import { EMAIL_RESEND_COOLDOWN_SECONDS } from "@/lib/auth/credentials";
import { getDb } from "@/lib/db";
import { verification } from "@/lib/db/schema";

const EMAIL_SEND_COOLDOWN_IDENTIFIER_PREFIX = "email-send-client-cooldown:";

export async function reserveEmailSendClientCooldown(
  clientKey: string,
  now: Date = new Date(),
): Promise<
  | { status: "rate_limited"; retryAfterSeconds: number }
  | { status: "reserved"; markerId: string }
> {
  const db = getDb();
  const clientHash = createHash("sha256").update(clientKey).digest("hex");
  const identifier = `${EMAIL_SEND_COOLDOWN_IDENTIFIER_PREFIX}${clientHash}`;
  const markerId = crypto.randomUUID();
  const expiresAt = new Date(
    now.getTime() + EMAIL_RESEND_COOLDOWN_SECONDS * 1000,
  );

  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${identifier}))`,
    );

    const [marker] = await tx
      .select({ expiresAt: verification.expiresAt })
      .from(verification)
      .where(eq(verification.identifier, identifier))
      .orderBy(desc(verification.createdAt))
      .limit(1);

    if (marker) {
      const remainingMs = marker.expiresAt.getTime() - now.getTime();
      if (remainingMs > 0) {
        return {
          status: "rate_limited" as const,
          retryAfterSeconds: Math.ceil(remainingMs / 1000),
        };
      }
    }

    await tx
      .delete(verification)
      .where(eq(verification.identifier, identifier));

    await tx.insert(verification).values({
      id: markerId,
      identifier,
      value: "cooldown",
      expiresAt,
      createdAt: now,
      updatedAt: now,
    });

    return { status: "reserved" as const, markerId };
  });
}

export async function releaseEmailSendClientCooldown(
  clientKey: string,
  markerId: string,
): Promise<void> {
  const db = getDb();
  const clientHash = createHash("sha256").update(clientKey).digest("hex");
  const identifier = `${EMAIL_SEND_COOLDOWN_IDENTIFIER_PREFIX}${clientHash}`;
  await db
    .delete(verification)
    .where(
      and(
        eq(verification.identifier, identifier),
        eq(verification.id, markerId),
      ),
    );
}
