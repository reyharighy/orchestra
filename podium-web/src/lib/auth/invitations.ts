import { and, desc, eq, gt, sql } from "drizzle-orm";

import {
  INVITATION_RESEND_COOLDOWN_SECONDS,
  ORGANIZATION_INVITATION_TTL_SECONDS,
  normalizeEmail,
  validateEmail,
} from "@/lib/auth/credentials";
import { AuthorizationError, DomainRuleError } from "@/lib/auth/errors";
import { getOrgRole } from "@/lib/auth/org-role";
import { canManageOrganizationInvitations } from "@/lib/auth/permissions";
import { generateToken, hashToken } from "@/lib/auth/tokens";
import { getDb } from "@/lib/db";
import { isUniqueViolation } from "@/lib/db/errors";
import {
  invitation,
  member,
  organization,
  session,
  user,
} from "@/lib/db/schema";
import { sendOrganizationInvitationEmail } from "@/lib/email/service";

export {
  INVITATION_RESEND_COOLDOWN_SECONDS,
  ORGANIZATION_INVITATION_TTL_SECONDS,
};
export const INVALID_OR_EXPIRED_INVITATION_MESSAGE =
  "This invitation is invalid or has expired. Ask an organization admin to send a new invitation.";

export type InvitationRecord = typeof invitation.$inferSelect;
export type PublicInvitationRecord = Omit<InvitationRecord, "tokenHash">;

export type PendingInvitationDetail = PublicInvitationRecord & {
  inviterName: string;
  inviterEmail: string;
};

export type InvitationPreview =
  | {
      status: "valid";
      invitation: PublicInvitationRecord;
      organizationName: string;
      inviterName: string;
      inviterEmail: string;
    }
  | {
      status: "accepted";
      invitation: PublicInvitationRecord;
      organizationName: string;
      inviterName: string;
      inviterEmail: string;
    }
  | { status: "invalid_or_expired" };

export type CreateInvitationResult =
  | {
      status: "sent";
      invitation: PublicInvitationRecord;
      token: string;
      organizationName: string;
    }
  | { status: "already_member" }
  | { status: "duplicate_pending" }
  | { status: "send_failed" };

export type ResendInvitationResult =
  | {
      status: "sent";
      invitation: PublicInvitationRecord;
      token: string;
      organizationName: string;
    }
  | { status: "invalid_or_expired" }
  | { status: "rate_limited"; retryAfterSeconds: number }
  | { status: "send_failed" };

export type RevokeInvitationResult =
  { status: "revoked" } | { status: "invalid_or_expired" };

export type AcceptInvitationResult =
  | {
      status: "accepted";
      organizationId: string;
      organizationName: string;
    }
  | { status: "invalid_or_expired" }
  | { status: "email_mismatch"; invitationEmail: string }
  | { status: "unverified" }
  | {
      status: "already_member";
      organizationId: string;
      organizationName: string;
    };

function publicInvitation(record: InvitationRecord): PublicInvitationRecord {
  return {
    id: record.id,
    organizationId: record.organizationId,
    email: record.email,
    role: record.role,
    status: record.status,
    expiresAt: record.expiresAt,
    lastSentAt: record.lastSentAt,
    createdAt: record.createdAt,
    inviterId: record.inviterId,
  };
}

async function requireInvitationManager(
  actorUserId: string,
  organizationId: string,
): Promise<void> {
  const role = await getOrgRole(actorUserId, organizationId);
  if (!role || !canManageOrganizationInvitations(role)) {
    throw new AuthorizationError(
      "Only organization owners and admins can manage organization invitations.",
    );
  }
}

async function getOrganizationWithInviter(
  organizationId: string,
  inviterId: string,
): Promise<{
  organizationName: string;
  inviterName: string;
  inviterEmail: string;
} | null> {
  const db = getDb();
  const [row] = await db
    .select({
      organizationName: organization.name,
      inviterName: user.name,
      inviterEmail: user.email,
    })
    .from(organization)
    .leftJoin(user, eq(user.id, inviterId))
    .where(eq(organization.id, organizationId))
    .limit(1);
  if (!row) return null;

  return {
    organizationName: row.organizationName,
    inviterName: row.inviterName ?? "An organization admin",
    inviterEmail: row.inviterEmail ?? "",
  };
}

