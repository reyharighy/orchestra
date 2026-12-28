import { and, asc, eq, inArray, or } from "drizzle-orm";

import {
  type PendingInvitationDetail,
  getPendingInvitations,
} from "@/lib/auth/invitations";
import {
  type OrganizationMemberDetail,
  type OwnershipTransferDetail,
  getOrganizationMembers,
  listIncomingOwnershipTransfers,
  listOutgoingOwnershipTransfers,
} from "@/lib/auth/membership";
import {
  type NotificationRecord,
  getUnreadNotifications,
} from "@/lib/auth/notifications";
import {
  canDeleteOrganization,
  canManageTeamsInOrganization,
  getPrimaryOrgRole,
  isOrgManagerRole,
  isOrgOwner,
  parseGrantRole,
  type GrantRole,
  type OrgRole,
} from "@/lib/auth/permissions";
import { getDb } from "@/lib/db";
import {
  type OrganizationRecord,
  type ProjectRecord,
  type TeamRecord,
  type WorkspaceAdminDetail,
  type WorkspaceRecord,
  getWorkspaceAdminWorkspaceIds,
} from "@/lib/auth/authorization";
import {
  accessGrant,
  member,
  organization,
  project,
  team,
  user,
  workspace,
  workspaceAdmin,
} from "@/lib/db/schema";

export type UserOrganizationSummary = {
  organization: OrganizationRecord;
  role: OrgRole;
};

export type DashboardGrantEntry = {
  id: string;
  teamId: string;
  teamName: string;
  role: GrantRole;
  scopeType: "workspace" | "project";
  scopeId: string;
};

export type DashboardProjectEntry = {
  project: ProjectRecord;
  grants: DashboardGrantEntry[];
};

export type DashboardWorkspaceEntry = {
  workspace: WorkspaceRecord;
  isWorkspaceAdmin: boolean;
  workspaceAdmins: WorkspaceAdminDetail[];
  projects: DashboardProjectEntry[];
  grants: DashboardGrantEntry[];
};

export type ActiveOrganizationDashboard = {
  organization: OrganizationRecord;
  role: OrgRole;
  canManageOrganization: boolean;
  canDeleteOrganization: boolean;
  canManageTeams: boolean;
  isOrganizationOwner: boolean;
  members: OrganizationMemberDetail[];
  invitations: PendingInvitationDetail[];
  incomingTransfers: OwnershipTransferDetail[];
  organizationTransfers: OwnershipTransferDetail[];
  workspaces: DashboardWorkspaceEntry[];
  teams: TeamRecord[];
};

export type DashboardData = {
  organizations: UserOrganizationSummary[];
  activeOrganizationId: string | null;
  active: ActiveOrganizationDashboard | null;
  notifications: NotificationRecord[];
};

export async function getUserOrganizations(
  userId: string,
): Promise<UserOrganizationSummary[]> {
  const db = getDb();
  const rows = await db
    .select({
      organization,
      role: member.role,
    })
    .from(member)
    .innerJoin(organization, eq(member.organizationId, organization.id))
    .where(eq(member.userId, userId))
    .orderBy(asc(organization.createdAt));

  const summaries: UserOrganizationSummary[] = [];
  for (const row of rows) {
    const role = getPrimaryOrgRole(row.role);
    if (!role) continue;
    summaries.push({ organization: row.organization, role });
  }
  return summaries;
}

