import { and, asc, eq, inArray, or, sql } from "drizzle-orm";

import {
  AuthorizationError,
  DomainRuleError,
  NameConflictError,
} from "@/lib/auth/errors";
import { createNotification } from "@/lib/auth/notifications";
import { getOrgRole } from "@/lib/auth/org-role";
import {
  canAdministerProject,
  canAdministerWorkspace,
  canAssignWorkspaceAdmins,
  canCreateWorkspace,
  canDeleteOrganization,
  canRemoveWorkspaceAdmin,
  getEffectiveProjectGrantRole,
  getEffectiveWorkspaceGrantRole,
  getPrimaryOrgRole,
  getProjectGrantAccessSummary,
  highestGrantRole,
  isOrgManagerRole,
  isOrgOwner,
  parseGrantRole,
  type GrantRole,
  type OrgRole,
} from "@/lib/auth/permissions";
import { getDb } from "@/lib/db";
import { isUniqueViolation } from "@/lib/db/errors";
import {
  accessGrant,
  member,
  organization,
  project,
  session,
  team,
  user,
  workspace,
  workspaceAdmin,
} from "@/lib/db/schema";
import { generateImmutableSlug, validateEntityName } from "@/lib/entities";

export {
  AuthorizationError,
  DomainRuleError,
  NameConflictError,
} from "@/lib/auth/errors";
export { getOrgRole };

export type OrganizationRecord = typeof organization.$inferSelect;
export type WorkspaceRecord = typeof workspace.$inferSelect;
export type ProjectRecord = typeof project.$inferSelect;
export type AccessGrantRecord = typeof accessGrant.$inferSelect;
export type TeamRecord = typeof team.$inferSelect;
export type WorkspaceAdminRecord = typeof workspaceAdmin.$inferSelect;

export type WorkspaceAccess = {
  workspace: WorkspaceRecord;
  orgRole: OrgRole;
  isWorkspaceAdmin: boolean;
  canAdminister: boolean;
};

export type ProjectAccess = {
  project: ProjectRecord;
  workspace: WorkspaceRecord;
  orgRole: OrgRole;
  isWorkspaceAdmin: boolean;
  canAdminister: boolean;
};

export type TeamWorkspaceGrantAccess = {
  workspace: WorkspaceRecord;
  team: TeamRecord;
  role: GrantRole | null;
};

export type TeamProjectGrantAccess = {
  project: ProjectRecord;
  workspace: WorkspaceRecord;
  team: TeamRecord;
  workspaceRole: GrantRole | null;
  projectRole: GrantRole | null;
  role: GrantRole | null;
};

export async function isWorkspaceAdminForUser(
  userId: string,
  workspaceId: string,
): Promise<boolean> {
  const db = getDb();
  const [row] = await db
    .select({ id: workspaceAdmin.id })
    .from(workspaceAdmin)
    .where(
      and(
        eq(workspaceAdmin.userId, userId),
        eq(workspaceAdmin.workspaceId, workspaceId),
      ),
    )
    .limit(1);

  return Boolean(row);
}

export async function getWorkspaceAdminWorkspaceIds(
  userId: string,
  organizationId: string,
): Promise<string[]> {
  const db = getDb();
  const rows = await db
    .select({ workspaceId: workspaceAdmin.workspaceId })
    .from(workspaceAdmin)
    .where(
      and(
        eq(workspaceAdmin.userId, userId),
        eq(workspaceAdmin.organizationId, organizationId),
      ),
    );

  return rows.map((row) => row.workspaceId);
}

export async function hasAnyWorkspaceAdminAssignment(
  userId: string,
  organizationId: string,
): Promise<boolean> {
  const db = getDb();
  const [row] = await db
    .select({ id: workspaceAdmin.id })
    .from(workspaceAdmin)
    .where(
      and(
        eq(workspaceAdmin.userId, userId),
        eq(workspaceAdmin.organizationId, organizationId),
      ),
    )
    .limit(1);

  return Boolean(row);
}

