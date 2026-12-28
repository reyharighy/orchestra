import { and, asc, eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { AuthorizationError, DomainRuleError } from "@/lib/auth/errors";
import { createNotification } from "@/lib/auth/notifications";
import { getOrgRole } from "@/lib/auth/org-role";
import {
  canManageOrganizationAdmins,
  canManageOrganizationMembers,
  getPrimaryOrgRole,
  isOrgManagerRole,
  isOrgOwner,
  type OrgRole,
} from "@/lib/auth/permissions";
import { getDb } from "@/lib/db";
import { isUniqueViolation } from "@/lib/db/errors";
import {
  member,
  organization,
  ownershipTransfer,
  session,
  user,
  userNotification,
  workspaceAdmin,
} from "@/lib/db/schema";

const transferFromUser = alias(user, "transfer_from_user");
const transferToUser = alias(user, "transfer_to_user");

export type OrganizationMemberDetail = {
  id: string;
  userId: string;
  name: string;
  email: string;
  role: OrgRole;
  createdAt: Date;
};

export type OwnershipTransferDetail = {
  id: string;
  organizationId: string;
  organizationName: string;
  fromUserId: string;
  fromName: string;
  fromEmail: string;
  toUserId: string;
  toName: string;
  toEmail: string;
  status: string;
  createdAt: Date;
};

export async function getOrganizationMembers(
  actorUserId: string,
  organizationId: string,
): Promise<OrganizationMemberDetail[]> {
  const actorRole = await getOrgRole(actorUserId, organizationId);
  if (!actorRole || !canManageOrganizationMembers(actorRole)) {
    throw new AuthorizationError(
      "Only organization owners and admins can view organization members.",
    );
  }

  const db = getDb();
  const rows = await db
    .select({
      id: member.id,
      userId: member.userId,
      name: user.name,
      email: user.email,
      role: member.role,
      createdAt: member.createdAt,
    })
    .from(member)
    .innerJoin(user, eq(member.userId, user.id))
    .where(eq(member.organizationId, organizationId))
    .orderBy(asc(member.createdAt));

  return rows.map((row) => ({
    ...row,
    role: getPrimaryOrgRole(row.role) ?? "member",
  }));
}

async function getOrganizationName(organizationId: string): Promise<string> {
  const db = getDb();
  const [org] = await db
    .select({ name: organization.name })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  if (!org) throw new DomainRuleError("Organization not found.");
  return org.name;
}

export async function promoteOrganizationAdmin(
  actorUserId: string,
  organizationId: string,
  targetUserId: string,
): Promise<void> {
  const db = getDb();

  await db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`org-roles:${organizationId}`}))`,
    );

    const [actor] = await tx
      .select({ role: member.role })
      .from(member)
      .where(
        and(
          eq(member.organizationId, organizationId),
          eq(member.userId, actorUserId),
        ),
      )
      .limit(1);
    const actorRole = getPrimaryOrgRole(actor?.role);
    if (!actorRole || !canManageOrganizationAdmins(actorRole)) {
      throw new AuthorizationError(
        "Only organization owners can manage organization admins.",
      );
    }

    const [target] = await tx
      .select({ role: member.role })
      .from(member)
      .where(
        and(
          eq(member.organizationId, organizationId),
          eq(member.userId, targetUserId),
        ),
      )
      .limit(1);
    if (!target) throw new DomainRuleError("Member not found.");

    const targetRole = getPrimaryOrgRole(target.role);
    if (targetRole === "owner") {
      throw new DomainRuleError(
        "Organization owners cannot have their role changed by another user.",
      );
    }
    if (targetRole === "admin") {
      throw new DomainRuleError(
        "That member is already an organization admin.",
      );
    }

    await tx
      .update(member)
      .set({ role: "admin" })
      .where(
        and(
          eq(member.organizationId, organizationId),
          eq(member.userId, targetUserId),
        ),
      );
    await tx
      .delete(workspaceAdmin)
      .where(
        and(
          eq(workspaceAdmin.organizationId, organizationId),
          eq(workspaceAdmin.userId, targetUserId),
        ),
      );
  });

  const organizationName = await getOrganizationName(organizationId);
  await createNotification({
    userId: targetUserId,
    organizationId,
    type: "organization_role_changed",
    message: `You are now an organization admin of "${organizationName}".`,
  });
}

export async function demoteOrganizationAdmin(
  actorUserId: string,
  organizationId: string,
  targetUserId: string,
): Promise<void> {
  const db = getDb();

  await db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`org-roles:${organizationId}`}))`,
    );

    const [actor] = await tx
      .select({ role: member.role })
      .from(member)
      .where(
        and(
          eq(member.organizationId, organizationId),
          eq(member.userId, actorUserId),
        ),
      )
      .limit(1);
    const actorRole = getPrimaryOrgRole(actor?.role);
    if (!actorRole || !canManageOrganizationAdmins(actorRole)) {
      throw new AuthorizationError(
        "Only organization owners can manage organization admins.",
      );
    }

    const [target] = await tx
      .select({ role: member.role })
      .from(member)
      .where(
        and(
          eq(member.organizationId, organizationId),
          eq(member.userId, targetUserId),
        ),
      )
      .limit(1);
    if (!target) throw new DomainRuleError("Member not found.");

    const targetRole = getPrimaryOrgRole(target.role);
    if (targetRole === "owner") {
      throw new DomainRuleError(
        "Organization owners cannot be demoted by another user. They must step down themselves.",
      );
    }
    if (targetRole !== "admin") {
      throw new DomainRuleError("That member is not an organization admin.");
    }

    await tx
      .update(member)
      .set({ role: "member" })
      .where(
        and(
          eq(member.organizationId, organizationId),
          eq(member.userId, targetUserId),
        ),
      );
  });

  const organizationName = await getOrganizationName(organizationId);
  await createNotification({
    userId: targetUserId,
    organizationId,
    type: "organization_role_changed",
    message: `Your organization admin role in "${organizationName}" was removed. You are now an organization member.`,
  });
}

