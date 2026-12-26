import { and, asc, eq, inArray, or, sql } from "drizzle-orm";

import {
  buildPersonalOrganizationName,
  getPersonalOrganizationDisplayName,
  isPersonalOrganizationMetadata,
} from "@/lib/auth/organization-naming";
import {
  canCreateWorkspace,
  canWorkspace,
  getEffectiveProjectRole,
  getEffectiveWorkspaceRole,
  highestScopeRole,
  isOrgManagerRole,
  parseScopeRole,
  type ScopeRole,
} from "@/lib/auth/permissions";
import { getDb } from "@/lib/db";
import {
  accessGrant,
  member,
  organization,
  project,
  teamMember,
  workspace,
} from "@/lib/db/schema";
import { isUniqueViolation } from "@/lib/db/errors";
import { slugify, validateEntityName } from "@/lib/entities";

export type OrganizationRecord = typeof organization.$inferSelect;
export type WorkspaceRecord = typeof workspace.$inferSelect;
export type ProjectRecord = typeof project.$inferSelect;
export type AccessGrantRecord = typeof accessGrant.$inferSelect;

export class AuthorizationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthorizationError";
  }
}

export class NameConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NameConflictError";
  }
}

export type DashboardProject = {
  project: ProjectRecord;
  role: ScopeRole | null;
};

export type DashboardWorkspace = {
  workspace: WorkspaceRecord;
  role: ScopeRole | null;
  projects: DashboardProject[];
};

export type DashboardOrganization = {
  organization: OrganizationRecord;
  role: string;
  workspaces: DashboardWorkspace[];
};

export type WorkspaceAccess = {
  workspace: WorkspaceRecord;
  orgRole: string;
  role: ScopeRole | null;
};

export type ProjectAccess = {
  project: ProjectRecord;
  workspace: WorkspaceRecord;
  orgRole: string;
  workspaceRole: ScopeRole | null;
  role: ScopeRole | null;
};

async function getOrgRole(
  userId: string,
  organizationId: string,
): Promise<string | null> {
  const db = getDb();
  const [row] = await db
    .select({ role: member.role })
    .from(member)
    .where(
      and(eq(member.userId, userId), eq(member.organizationId, organizationId)),
    )
    .limit(1);

  return row?.role ?? null;
}

async function getTeamIdsForUser(userId: string): Promise<string[]> {
  const db = getDb();
  const rows = await db
    .select({ teamId: teamMember.teamId })
    .from(teamMember)
    .where(eq(teamMember.userId, userId));

  return rows.map((row) => row.teamId);
}

async function getScopeGrantRoles(
  userId: string,
  organizationId: string,
  scopeType: "workspace" | "project",
  scopeId: string,
): Promise<ScopeRole[]> {
  const db = getDb();
  const teamIds = await getTeamIdsForUser(userId);

  const subjectConditions = [
    and(eq(accessGrant.subjectType, "user"), eq(accessGrant.subjectId, userId)),
  ];

  if (teamIds.length > 0) {
    subjectConditions.push(
      and(
        eq(accessGrant.subjectType, "team"),
        inArray(accessGrant.subjectId, teamIds),
      ),
    );
  }

  const rows = await db
    .select({ role: accessGrant.role })
    .from(accessGrant)
    .where(
      and(
        eq(accessGrant.organizationId, organizationId),
        eq(accessGrant.scopeType, scopeType),
        eq(accessGrant.scopeId, scopeId),
        or(...subjectConditions),
      ),
    );

  return rows
    .map((row) => parseScopeRole(row.role))
    .filter((role): role is ScopeRole => role !== null);
}