export async function createOrganizationForUser(
  userId: string,
  sessionId: string,
  rawName: unknown,
): Promise<OrganizationRecord> {
  const { name } = validateEntityName(rawName);
  const db = getDb();
  const now = new Date();
  const id = crypto.randomUUID();

  return db.transaction(async (tx) => {
    const [created] = await tx
      .insert(organization)
      .values({
        id,
        name,
        slug: generateImmutableSlug(),
        logo: null,
        createdAt: now,
        metadata: null,
      })
      .returning();

    await tx.insert(member).values({
      id: crypto.randomUUID(),
      organizationId: id,
      userId,
      role: "owner",
      createdAt: now,
    });

    await tx
      .update(session)
      .set({ activeOrganizationId: id })
      .where(and(eq(session.id, sessionId), eq(session.userId, userId)));

    return created;
  });
}

export async function deleteOrganizationForUser(
  userId: string,
  organizationId: string,
  confirmationName: unknown,
): Promise<OrganizationRecord> {
  const actorRole = await getOrgRole(userId, organizationId);
  if (!actorRole || !canDeleteOrganization(actorRole)) {
    throw new AuthorizationError(
      "Only organization owners can delete the organization.",
    );
  }

  if (typeof confirmationName !== "string") {
    throw new DomainRuleError(
      "Type the organization name to confirm deletion.",
    );
  }

  const db = getDb();
  const [org] = await db
    .select()
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  if (!org) throw new DomainRuleError("Organization not found.");

  if (confirmationName.trim() !== org.name) {
    throw new DomainRuleError(
      "The confirmation name does not match the organization name.",
    );
  }

  await db.transaction(async (tx) => {
    await tx
      .update(session)
      .set({ activeOrganizationId: null })
      .where(eq(session.activeOrganizationId, organizationId));
    await tx.delete(organization).where(eq(organization.id, organizationId));
  });

  return org;
}

export async function getWorkspaceAccess(
  userId: string,
  workspaceId: string,
): Promise<WorkspaceAccess | null> {
  const db = getDb();
  const [row] = await db
    .select({
      workspace,
      role: member.role,
      workspaceAdminId: workspaceAdmin.id,
    })
    .from(workspace)
    .leftJoin(
      member,
      and(
        eq(member.organizationId, workspace.organizationId),
        eq(member.userId, userId),
      ),
    )
    .leftJoin(
      workspaceAdmin,
      and(
        eq(workspaceAdmin.workspaceId, workspace.id),
        eq(workspaceAdmin.userId, userId),
      ),
    )
    .where(eq(workspace.id, workspaceId))
    .limit(1);

  if (!row) return null;
  const orgRole = getPrimaryOrgRole(row.role);
  if (!orgRole) return null;

  const isWorkspaceAdmin = Boolean(row.workspaceAdminId);

  return {
    workspace: row.workspace,
    orgRole,
    isWorkspaceAdmin,
    canAdminister: canAdministerWorkspace(orgRole, isWorkspaceAdmin),
  };
}

export async function getProjectAccess(
  userId: string,
  projectId: string,
): Promise<ProjectAccess | null> {
  const db = getDb();
  const [row] = await db
    .select({
      project,
      workspace,
      role: member.role,
      workspaceAdminId: workspaceAdmin.id,
    })
    .from(project)
    .innerJoin(workspace, eq(project.workspaceId, workspace.id))
    .leftJoin(
      member,
      and(
        eq(member.organizationId, workspace.organizationId),
        eq(member.userId, userId),
      ),
    )
    .leftJoin(
      workspaceAdmin,
      and(
        eq(workspaceAdmin.workspaceId, workspace.id),
        eq(workspaceAdmin.userId, userId),
      ),
    )
    .where(eq(project.id, projectId))
    .limit(1);

  if (!row) return null;
  const orgRole = getPrimaryOrgRole(row.role);
  if (!orgRole) return null;

  const isWorkspaceAdmin = Boolean(row.workspaceAdminId);

  return {
    project: row.project,
    workspace: row.workspace,
    orgRole,
    isWorkspaceAdmin,
    canAdminister: canAdministerProject(orgRole, isWorkspaceAdmin),
  };
}

export async function createWorkspaceForUser(
  userId: string,
  organizationId: string,
  rawName: unknown,
): Promise<WorkspaceRecord> {
  const { name } = validateEntityName(rawName);
  const orgRole = await getOrgRole(userId, organizationId);

  if (!orgRole) {
    throw new AuthorizationError("You don't have access to this organization.");
  }

  if (!canCreateWorkspace(orgRole)) {
    throw new AuthorizationError(
      "Only organization owners and admins can create workspaces.",
    );
  }

  const db = getDb();

  try {
    const [created] = await db
      .insert(workspace)
      .values({
        id: crypto.randomUUID(),
        organizationId,
        name,
        slug: generateImmutableSlug(),
      })
      .returning();

    return created;
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new NameConflictError(
        "A workspace with this name already exists in the organization.",
      );
    }
    throw error;
  }
}