export async function selfDemoteOrganizationRole(
  userId: string,
  organizationId: string,
): Promise<{ previousRole: OrgRole; organizationName: string }> {
  const db = getDb();

  const previousRole = await db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`org-roles:${organizationId}`}))`,
    );

    const [own] = await tx
      .select({ role: member.role })
      .from(member)
      .where(
        and(
          eq(member.organizationId, organizationId),
          eq(member.userId, userId),
        ),
      )
      .limit(1);
    const role = getPrimaryOrgRole(own?.role);
    if (!role) {
      throw new AuthorizationError(
        "You don't have access to this organization.",
      );
    }
    if (role === "member") {
      throw new DomainRuleError("You are already an organization member.");
    }

    if (role === "owner") {
      const owners = await tx
        .select({ id: member.id })
        .from(member)
        .where(
          and(
            eq(member.organizationId, organizationId),
            eq(member.role, "owner"),
          ),
        )
        .limit(2);
      if (owners.length <= 1) {
        throw new DomainRuleError(
          "The last organization owner cannot step down. Promote another owner first.",
        );
      }
    }

    await tx
      .update(member)
      .set({ role: "member" })
      .where(
        and(
          eq(member.organizationId, organizationId),
          eq(member.userId, userId),
        ),
      );

    return role;
  });

  const organizationName = await getOrganizationName(organizationId);
  return { previousRole, organizationName };
}

export async function kickOrganizationMember(
  actorUserId: string,
  organizationId: string,
  targetUserId: string,
): Promise<void> {
  if (actorUserId === targetUserId) {
    throw new DomainRuleError("Use leave organization to remove yourself.");
  }

  const db = getDb();
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`org-roles:${organizationId}`}))`,
    );

    const [actor] = await tx
      .select({ role: member.role })
      .from(member)
      .where(
        and(
          eq(member.organizationId, organizationId),
          eq(member.userId, actorUserId),
        ),
      )
      .limit(1);
    const actorRole = getPrimaryOrgRole(actor?.role);
    if (!actorRole || !isOrgManagerRole(actorRole)) {
      throw new AuthorizationError(
        "Only organization owners and admins can remove members.",
      );
    }

    const [target] = await tx
      .select({ role: member.role })
      .from(member)
      .where(
        and(
          eq(member.organizationId, organizationId),
          eq(member.userId, targetUserId),
        ),
      )
      .limit(1);
    if (!target) throw new DomainRuleError("Member not found.");

    const targetRole = getPrimaryOrgRole(target.role);
    if (targetRole === "owner") {
      throw new DomainRuleError(
        "Organization owners cannot be removed. They must step down to member first.",
      );
    }
    if (targetRole !== "member") {
      throw new DomainRuleError(
        "Organization admins must be demoted to member before they can be removed.",
      );
    }

    await tx
      .delete(member)
      .where(
        and(
          eq(member.organizationId, organizationId),
          eq(member.userId, targetUserId),
        ),
      );
    await tx
      .update(session)
      .set({ activeOrganizationId: null })
      .where(
        and(
          eq(session.userId, targetUserId),
          eq(session.activeOrganizationId, organizationId),
        ),
      );
    await tx
      .delete(userNotification)
      .where(
        and(
          eq(userNotification.userId, targetUserId),
          eq(userNotification.organizationId, organizationId),
        ),
      );
  });
}