export async function createOrganizationInvitation(
  actorUserId: string,
  organizationId: string,
  rawEmail: unknown,
): Promise<CreateInvitationResult> {
  await requireInvitationManager(actorUserId, organizationId);

  const email = validateEmail(rawEmail);
  const db = getDb();

  const [existingMember] = await db
    .select({ id: member.id })
    .from(member)
    .innerJoin(user, eq(member.userId, user.id))
    .where(
      and(
        eq(member.organizationId, organizationId),
        sql`lower(${user.email}) = ${email}`,
      ),
    )
    .limit(1);
  if (existingMember) {
    return { status: "already_member" };
  }

  type InsertOutcome =
    | {
        kind: "created";
        record: InvitationRecord;
        token: string;
        tokenHash: string;
      }
    | { kind: "duplicate_pending" };

  const outcome = await db.transaction(async (tx): Promise<InsertOutcome> => {
    const lockKey = `invitation:${organizationId}:${email}`;
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${lockKey}))`);

    const [pending] = await tx
      .select()
      .from(invitation)
      .where(
        and(
          eq(invitation.organizationId, organizationId),
          eq(invitation.email, email),
          eq(invitation.status, "pending"),
        ),
      )
      .limit(1);

    const now = new Date();
    if (pending) {
      if (pending.expiresAt.getTime() > now.getTime()) {
        return { kind: "duplicate_pending" };
      }
      await tx.delete(invitation).where(eq(invitation.id, pending.id));
    }

    const token = generateToken();
    const tokenHash = hashToken(token);
    const expiresAt = new Date(
      now.getTime() + ORGANIZATION_INVITATION_TTL_SECONDS * 1000,
    );
    const [created] = await tx
      .insert(invitation)
      .values({
        id: crypto.randomUUID(),
        organizationId,
        email,
        role: "member",
        status: "pending",
        tokenHash,
        expiresAt,
        lastSentAt: now,
        createdAt: now,
        inviterId: actorUserId,
      })
      .returning();

    return { kind: "created", record: created, token, tokenHash };
  });

  if (outcome.kind === "duplicate_pending") {
    return { status: "duplicate_pending" };
  }

  const context = await getOrganizationWithInviter(organizationId, actorUserId);
  if (!context) {
    await db
      .delete(invitation)
      .where(
        and(
          eq(invitation.id, outcome.record.id),
          eq(invitation.tokenHash, outcome.tokenHash),
        ),
      );
    throw new DomainRuleError("Organization not found.");
  }

  try {
    await sendOrganizationInvitationEmail({
      to: email,
      organizationName: context.organizationName,
      inviterName: context.inviterName,
      token: outcome.token,
    });
  } catch {
    await db
      .delete(invitation)
      .where(
        and(
          eq(invitation.id, outcome.record.id),
          eq(invitation.tokenHash, outcome.tokenHash),
        ),
      );
    return { status: "send_failed" };
  }

  return {
    status: "sent",
    invitation: publicInvitation(outcome.record),
    token: outcome.token,
    organizationName: context.organizationName,
  };
}

export async function getPendingInvitations(
  actorUserId: string,
  organizationId: string,
  now: Date = new Date(),
): Promise<PendingInvitationDetail[]> {
  await requireInvitationManager(actorUserId, organizationId);
  const db = getDb();

  const rows = await db
    .select({
      id: invitation.id,
      organizationId: invitation.organizationId,
      email: invitation.email,
      role: invitation.role,
      status: invitation.status,
      expiresAt: invitation.expiresAt,
      lastSentAt: invitation.lastSentAt,
      createdAt: invitation.createdAt,
      inviterId: invitation.inviterId,
      inviterName: user.name,
      inviterEmail: user.email,
    })
    .from(invitation)
    .innerJoin(user, eq(invitation.inviterId, user.id))
    .where(
      and(
        eq(invitation.organizationId, organizationId),
        eq(invitation.status, "pending"),
        gt(invitation.expiresAt, now),
      ),
    )
    .orderBy(desc(invitation.createdAt));

  return rows;
}

export async function resendOrganizationInvitation(
  actorUserId: string,
  invitationId: string,
  now: Date = new Date(),
): Promise<ResendInvitationResult> {
  const db = getDb();
  const [snapshot] = await db
    .select()
    .from(invitation)
    .where(eq(invitation.id, invitationId))
    .limit(1);
  if (!snapshot) return { status: "invalid_or_expired" };

  await requireInvitationManager(actorUserId, snapshot.organizationId);

  type PreparedResend =
    | { kind: "invalid" }
    | { kind: "rate_limited"; retryAfterSeconds: number }
    | {
        kind: "updated";
        existing: InvitationRecord;
        updated: InvitationRecord;
        token: string;
        tokenHash: string;
      };

  const cooldownMs = INVITATION_RESEND_COOLDOWN_SECONDS * 1000;
  const prepared = await db.transaction(async (tx): Promise<PreparedResend> => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`invitation-resend:${invitationId}`}))`,
    );

    const [existing] = await tx
      .select()
      .from(invitation)
      .where(eq(invitation.id, invitationId))
      .limit(1);
    if (
      !existing ||
      existing.status !== "pending" ||
      existing.expiresAt.getTime() <= now.getTime()
    ) {
      return { kind: "invalid" };
    }

    const elapsedMs = now.getTime() - existing.lastSentAt.getTime();
    if (elapsedMs < cooldownMs) {
      return {
        kind: "rate_limited",
        retryAfterSeconds: Math.max(
          1,
          Math.ceil((cooldownMs - elapsedMs) / 1000),
        ),
      };
    }

    const token = generateToken();
    const tokenHash = hashToken(token);
    const expiresAt = new Date(
      now.getTime() + ORGANIZATION_INVITATION_TTL_SECONDS * 1000,
    );
    const [updated] = await tx
      .update(invitation)
      .set({ tokenHash, expiresAt, lastSentAt: now })
      .where(
        and(eq(invitation.id, invitationId), eq(invitation.status, "pending")),
      )
      .returning();
    if (!updated) return { kind: "invalid" };

    return { kind: "updated", existing, updated, token, tokenHash };
  });

  if (prepared.kind === "invalid") {
    return { status: "invalid_or_expired" };
  }
  if (prepared.kind === "rate_limited") {
    return {
      status: "rate_limited",
      retryAfterSeconds: prepared.retryAfterSeconds,
    };
  }

  const context = await getOrganizationWithInviter(
    prepared.existing.organizationId,
    actorUserId,
  );
  const restorePrevious = async () => {
    await db
      .update(invitation)
      .set({
        tokenHash: prepared.existing.tokenHash,
        expiresAt: prepared.existing.expiresAt,
        lastSentAt: prepared.existing.lastSentAt,
      })
      .where(
        and(
          eq(invitation.id, invitationId),
          eq(invitation.tokenHash, prepared.tokenHash),
        ),
      );
  };

  if (!context) {
    await restorePrevious();
    return { status: "invalid_or_expired" };
  }

  try {
    await sendOrganizationInvitationEmail({
      to: prepared.existing.email,
      organizationName: context.organizationName,
      inviterName: context.inviterName,
      token: prepared.token,
    });
  } catch {
    await restorePrevious();
    return { status: "send_failed" };
  }

  return {
    status: "sent",
    invitation: publicInvitation(prepared.updated),
    token: prepared.token,
    organizationName: context.organizationName,
  };
}