export async function renameWorkspaceForUser(
  userId: string,
  workspaceId: string,
  rawName: unknown,
): Promise<WorkspaceRecord> {
  const access = await getWorkspaceAccess(userId, workspaceId);
  if (!access || !access.canAdminister) {
    throw new AuthorizationError(
      "You don't have permission to update this workspace.",
    );
  }

  const { name } = validateEntityName(rawName);

  const db = getDb();
  try {
    const [updated] = await db
      .update(workspace)
      .set({ name })
      .where(eq(workspace.id, workspaceId))
      .returning();

    return updated;
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new NameConflictError(
        "A workspace with this name already exists in the organization.",
      );
    }
    throw error;
  }
}

export async function deleteWorkspaceForUser(
  userId: string,
  workspaceId: string,
): Promise<WorkspaceRecord> {
  const access = await getWorkspaceAccess(userId, workspaceId);
  if (!access || !access.canAdminister) {
    throw new AuthorizationError(
      "You don't have permission to delete this workspace.",
    );
  }

  const db = getDb();
  return db.transaction(async (tx) => {
    const projectIdsInWorkspace = tx
      .select({ id: project.id })
      .from(project)
      .where(eq(project.workspaceId, workspaceId));

    await tx
      .delete(accessGrant)
      .where(
        and(
          eq(accessGrant.organizationId, access.workspace.organizationId),
          or(
            and(
              eq(accessGrant.scopeType, "workspace"),
              eq(accessGrant.scopeId, workspaceId),
            ),
            and(
              eq(accessGrant.scopeType, "project"),
              inArray(accessGrant.scopeId, projectIdsInWorkspace),
            ),
          ),
        ),
      );
    const [deleted] = await tx
      .delete(workspace)
      .where(eq(workspace.id, workspaceId))
      .returning();

    return deleted;
  });
}

export async function createProjectForUser(
  userId: string,
  workspaceId: string,
  rawName: unknown,
): Promise<ProjectRecord> {
  const { name } = validateEntityName(rawName);
  const access = await getWorkspaceAccess(userId, workspaceId);

  if (!access) {
    throw new AuthorizationError("You don't have access to this workspace.");
  }

  if (!access.canAdminister) {
    throw new AuthorizationError(
      "You don't have permission to create projects in this workspace.",
    );
  }

  const db = getDb();

  try {
    const [created] = await db
      .insert(project)
      .values({
        id: crypto.randomUUID(),
        workspaceId,
        name,
        slug: generateImmutableSlug(),
      })
      .returning();

    return created;
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new NameConflictError(
        "A project with this name already exists in the workspace.",
      );
    }
    throw error;
  }
}

export async function renameProjectForUser(
  userId: string,
  projectId: string,
  rawName: unknown,
): Promise<ProjectRecord> {
  const access = await getProjectAccess(userId, projectId);
  if (!access || !access.canAdminister) {
    throw new AuthorizationError(
      "You don't have permission to update this project.",
    );
  }

  const { name } = validateEntityName(rawName);

  const db = getDb();
  try {
    const [updated] = await db
      .update(project)
      .set({ name })
      .where(eq(project.id, projectId))
      .returning();

    return updated;
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new NameConflictError(
        "A project with this name already exists in the workspace.",
      );
    }
    throw error;
  }
}

export async function deleteProjectForUser(
  userId: string,
  projectId: string,
): Promise<ProjectRecord> {
  const access = await getProjectAccess(userId, projectId);
  if (!access || !access.canAdminister) {
    throw new AuthorizationError(
      "You don't have permission to delete this project.",
    );
  }

  const db = getDb();
  return db.transaction(async (tx) => {
    await tx
      .delete(accessGrant)
      .where(
        and(
          eq(accessGrant.organizationId, access.workspace.organizationId),
          eq(accessGrant.scopeType, "project"),
          eq(accessGrant.scopeId, projectId),
        ),
      );
    const [deleted] = await tx
      .delete(project)
      .where(eq(project.id, projectId))
      .returning();
    return deleted;
  });
}