export async function leaveOrganization(
  userId: string,
  organizationId: string,
): Promise<void> {
  const db = getDb();
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`org-roles:${organizationId}`}))`,
    );

    const [own] = await tx
      .select({ role: member.role })
      .from(member)
      .where(
        and(
          eq(member.organizationId, organizationId),
          eq(member.userId, userId),
        ),
      )
      .limit(1);
    if (!own) {
      throw new AuthorizationError(
        "You are not a member of this organization.",
      );
    }
    const role = getPrimaryOrgRole(own.role);
    if (role !== "member") {
      throw new DomainRuleError(
        "Step down to organization member before leaving the organization.",
      );
    }

    const assignments = await tx
      .select({ id: workspaceAdmin.id })
      .from(workspaceAdmin)
      .where(
        and(
          eq(workspaceAdmin.organizationId, organizationId),
          eq(workspaceAdmin.userId, userId),
        ),
      )
      .limit(1);
    if (assignments.length > 0) {
      throw new DomainRuleError(
        "Remove your workspace admin assignments before leaving the organization.",
      );
    }

    await tx
      .delete(member)
      .where(
        and(
          eq(member.organizationId, organizationId),
          eq(member.userId, userId),
        ),
      );
    await tx
      .update(session)
      .set({ activeOrganizationId: null })
      .where(
        and(
          eq(session.userId, userId),
          eq(session.activeOrganizationId, organizationId),
        ),
      );
    await tx
      .delete(userNotification)
      .where(
        and(
          eq(userNotification.userId, userId),
          eq(userNotification.organizationId, organizationId),
        ),
      );
  });
}

export async function requestOwnershipTransfer(
  actorUserId: string,
  organizationId: string,
  targetUserId: string,
): Promise<OwnershipTransferDetail> {
  if (actorUserId === targetUserId) {
    throw new DomainRuleError("You are already an organization owner.");
  }

  const db = getDb();

  const transfer = await db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`org-roles:${organizationId}`}))`,
    );

    const [actor] = await tx
      .select({ role: member.role })
      .from(member)
      .where(
        and(
          eq(member.organizationId, organizationId),
          eq(member.userId, actorUserId),
        ),
      )
      .limit(1);
    if (!actor || !isOrgOwner(actor.role)) {
      throw new AuthorizationError(
        "Only organization owners can request an ownership transfer.",
      );
    }

    const [target] = await tx
      .select({
        role: member.role,
        name: user.name,
        email: user.email,
      })
      .from(member)
      .innerJoin(user, eq(member.userId, user.id))
      .where(
        and(
          eq(member.organizationId, organizationId),
          eq(member.userId, targetUserId),
        ),
      )
      .limit(1);
    if (!target) {
      throw new DomainRuleError(
        "Ownership can only be transferred to an existing organization member.",
      );
    }
    if (getPrimaryOrgRole(target.role) === "owner") {
      throw new DomainRuleError(
        "That member is already an organization owner.",
      );
    }

    const [actorUser] = await tx
      .select({ name: user.name, email: user.email })
      .from(user)
      .where(eq(user.id, actorUserId))
      .limit(1);

    try {
      const [created] = await tx
        .insert(ownershipTransfer)
        .values({
          id: crypto.randomUUID(),
          organizationId,
          fromUserId: actorUserId,
          toUserId: targetUserId,
          status: "pending",
        })
        .returning();

      return {
        ...created,
        fromName: actorUser?.name ?? "",
        fromEmail: actorUser?.email ?? "",
        toName: target.name,
        toEmail: target.email,
      };
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new DomainRuleError(
          "There is already a pending ownership transfer for that member.",
        );
      }
      throw error;
    }
  });

  const organizationName = await getOrganizationName(organizationId);
  await createNotification({
    userId: targetUserId,
    organizationId,
    type: "ownership_transfer_requested",
    message: `${transfer.fromName || "An organization owner"} invited you to become an owner of "${organizationName}". Accept or decline it from your dashboard.`,
  });

  return { ...transfer, organizationName };
}