export async function revokeOrganizationInvitation(
  actorUserId: string,
  invitationId: string,
  now: Date = new Date(),
): Promise<RevokeInvitationResult> {
  const db = getDb();
  const [existing] = await db
    .select()
    .from(invitation)
    .where(eq(invitation.id, invitationId))
    .limit(1);
  if (!existing) return { status: "invalid_or_expired" };

  await requireInvitationManager(actorUserId, existing.organizationId);

  if (
    existing.status !== "pending" ||
    existing.expiresAt.getTime() <= now.getTime()
  ) {
    return { status: "invalid_or_expired" };
  }

  const [updated] = await db
    .update(invitation)
    .set({ status: "revoked" })
    .where(
      and(eq(invitation.id, invitationId), eq(invitation.status, "pending")),
    )
    .returning({ id: invitation.id });

  return updated ? { status: "revoked" } : { status: "invalid_or_expired" };
}

export async function getInvitationPreview(
  rawToken: unknown,
  now?: Date,
): Promise<InvitationPreview> {
  const token = typeof rawToken === "string" ? rawToken.trim() : "";
  if (!token) return { status: "invalid_or_expired" };

  const currentTime = now ?? new Date();
  const db = getDb();
  const tokenHash = hashToken(token);
  const [row] = await db
    .select({
      invitation,
      organizationName: organization.name,
      inviterName: user.name,
      inviterEmail: user.email,
    })
    .from(invitation)
    .innerJoin(organization, eq(invitation.organizationId, organization.id))
    .innerJoin(user, eq(invitation.inviterId, user.id))
    .where(eq(invitation.tokenHash, tokenHash))
    .limit(1);

  if (!row) return { status: "invalid_or_expired" };
  if (row.invitation.status === "accepted") {
    return {
      status: "accepted",
      invitation: publicInvitation(row.invitation),
      organizationName: row.organizationName,
      inviterName: row.inviterName,
      inviterEmail: row.inviterEmail,
    };
  }
  if (
    row.invitation.status !== "pending" ||
    row.invitation.expiresAt.getTime() <= currentTime.getTime()
  ) {
    return { status: "invalid_or_expired" };
  }

  return {
    status: "valid",
    invitation: publicInvitation(row.invitation),
    organizationName: row.organizationName,
    inviterName: row.inviterName,
    inviterEmail: row.inviterEmail,
  };
}