export async function assertCanManageTeams(
  userId: string,
  organizationId: string,
): Promise<OrgRole> {
  const orgRole = await getOrgRole(userId, organizationId);
  if (!orgRole) {
    throw new AuthorizationError("You don't have access to this organization.");
  }
  if (isOrgManagerRole(orgRole)) return orgRole;
  if (await hasAnyWorkspaceAdminAssignment(userId, organizationId)) {
    return orgRole;
  }
  throw new AuthorizationError(
    "You don't have permission to manage teams in this organization.",
  );
}

export async function createTeamForUser(
  userId: string,
  organizationId: string,
  rawName: unknown,
): Promise<TeamRecord> {
  await assertCanManageTeams(userId, organizationId);
  const { name } = validateEntityName(rawName);
  const db = getDb();
  try {
    const [created] = await db
      .insert(team)
      .values({
        id: crypto.randomUUID(),
        name,
        organizationId,
      })
      .returning();

    return created;
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new NameConflictError(
        "A team with this name already exists in the organization.",
      );
    }
    throw error;
  }
}

export async function renameTeamForUser(
  userId: string,
  teamId: string,
  rawName: unknown,
): Promise<TeamRecord> {
  const db = getDb();
  const [existing] = await db
    .select()
    .from(team)
    .where(eq(team.id, teamId))
    .limit(1);
  if (!existing) {
    throw new AuthorizationError("You don't have access to this team.");
  }

  await assertCanManageTeams(userId, existing.organizationId);
  const { name } = validateEntityName(rawName);
  try {
    const [updated] = await db
      .update(team)
      .set({ name })
      .where(eq(team.id, teamId))
      .returning();

    return updated;
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new NameConflictError(
        "A team with this name already exists in the organization.",
      );
    }
    throw error;
  }
}

export async function deleteTeamForUser(
  userId: string,
  teamId: string,
): Promise<{ team: TeamRecord; removedGrants: number }> {
  const db = getDb();
  const [existing] = await db
    .select()
    .from(team)
    .where(eq(team.id, teamId))
    .limit(1);
  if (!existing) {
    throw new AuthorizationError("You don't have access to this team.");
  }

  await assertCanManageTeams(userId, existing.organizationId);

  return db.transaction(async (tx) => {
    const removedGrants = await tx
      .delete(accessGrant)
      .where(eq(accessGrant.teamId, teamId))
      .returning({ id: accessGrant.id });
    await tx.delete(team).where(eq(team.id, teamId));
    return { team: existing, removedGrants: removedGrants.length };
  });
}

type ScopeContext = {
  organizationId: string;
  workspaceId: string;
  projectId: string | null;
};

async function getScopeContext(
  scopeType: "workspace" | "project",
  scopeId: string,
): Promise<ScopeContext | null> {
  const db = getDb();
  if (scopeType === "workspace") {
    const [row] = await db
      .select({
        organizationId: workspace.organizationId,
        workspaceId: workspace.id,
      })
      .from(workspace)
      .where(eq(workspace.id, scopeId))
      .limit(1);
    if (!row) return null;
    return { ...row, projectId: null };
  }

  const [row] = await db
    .select({
      organizationId: workspace.organizationId,
      workspaceId: workspace.id,
      projectId: project.id,
    })
    .from(project)
    .innerJoin(workspace, eq(project.workspaceId, workspace.id))
    .where(eq(project.id, scopeId))
    .limit(1);
  if (!row) return null;
  return row;
}

async function assertCanManageScopeGrants(
  userId: string,
  organizationId: string,
  workspaceId: string,
): Promise<OrgRole> {
  const orgRole = await getOrgRole(userId, organizationId);
  if (!orgRole) {
    throw new AuthorizationError("You don't have access to this organization.");
  }
  if (isOrgManagerRole(orgRole)) return orgRole;

  if (await isWorkspaceAdminForUser(userId, workspaceId)) {
    return orgRole;
  }

  throw new AuthorizationError(
    "You don't have permission to manage grants for this scope.",
  );
}