export async function ensurePersonalOrganization(user: {
  id: string;
  name: string;
  email: string;
}): Promise<OrganizationRecord> {
  const db = getDb();

  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`personal-organization:${user.id}`}))`,
    );

    const [existing] = await tx
      .select({ organization })
      .from(member)
      .innerJoin(organization, eq(member.organizationId, organization.id))
      .where(eq(member.userId, user.id))
      .orderBy(asc(member.createdAt))
      .limit(1);

    if (existing) {
      if (isPersonalOrganizationMetadata(existing.organization.metadata)) {
        const desiredName = buildPersonalOrganizationName(user);
        if (existing.organization.name !== desiredName) {
          const [updated] = await tx
            .update(organization)
            .set({ name: desiredName })
            .where(eq(organization.id, existing.organization.id))
            .returning();
          return updated ?? existing.organization;
        }
      }
      return existing.organization;
    }

    const now = new Date();
    const displayName = getPersonalOrganizationDisplayName(user);
    const base =
      slugify(displayName) ||
      slugify(user.email.split("@")[0] ?? "") ||
      "personal";
    const idSuffix =
      slugify(user.id).slice(0, 8) || crypto.randomUUID().slice(0, 8);
    const id = crypto.randomUUID();
    const record: OrganizationRecord = {
      id,
      name: buildPersonalOrganizationName(user),
      slug: `${base.slice(0, 36)}-${idSuffix}`,
      logo: null,
      createdAt: now,
      metadata: JSON.stringify({ personal: true }),
    };

    await tx.insert(organization).values(record);
    await tx.insert(member).values({
      id: crypto.randomUUID(),
      organizationId: id,
      userId: user.id,
      role: "owner",
      createdAt: now,
    });

    return record;
  });
}

export async function getWorkspaceAccess(
  userId: string,
  workspaceId: string,
): Promise<WorkspaceAccess | null> {
  const db = getDb();
  const [workspaceRecord] = await db
    .select()
    .from(workspace)
    .where(eq(workspace.id, workspaceId))
    .limit(1);

  if (!workspaceRecord) return null;

  const orgRole = await getOrgRole(userId, workspaceRecord.organizationId);
  if (!orgRole) return null;

  const grantRoles = isOrgManagerRole(orgRole)
    ? []
    : await getScopeGrantRoles(
        userId,
        workspaceRecord.organizationId,
        "workspace",
        workspaceRecord.id,
      );

  return {
    workspace: workspaceRecord,
    orgRole,
    role: getEffectiveWorkspaceRole(orgRole, grantRoles),
  };
}

export async function getProjectAccess(
  userId: string,
  projectId: string,
): Promise<ProjectAccess | null> {
  const db = getDb();
  const [row] = await db
    .select({ project, workspace })
    .from(project)
    .innerJoin(workspace, eq(project.workspaceId, workspace.id))
    .where(eq(project.id, projectId))
    .limit(1);

  if (!row) return null;

  const orgRole = await getOrgRole(userId, row.workspace.organizationId);
  if (!orgRole) return null;

  if (isOrgManagerRole(orgRole)) {
    return {
      ...row,
      orgRole,
      workspaceRole: "admin",
      role: "admin",
    };
  }

  const [workspaceGrantRoles, projectGrantRoles] = await Promise.all([
    getScopeGrantRoles(
      userId,
      row.workspace.organizationId,
      "workspace",
      row.workspace.id,
    ),
    getScopeGrantRoles(
      userId,
      row.workspace.organizationId,
      "project",
      row.project.id,
    ),
  ]);

  return {
    ...row,
    orgRole,
    workspaceRole: highestScopeRole(workspaceGrantRoles),
    role: getEffectiveProjectRole(
      orgRole,
      workspaceGrantRoles,
      projectGrantRoles,
    ),
  };
}

export async function createWorkspaceForUser(
  userId: string,
  organizationId: string,
  rawName: unknown,
): Promise<WorkspaceRecord> {
  const { name, slug } = validateEntityName(rawName);
  const orgRole = await getOrgRole(userId, organizationId);

  if (!orgRole) {
    throw new AuthorizationError("You are not a member of this organization.");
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
        slug,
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

export async function createProjectForUser(
  userId: string,
  workspaceId: string,
  rawName: unknown,
): Promise<ProjectRecord> {
  const { name, slug } = validateEntityName(rawName);
  const access = await getWorkspaceAccess(userId, workspaceId);

  if (!access) {
    throw new AuthorizationError("You do not have access to this workspace.");
  }

  if (!canWorkspace(access.role, "create_project")) {
    throw new AuthorizationError(
      "You do not have permission to create projects in this workspace.",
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
        slug,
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

type GrantWithOrg = {
  organizationId: string;
  scopeId: string;
  role: ScopeRole;
};

function collectGrantRoles(
  map: Map<string, Array<{ organizationId: string; role: ScopeRole }>>,
  grant: GrantWithOrg,
) {
  const existing = map.get(grant.scopeId) ?? [];
  existing.push({ organizationId: grant.organizationId, role: grant.role });
  map.set(grant.scopeId, existing);
}

function grantRolesFor(
  map: Map<string, Array<{ organizationId: string; role: ScopeRole }>>,
  scopeId: string,
  organizationId: string,
): ScopeRole[] {
  return (map.get(scopeId) ?? [])
    .filter((entry) => entry.organizationId === organizationId)
    .map((entry) => entry.role);
}

export async function getDashboardOrganizations(
  userId: string,
): Promise<DashboardOrganization[]> {
  const db = getDb();
  const memberships = await db
    .select({ organization, role: member.role })
    .from(member)
    .innerJoin(organization, eq(member.organizationId, organization.id))
    .where(eq(member.userId, userId))
    .orderBy(asc(organization.createdAt));

  if (memberships.length === 0) return [];

  const organizationIds = memberships.map((row) => row.organization.id);
  const workspaceRows = await db
    .select()
    .from(workspace)
    .where(inArray(workspace.organizationId, organizationIds))
    .orderBy(asc(workspace.createdAt), asc(workspace.name));

  const workspaceIds = workspaceRows.map((row) => row.id);
  const projectRows =
    workspaceIds.length > 0
      ? await db
          .select()
          .from(project)
          .where(inArray(project.workspaceId, workspaceIds))
          .orderBy(asc(project.createdAt), asc(project.name))
      : [];

  const teamIds = await getTeamIdsForUser(userId);
  const subjectConditions = [
    and(eq(accessGrant.subjectType, "user"), eq(accessGrant.subjectId, userId)),
  ];

  if (teamIds.length > 0) {
    subjectConditions.push(
      and(
        eq(accessGrant.subjectType, "team"),
        inArray(accessGrant.subjectId, teamIds),
      ),
    );
  }

  const grantRows = await db
    .select({
      organizationId: accessGrant.organizationId,
      scopeType: accessGrant.scopeType,
      scopeId: accessGrant.scopeId,
      role: accessGrant.role,
    })
    .from(accessGrant)
    .where(
      and(
        inArray(accessGrant.organizationId, organizationIds),
        or(...subjectConditions),
      ),
    );

  const workspaceGrants = new Map<
    string,
    Array<{ organizationId: string; role: ScopeRole }>
  >();
  const projectGrants = new Map<
    string,
    Array<{ organizationId: string; role: ScopeRole }>
  >();

  for (const grant of grantRows) {
    const role = parseScopeRole(grant.role);
    if (!role) continue;

    const entry: GrantWithOrg = {
      organizationId: grant.organizationId,
      scopeId: grant.scopeId,
      role,
    };

    if (grant.scopeType === "workspace") {
      collectGrantRoles(workspaceGrants, entry);
    } else {
      collectGrantRoles(projectGrants, entry);
    }
  }

  return memberships.map(({ organization: org, role }) => {
    const manager = isOrgManagerRole(role);
    const orgWorkspaces = workspaceRows.filter(
      (row) => row.organizationId === org.id,
    );
    const dashboardWorkspaces: DashboardWorkspace[] = [];

    for (const workspaceRow of orgWorkspaces) {
      const workspaceProjects = projectRows.filter(
        (row) => row.workspaceId === workspaceRow.id,
      );

      if (manager) {
        dashboardWorkspaces.push({
          workspace: workspaceRow,
          role: "admin",
          projects: workspaceProjects.map((projectRow) => ({
            project: projectRow,
            role: "admin" as const,
          })),
        });
        continue;
      }

      const workspaceGrantRoles = grantRolesFor(
        workspaceGrants,
        workspaceRow.id,
        org.id,
      );
      const workspaceRole = getEffectiveWorkspaceRole(
        role,
        workspaceGrantRoles,
      );

      const dashboardProjects: DashboardProject[] = [];
      for (const projectRow of workspaceProjects) {
        const projectRole = getEffectiveProjectRole(
          role,
          workspaceGrantRoles,
          grantRolesFor(projectGrants, projectRow.id, org.id),
        );

        if (projectRole) {
          dashboardProjects.push({ project: projectRow, role: projectRole });
        }
      }

      if (workspaceRole || dashboardProjects.length > 0) {
        dashboardWorkspaces.push({
          workspace: workspaceRow,
          role: workspaceRole,
          projects: dashboardProjects,
        });
      }
    }

    return {
      organization: org,
      role,
      workspaces: dashboardWorkspaces,
    };
  });
}