export async function acceptOrganizationInvitation(input: {
  userId: string;
  sessionId: string;
  rawToken: unknown;
  now?: Date;
}): Promise<AcceptInvitationResult> {
  const token = typeof input.rawToken === "string" ? input.rawToken.trim() : "";
  if (!token) return { status: "invalid_or_expired" };

  const tokenHash = hashToken(token);
  const db = getDb();

  try {
    return await db.transaction(async (tx): Promise<AcceptInvitationResult> => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${`invitation-accept:${tokenHash}`}))`,
      );

      const [record] = await tx
        .select()
        .from(invitation)
        .where(eq(invitation.tokenHash, tokenHash))
        .limit(1);

      if (!record) return { status: "invalid_or_expired" };
      if (record.status !== "pending") {
        return { status: "invalid_or_expired" };
      }
      const now = input.now ?? new Date();
      if (record.expiresAt.getTime() <= now.getTime()) {
        return { status: "invalid_or_expired" };
      }

      const [org] = await tx
        .select({ name: organization.name })
        .from(organization)
        .where(eq(organization.id, record.organizationId))
        .limit(1);
      if (!org) return { status: "invalid_or_expired" };

      const [person] = await tx
        .select({
          email: user.email,
          emailVerified: user.emailVerified,
        })
        .from(user)
        .where(eq(user.id, input.userId))
        .limit(1);
      if (!person || !person.emailVerified) {
        return { status: "unverified" };
      }

      if (normalizeEmail(person.email) !== normalizeEmail(record.email)) {
        return { status: "email_mismatch", invitationEmail: record.email };
      }

      const [existingMembership] = await tx
        .select({ id: member.id })
        .from(member)
        .where(
          and(
            eq(member.organizationId, record.organizationId),
            eq(member.userId, input.userId),
          ),
        )
        .limit(1);
      if (existingMembership) {
        return {
          status: "already_member",
          organizationId: record.organizationId,
          organizationName: org.name,
        };
      }

      await tx.insert(member).values({
        id: crypto.randomUUID(),
        organizationId: record.organizationId,
        userId: input.userId,
        role: "member",
        createdAt: now,
      });

      await tx
        .update(invitation)
        .set({ status: "accepted" })
        .where(eq(invitation.id, record.id));

      await tx
        .update(session)
        .set({ activeOrganizationId: record.organizationId })
        .where(
          and(
            eq(session.id, input.sessionId),
            eq(session.userId, input.userId),
          ),
        );

      return {
        status: "accepted",
        organizationId: record.organizationId,
        organizationName: org.name,
      };
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      const [fallback] = await db
        .select({
          organizationId: invitation.organizationId,
          organizationName: organization.name,
        })
        .from(invitation)
        .innerJoin(organization, eq(invitation.organizationId, organization.id))
        .where(eq(invitation.tokenHash, tokenHash))
        .limit(1);
      return {
        status: "already_member",
        organizationId: fallback?.organizationId ?? "",
        organizationName: fallback?.organizationName ?? "",
      };
    }
    throw error;
  }
}