export async function setTeamGrantForUser(
  actorUserId: string,
  input: {
    teamId: unknown;
    scopeType: unknown;
    scopeId: unknown;
    role: unknown;
  },
): Promise<AccessGrantRecord> {
  const role = parseGrantRole(
    typeof input.role === "string" ? input.role : null,
  );
  if (!role) {
    throw new DomainRuleError("Grant role must be editor or viewer.");
  }

  if (input.scopeType !== "workspace" && input.scopeType !== "project") {
    throw new DomainRuleError("Grant scope must be a workspace or project.");
  }

  const teamId = typeof input.teamId === "string" ? input.teamId : "";
  const scopeId = typeof input.scopeId === "string" ? input.scopeId : "";
  if (!teamId || !scopeId) {
    throw new DomainRuleError("Team and scope are required.");
  }

  const scope = await getScopeContext(input.scopeType, scopeId);
  if (!scope) {
    throw new DomainRuleError("The target scope does not exist.");
  }

  await assertCanManageScopeGrants(
    actorUserId,
    scope.organizationId,
    scope.workspaceId,
  );

  const db = getDb();
  const [teamRecord] = await db
    .select()
    .from(team)
    .where(eq(team.id, teamId))
    .limit(1);
  if (!teamRecord) {
    throw new DomainRuleError("Team not found.");
  }
  if (teamRecord.organizationId !== scope.organizationId) {
    throw new DomainRuleError(
      "The team must belong to the same organization as the target scope.",
    );
  }

  if (input.scopeType === "project") {
    const [workspaceGrant] = await db
      .select({ role: accessGrant.role })
      .from(accessGrant)
      .where(
        and(
          eq(accessGrant.organizationId, scope.organizationId),
          eq(accessGrant.teamId, teamId),
          eq(accessGrant.scopeType, "workspace"),
          eq(accessGrant.scopeId, scope.workspaceId),
        ),
      )
      .limit(1);
    const workspaceRole = workspaceGrant
      ? parseGrantRole(workspaceGrant.role)
      : null;
    const summary = getProjectGrantAccessSummary(workspaceRole, role);
    if (summary?.projectGrantHasNoEffect) {
      throw new DomainRuleError(
        `This project grant has no effect because the workspace-wide grant already gives this team ${workspaceRole}. Choose a higher role or update the workspace-wide grant.`,
      );
    }
  }

  const [saved] = await db
    .insert(accessGrant)
    .values({
      id: crypto.randomUUID(),
      organizationId: scope.organizationId,
      teamId,
      scopeType: input.scopeType,
      scopeId,
      role,
    })
    .onConflictDoUpdate({
      target: [accessGrant.teamId, accessGrant.scopeType, accessGrant.scopeId],
      set: {
        role,
        organizationId: scope.organizationId,
        updatedAt: new Date(),
      },
    })
    .returning();
  return saved;
}

export async function revokeGrantForUser(
  actorUserId: string,
  grantId: string,
): Promise<AccessGrantRecord> {
  const db = getDb();
  const [grant] = await db
    .select()
    .from(accessGrant)
    .where(eq(accessGrant.id, grantId))
    .limit(1);
  if (!grant) {
    throw new DomainRuleError("Grant not found.");
  }

  const scope = await getScopeContext(grant.scopeType, grant.scopeId);
  if (!scope || scope.organizationId !== grant.organizationId) {
    throw new DomainRuleError("The grant scope no longer exists.");
  }

  await assertCanManageScopeGrants(
    actorUserId,
    grant.organizationId,
    scope.workspaceId,
  );

  const [deleted] = await db
    .delete(accessGrant)
    .where(eq(accessGrant.id, grantId))
    .returning();
  return deleted;
}

export async function getTeamWorkspaceGrantAccess(
  teamId: string,
  workspaceId: string,
): Promise<TeamWorkspaceGrantAccess | null> {
  const db = getDb();
  const [workspaceRecord] = await db
    .select()
    .from(workspace)
    .where(eq(workspace.id, workspaceId))
    .limit(1);
  if (!workspaceRecord) return null;

  const [teamRecord] = await db
    .select()
    .from(team)
    .where(eq(team.id, teamId))
    .limit(1);
  if (!teamRecord) return null;

  if (teamRecord.organizationId !== workspaceRecord.organizationId) {
    return null;
  }

  const rows = await db
    .select({ role: accessGrant.role })
    .from(accessGrant)
    .where(
      and(
        eq(accessGrant.organizationId, workspaceRecord.organizationId),
        eq(accessGrant.teamId, teamId),
        eq(accessGrant.scopeType, "workspace"),
        eq(accessGrant.scopeId, workspaceId),
      ),
    );

  const grantRoles = rows
    .map((row) => parseGrantRole(row.role))
    .filter((role): role is GrantRole => role !== null);

  return {
    workspace: workspaceRecord,
    team: teamRecord,
    role: getEffectiveWorkspaceGrantRole(grantRoles),
  };
}