async function queryPendingOwnershipTransfers(filter: {
  toUserId?: string;
  organizationId?: string;
}): Promise<OwnershipTransferDetail[]> {
  const db = getDb();
  const conditions = [eq(ownershipTransfer.status, "pending")];
  if (filter.toUserId) {
    conditions.push(eq(ownershipTransfer.toUserId, filter.toUserId));
  }
  if (filter.organizationId) {
    conditions.push(
      eq(ownershipTransfer.organizationId, filter.organizationId),
    );
  }

  const rows = await db
    .select({
      transfer: ownershipTransfer,
      organizationName: organization.name,
      fromName: transferFromUser.name,
      fromEmail: transferFromUser.email,
      toName: transferToUser.name,
      toEmail: transferToUser.email,
    })
    .from(ownershipTransfer)
    .innerJoin(
      organization,
      eq(ownershipTransfer.organizationId, organization.id),
    )
    .innerJoin(
      transferFromUser,
      eq(ownershipTransfer.fromUserId, transferFromUser.id),
    )
    .innerJoin(
      transferToUser,
      eq(ownershipTransfer.toUserId, transferToUser.id),
    )
    .where(and(...conditions))
    .orderBy(asc(ownershipTransfer.createdAt));

  return rows.map((row) => ({
    ...row.transfer,
    organizationName: row.organizationName,
    fromName: row.fromName,
    fromEmail: row.fromEmail,
    toName: row.toName,
    toEmail: row.toEmail,
  }));
}

export async function listIncomingOwnershipTransfers(
  userId: string,
  organizationId?: string,
): Promise<OwnershipTransferDetail[]> {
  return queryPendingOwnershipTransfers({ toUserId: userId, organizationId });
}

export async function listOutgoingOwnershipTransfers(
  actorUserId: string,
  organizationId: string,
): Promise<OwnershipTransferDetail[]> {
  const actorRole = await getOrgRole(actorUserId, organizationId);
  if (!actorRole || !isOrgOwner(actorRole)) {
    return [];
  }

  return queryPendingOwnershipTransfers({ organizationId });
}

