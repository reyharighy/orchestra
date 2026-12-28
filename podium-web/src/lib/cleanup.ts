import { and, eq, lte } from "drizzle-orm";

import { getDb } from "@/lib/db";
import { invitation, verification } from "@/lib/db/schema";

export type ExpiredCleanupResult = {
  deletedVerifications: number;
  deletedInvitations: number;
};

export async function runExpiredCleanup(
  now: Date = new Date(),
): Promise<ExpiredCleanupResult> {
  const db = getDb();

  const deletedVerifications = await db
    .delete(verification)
    .where(lte(verification.expiresAt, now))
    .returning({ id: verification.id });

  const deletedInvitations = await db
    .delete(invitation)
    .where(
      and(eq(invitation.status, "pending"), lte(invitation.expiresAt, now)),
    )
    .returning({ id: invitation.id });

  return {
    deletedVerifications: deletedVerifications.length,
    deletedInvitations: deletedInvitations.length,
  };
}