export async function getTeamProjectGrantAccess(
  teamId: string,
  projectId: string,
): Promise<TeamProjectGrantAccess | null> {
  const db = getDb();
  const [row] = await db
    .select({ project, workspace })
    .from(project)
    .innerJoin(workspace, eq(project.workspaceId, workspace.id))
    .where(eq(project.id, projectId))
    .limit(1);
  if (!row) return null;

  const [teamRecord] = await db
    .select()
    .from(team)
    .where(eq(team.id, teamId))
    .limit(1);
  if (!teamRecord) return null;

  if (teamRecord.organizationId !== row.workspace.organizationId) {
    return null;
  }

  const rows = await db
    .select({
      scopeType: accessGrant.scopeType,
      scopeId: accessGrant.scopeId,
      role: accessGrant.role,
    })
    .from(accessGrant)
    .where(
      and(
        eq(accessGrant.organizationId, row.workspace.organizationId),
        eq(accessGrant.teamId, teamId),
        or(
          and(
            eq(accessGrant.scopeType, "workspace"),
            eq(accessGrant.scopeId, row.workspace.id),
          ),
          and(
            eq(accessGrant.scopeType, "project"),
            eq(accessGrant.scopeId, row.project.id),
          ),
        ),
      ),
    );

  const workspaceRoles: GrantRole[] = [];
  const projectRoles: GrantRole[] = [];
  for (const grant of rows) {
    const role = parseGrantRole(grant.role);
    if (!role) continue;
    if (grant.scopeType === "workspace") {
      workspaceRoles.push(role);
    } else {
      projectRoles.push(role);
    }
  }

  return {
    project: row.project,
    workspace: row.workspace,
    team: teamRecord,
    workspaceRole: getEffectiveWorkspaceGrantRole(workspaceRoles),
    projectRole: highestGrantRole(projectRoles),
    role: getEffectiveProjectGrantRole(workspaceRoles, projectRoles),
  };
}

export type WorkspaceAdminDetail = {
  id: string;
  userId: string;
  name: string;
  email: string;
};

export async function listWorkspaceAdmins(
  workspaceId: string,
): Promise<WorkspaceAdminDetail[]> {
  const db = getDb();
  const rows = await db
    .select({
      id: workspaceAdmin.id,
      userId: workspaceAdmin.userId,
      name: user.name,
      email: user.email,
    })
    .from(workspaceAdmin)
    .innerJoin(user, eq(workspaceAdmin.userId, user.id))
    .where(eq(workspaceAdmin.workspaceId, workspaceId))
    .orderBy(asc(workspaceAdmin.createdAt));

  return rows;
}