export async function acceptOwnershipTransfer(
  userId: string,
  transferId: string,
): Promise<{ organizationId: string; organizationName: string }> {
  const db = getDb();

  return db.transaction(async (tx) => {
    const [lookup] = await tx
      .select({ organizationId: ownershipTransfer.organizationId })
      .from(ownershipTransfer)
      .where(eq(ownershipTransfer.id, transferId))
      .limit(1);
    if (!lookup) {
      throw new DomainRuleError(
        "This ownership transfer is no longer pending.",
      );
    }

    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`org-roles:${lookup.organizationId}`}))`,
    );

    const [transferRow] = await tx
      .select({
        transfer: ownershipTransfer,
        organizationName: organization.name,
      })
      .from(ownershipTransfer)
      .innerJoin(
        organization,
        eq(ownershipTransfer.organizationId, organization.id),
      )
      .where(eq(ownershipTransfer.id, transferId))
      .limit(1);
    if (!transferRow || transferRow.transfer.status !== "pending") {
      throw new DomainRuleError(
        "This ownership transfer is no longer pending.",
      );
    }
    const transfer = transferRow.transfer;
    if (transfer.toUserId !== userId) {
      throw new AuthorizationError(
        "Only the invited member can accept this ownership transfer.",
      );
    }

    const [membership] = await tx
      .select({ id: member.id })
      .from(member)
      .where(
        and(
          eq(member.organizationId, transfer.organizationId),
          eq(member.userId, userId),
        ),
      )
      .limit(1);
    if (!membership) {
      throw new DomainRuleError(
        "You are no longer a member of this organization.",
      );
    }

    const [accepted] = await tx
      .update(ownershipTransfer)
      .set({ status: "accepted", respondedAt: new Date() })
      .where(
        and(
          eq(ownershipTransfer.id, transferId),
          eq(ownershipTransfer.status, "pending"),
        ),
      )
      .returning({ id: ownershipTransfer.id });
    if (!accepted) {
      throw new DomainRuleError(
        "This ownership transfer is no longer pending.",
      );
    }

    await tx
      .update(member)
      .set({ role: "owner" })
      .where(eq(member.id, membership.id));
    await tx
      .delete(workspaceAdmin)
      .where(
        and(
          eq(workspaceAdmin.organizationId, transfer.organizationId),
          eq(workspaceAdmin.userId, userId),
        ),
      );
    await tx
      .delete(userNotification)
      .where(
        and(
          eq(userNotification.userId, userId),
          eq(userNotification.organizationId, transfer.organizationId),
          eq(userNotification.type, "ownership_transfer_requested"),
        ),
      );

    return {
      organizationId: transfer.organizationId,
      organizationName: transferRow.organizationName,
    };
  });
}

export async function declineOwnershipTransfer(
  userId: string,
  transferId: string,
): Promise<void> {
  const db = getDb();
  await db.transaction(async (tx) => {
    const updated = await tx
      .update(ownershipTransfer)
      .set({ status: "declined", respondedAt: new Date() })
      .where(
        and(
          eq(ownershipTransfer.id, transferId),
          eq(ownershipTransfer.toUserId, userId),
          eq(ownershipTransfer.status, "pending"),
        ),
      )
      .returning({
        id: ownershipTransfer.id,
        organizationId: ownershipTransfer.organizationId,
      });

    if (updated.length === 0) {
      throw new DomainRuleError(
        "This ownership transfer is no longer pending.",
      );
    }

    await tx
      .delete(userNotification)
      .where(
        and(
          eq(userNotification.userId, userId),
          eq(userNotification.organizationId, updated[0].organizationId),
          eq(userNotification.type, "ownership_transfer_requested"),
        ),
      );
  });
}

export async function cancelOwnershipTransfer(
  actorUserId: string,
  transferId: string,
): Promise<void> {
  const db = getDb();
  const [transfer] = await db
    .select()
    .from(ownershipTransfer)
    .where(eq(ownershipTransfer.id, transferId))
    .limit(1);
  if (!transfer) {
    throw new DomainRuleError("This ownership transfer is no longer pending.");
  }
  const actorRole = await getOrgRole(actorUserId, transfer.organizationId);
  if (!actorRole || !isOrgOwner(actorRole)) {
    throw new AuthorizationError(
      "Only organization owners can cancel an ownership transfer.",
    );
  }
  if (transfer.status !== "pending") {
    throw new DomainRuleError("This ownership transfer is no longer pending.");
  }

  await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(ownershipTransfer)
      .set({ status: "cancelled", respondedAt: new Date() })
      .where(
        and(
          eq(ownershipTransfer.id, transferId),
          eq(ownershipTransfer.status, "pending"),
        ),
      )
      .returning({
        toUserId: ownershipTransfer.toUserId,
        organizationId: ownershipTransfer.organizationId,
      });
    if (!updated) {
      throw new DomainRuleError(
        "This ownership transfer is no longer pending.",
      );
    }
    await tx
      .delete(userNotification)
      .where(
        and(
          eq(userNotification.userId, updated.toUserId),
          eq(userNotification.organizationId, updated.organizationId),
          eq(userNotification.type, "ownership_transfer_requested"),
        ),
      );
  });
}