export async function getDashboardData(input: {
  userId: string;
  activeOrganizationIdFromSession: string | null;
}): Promise<DashboardData> {
  const organizations = await getUserOrganizations(input.userId);
  const notifications = await getUnreadNotifications(input.userId);

  if (organizations.length === 0) {
    return {
      organizations: [],
      activeOrganizationId: null,
      active: null,
      notifications,
    };
  }

  const matched = organizations.find(
    (entry) => entry.organization.id === input.activeOrganizationIdFromSession,
  );
  const activeSummary = matched ?? organizations[0];
  const activeOrganizationId = activeSummary.organization.id;

  const role = activeSummary.role;
  const canManageOrganization = isOrgManagerRole(role);
  const isOrganizationOwner = isOrgOwner(role);
  const assignedWorkspaceIds = canManageOrganization
    ? null
    : await getWorkspaceAdminWorkspaceIds(input.userId, activeOrganizationId);
  const canManageTeams = canManageTeamsInOrganization(
    role,
    (assignedWorkspaceIds?.length ?? 0) > 0,
  );

  const db = getDb();
  const [
    members,
    invitations,
    incomingTransfers,
    organizationTransfers,
    teams,
    workspaceRows,
  ] = await Promise.all([
    canManageOrganization
      ? getOrganizationMembers(input.userId, activeOrganizationId)
      : Promise.resolve<OrganizationMemberDetail[]>([]),
    canManageOrganization
      ? getPendingInvitations(input.userId, activeOrganizationId)
      : Promise.resolve<PendingInvitationDetail[]>([]),
    listIncomingOwnershipTransfers(input.userId, activeOrganizationId),
    isOrganizationOwner
      ? listOutgoingOwnershipTransfers(input.userId, activeOrganizationId)
      : Promise.resolve<OwnershipTransferDetail[]>([]),
    canManageTeams
      ? db
          .select()
          .from(team)
          .where(eq(team.organizationId, activeOrganizationId))
          .orderBy(asc(team.name))
      : Promise.resolve<TeamRecord[]>([]),
    canManageOrganization
      ? db
          .select()
          .from(workspace)
          .where(eq(workspace.organizationId, activeOrganizationId))
          .orderBy(asc(workspace.createdAt), asc(workspace.name))
      : assignedWorkspaceIds && assignedWorkspaceIds.length > 0
        ? db
            .select()
            .from(workspace)
            .where(
              and(
                eq(workspace.organizationId, activeOrganizationId),
                inArray(workspace.id, assignedWorkspaceIds),
              ),
            )
            .orderBy(asc(workspace.createdAt), asc(workspace.name))
        : Promise.resolve<WorkspaceRecord[]>([]),
  ]);

  const visibleWorkspaceIds = workspaceRows.map((row) => row.id);
  const assignedWorkspaceIdSet = new Set(assignedWorkspaceIds ?? []);

  const [workspaceAdminRows, projectRows] = await Promise.all([
    visibleWorkspaceIds.length > 0
      ? db
          .select({
            id: workspaceAdmin.id,
            workspaceId: workspaceAdmin.workspaceId,
            userId: workspaceAdmin.userId,
            name: user.name,
            email: user.email,
          })
          .from(workspaceAdmin)
          .innerJoin(user, eq(workspaceAdmin.userId, user.id))
          .where(inArray(workspaceAdmin.workspaceId, visibleWorkspaceIds))
          .orderBy(asc(workspaceAdmin.createdAt))
      : Promise.resolve<Array<WorkspaceAdminDetail & { workspaceId: string }>>(
          [],
        ),
    visibleWorkspaceIds.length > 0
      ? db
          .select()
          .from(project)
          .where(inArray(project.workspaceId, visibleWorkspaceIds))
          .orderBy(asc(project.createdAt), asc(project.name))
      : Promise.resolve<ProjectRecord[]>([]),
  ]);

  const visibleProjectIds = projectRows.map((row) => row.id);

  type GrantRow = {
    id: string;
    teamId: string;
    teamName: string;
    role: string;
    scopeType: "workspace" | "project";
    scopeId: string;
  };
  let grantRows: GrantRow[] = [];
  if (visibleWorkspaceIds.length > 0) {
    const scopeConditions = [
      and(
        eq(accessGrant.scopeType, "workspace"),
        inArray(accessGrant.scopeId, visibleWorkspaceIds),
      ),
    ];
    if (visibleProjectIds.length > 0) {
      scopeConditions.push(
        and(
          eq(accessGrant.scopeType, "project"),
          inArray(accessGrant.scopeId, visibleProjectIds),
        ),
      );
    }
    grantRows = await db
      .select({
        id: accessGrant.id,
        teamId: accessGrant.teamId,
        teamName: team.name,
        role: accessGrant.role,
        scopeType: accessGrant.scopeType,
        scopeId: accessGrant.scopeId,
      })
      .from(accessGrant)
      .innerJoin(team, eq(accessGrant.teamId, team.id))
      .where(
        and(
          eq(accessGrant.organizationId, activeOrganizationId),
          or(...scopeConditions),
        ),
      )
      .orderBy(asc(team.name));
  }

  const workspaceGrants = new Map<string, DashboardGrantEntry[]>();
  const projectGrants = new Map<string, DashboardGrantEntry[]>();

  for (const row of grantRows) {
    const grantRole = parseGrantRole(row.role);
    if (!grantRole) continue;
    const entry: DashboardGrantEntry = {
      id: row.id,
      teamId: row.teamId,
      teamName: row.teamName,
      role: grantRole,
      scopeType: row.scopeType,
      scopeId: row.scopeId,
    };
    if (row.scopeType === "workspace") {
      const list = workspaceGrants.get(row.scopeId) ?? [];
      list.push(entry);
      workspaceGrants.set(row.scopeId, list);
    } else {
      const list = projectGrants.get(row.scopeId) ?? [];
      list.push(entry);
      projectGrants.set(row.scopeId, list);
    }
  }

  const projectsByWorkspace = new Map<string, DashboardProjectEntry[]>();
  for (const projectRecord of projectRows) {
    const list = projectsByWorkspace.get(projectRecord.workspaceId) ?? [];
    list.push({
      project: projectRecord,
      grants: projectGrants.get(projectRecord.id) ?? [],
    });
    projectsByWorkspace.set(projectRecord.workspaceId, list);
  }

  const adminsByWorkspace = new Map<string, WorkspaceAdminDetail[]>();
  for (const row of workspaceAdminRows) {
    const { workspaceId, ...admin } = row;
    const list = adminsByWorkspace.get(workspaceId) ?? [];
    list.push(admin);
    adminsByWorkspace.set(workspaceId, list);
  }

  const workspaces: DashboardWorkspaceEntry[] = workspaceRows.map(
    (workspaceRecord) => ({
      workspace: workspaceRecord,
      isWorkspaceAdmin: assignedWorkspaceIdSet.has(workspaceRecord.id),
      workspaceAdmins: adminsByWorkspace.get(workspaceRecord.id) ?? [],
      projects: projectsByWorkspace.get(workspaceRecord.id) ?? [],
      grants: workspaceGrants.get(workspaceRecord.id) ?? [],
    }),
  );

  return {
    organizations,
    activeOrganizationId,
    notifications,
    active: {
      organization: activeSummary.organization,
      role,
      canManageOrganization,
      canDeleteOrganization: canDeleteOrganization(role),
      canManageTeams,
      isOrganizationOwner,
      members,
      invitations,
      incomingTransfers,
      organizationTransfers,
      workspaces,
      teams,
    },
  };
}