export async function assignWorkspaceAdmin(
  actorUserId: string,
  workspaceId: string,
  targetUserId: string,
): Promise<{
  workspace: WorkspaceRecord;
  targetUserId: string;
  movedFromOrganizationAdmin: boolean;
}> {
  const db = getDb();
  const [workspaceRecord] = await db
    .select()
    .from(workspace)
    .where(eq(workspace.id, workspaceId))
    .limit(1);
  if (!workspaceRecord) {
    throw new DomainRuleError("Workspace not found.");
  }

  const actorRole = await getOrgRole(
    actorUserId,
    workspaceRecord.organizationId,
  );
  if (!actorRole || !canAssignWorkspaceAdmins(actorRole)) {
    throw new AuthorizationError(
      "Only organization owners and admins can assign workspace admins.",
    );
  }

  const result = await db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`org-roles:${workspaceRecord.organizationId}`}))`,
    );

    const [targetMember] = await tx
      .select({ role: member.role })
      .from(member)
      .where(
        and(
          eq(member.organizationId, workspaceRecord.organizationId),
          eq(member.userId, targetUserId),
        ),
      )
      .limit(1);
    if (!targetMember) {
      throw new DomainRuleError(
        "The user must be an organization member first.",
      );
    }

    const targetRole = getPrimaryOrgRole(targetMember.role);
    if (!targetRole) {
      throw new DomainRuleError("The user has an invalid organization role.");
    }

    if (targetRole === "owner") {
      throw new DomainRuleError(
        "Organization owners cannot be workspace admins.",
      );
    }

    const [existing] = await tx
      .select({ id: workspaceAdmin.id })
      .from(workspaceAdmin)
      .where(
        and(
          eq(workspaceAdmin.workspaceId, workspaceId),
          eq(workspaceAdmin.userId, targetUserId),
        ),
      )
      .limit(1);

    let movedFromOrganizationAdmin = false;

    if (targetRole === "admin") {
      if (!isOrgOwner(actorRole)) {
        throw new DomainRuleError(
          "Only an organization owner can move an organization admin to workspace admin.",
        );
      }
      movedFromOrganizationAdmin = true;
      await tx
        .update(member)
        .set({ role: "member" })
        .where(
          and(
            eq(member.organizationId, workspaceRecord.organizationId),
            eq(member.userId, targetUserId),
          ),
        );
      await tx
        .delete(workspaceAdmin)
        .where(
          and(
            eq(workspaceAdmin.organizationId, workspaceRecord.organizationId),
            eq(workspaceAdmin.userId, targetUserId),
          ),
        );
    }

    if (existing) {
      if (movedFromOrganizationAdmin) {
        await tx.insert(workspaceAdmin).values({
          id: crypto.randomUUID(),
          organizationId: workspaceRecord.organizationId,
          workspaceId,
          userId: targetUserId,
        });
      } else {
        throw new DomainRuleError(
          "That user is already a workspace admin for this workspace.",
        );
      }
    } else {
      await tx.insert(workspaceAdmin).values({
        id: crypto.randomUUID(),
        organizationId: workspaceRecord.organizationId,
        workspaceId,
        userId: targetUserId,
      });
    }

    return { movedFromOrganizationAdmin };
  });

  const [org] = await db
    .select({ name: organization.name })
    .from(organization)
    .where(eq(organization.id, workspaceRecord.organizationId))
    .limit(1);
  const organizationName = org?.name ?? "the organization";
  await createNotification({
    userId: targetUserId,
    organizationId: workspaceRecord.organizationId,
    type: "workspace_admin_assigned",
    message: result.movedFromOrganizationAdmin
      ? `Your organization role changed to member and you were assigned as a workspace admin for workspace "${workspaceRecord.name}" in "${organizationName}".`
      : `You were assigned as a workspace admin for workspace "${workspaceRecord.name}" in "${organizationName}".`,
  });

  return {
    workspace: workspaceRecord,
    targetUserId,
    movedFromOrganizationAdmin: result.movedFromOrganizationAdmin,
  };
}

export async function removeWorkspaceAdmin(
  actorUserId: string,
  workspaceId: string,
  targetUserId: string,
): Promise<WorkspaceAdminRecord> {
  const db = getDb();
  const [workspaceRecord] = await db
    .select()
    .from(workspace)
    .where(eq(workspace.id, workspaceId))
    .limit(1);
  if (!workspaceRecord) {
    throw new DomainRuleError("Workspace not found.");
  }

  const actorRole = await getOrgRole(
    actorUserId,
    workspaceRecord.organizationId,
  );
  if (!actorRole) {
    throw new AuthorizationError("You don't have access to this workspace.");
  }

  const isSelf = actorUserId === targetUserId;
  if (!canRemoveWorkspaceAdmin(actorRole, isSelf)) {
    throw new AuthorizationError(
      "You don't have permission to remove this workspace admin assignment.",
    );
  }

  const [deleted] = await db
    .delete(workspaceAdmin)
    .where(
      and(
        eq(workspaceAdmin.workspaceId, workspaceId),
        eq(workspaceAdmin.userId, targetUserId),
      ),
    )
    .returning();

  if (!deleted) {
    throw new DomainRuleError("Workspace admin assignment not found.");
  }

  if (!isSelf) {
    const [org] = await db
      .select({ name: organization.name })
      .from(organization)
      .where(eq(organization.id, workspaceRecord.organizationId))
      .limit(1);
    await createNotification({
      userId: targetUserId,
      organizationId: workspaceRecord.organizationId,
      type: "workspace_admin_removed",
      message: `Your workspace admin assignment for workspace "${workspaceRecord.name}" in "${org?.name ?? "the organization"}" was removed.`,
    });
  }

  return deleted;
}
