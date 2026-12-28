import { and, asc, eq, inArray, or } from "drizzle-orm";

import {
  type OrganizationRecord,
  type ProjectRecord,
  type TeamRecord,
  type WorkspaceAdminDetail,
  type WorkspaceRecord,
  getOrgRole,
  getProjectAccess,
  getWorkspaceAccess,
  listWorkspaceAdmins,
} from "@/lib/auth/authorization";
import type {
  DashboardGrantEntry,
  DashboardProjectEntry,
} from "@/lib/auth/dashboard";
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
  canDeleteOrganization,
  canManageTeamsInOrganization,
  isOrgManagerRole,
  isOrgOwner,
  parseGrantRole,
  type OrgRole,
} from "@/lib/auth/permissions";
import { getDb } from "@/lib/db";
import { accessGrant, organization, project, team } from "@/lib/db/schema";

export type OrganizationSettingsData = {
  organization: OrganizationRecord;
  role: OrgRole;
  canManageOrganization: boolean;
  canDeleteOrganization: boolean;
  isOrganizationOwner: boolean;
  members: OrganizationMemberDetail[];
  invitations: PendingInvitationDetail[];
  incomingTransfers: OwnershipTransferDetail[];
  organizationTransfers: OwnershipTransferDetail[];
};

export type WorkspaceDetailData = {
  organization: OrganizationRecord;
  role: OrgRole;
  isOrganizationOwner: boolean;
  canManageOrganization: boolean;
  canManageTeams: boolean;
  members: OrganizationMemberDetail[];
  teams: TeamRecord[];
  workspace: WorkspaceRecord;
  isWorkspaceAdmin: boolean;
  workspaceAdmins: WorkspaceAdminDetail[];
  grants: DashboardGrantEntry[];
  projects: DashboardProjectEntry[];
};

export type ProjectDetailData = {
  organization: OrganizationRecord;
  workspace: WorkspaceRecord;
  project: ProjectRecord;
  workspaceGrants: DashboardGrantEntry[];
  projectGrants: DashboardGrantEntry[];
  teams: TeamRecord[];
};

async function loadScopeGrants(
  organizationId: string,
  workspaceId: string,
  projectIds?: string[],
): Promise<{
  workspaceGrants: DashboardGrantEntry[];
  projectGrantsByProject: Map<string, DashboardGrantEntry[]>;
}> {
  const db = getDb();
  const workspaceScope = and(
    eq(accessGrant.scopeType, "workspace"),
    eq(accessGrant.scopeId, workspaceId),
  );
  const projectScope = projectIds
    ? and(
        eq(accessGrant.scopeType, "project"),
        inArray(accessGrant.scopeId, projectIds),
      )
    : and(
        eq(accessGrant.scopeType, "project"),
        inArray(
          accessGrant.scopeId,
          db
            .select({ id: project.id })
            .from(project)
            .where(eq(project.workspaceId, workspaceId)),
        ),
      );
  const scopeCondition = or(workspaceScope, projectScope);

  const rows = await db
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
    .where(and(eq(accessGrant.organizationId, organizationId), scopeCondition))
    .orderBy(asc(team.name));

  const workspaceGrants: DashboardGrantEntry[] = [];
  const projectGrantsByProject = new Map<string, DashboardGrantEntry[]>();

  for (const row of rows) {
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
      workspaceGrants.push(entry);
    } else {
      const existing = projectGrantsByProject.get(row.scopeId) ?? [];
      existing.push(entry);
      projectGrantsByProject.set(row.scopeId, existing);
    }
  }

  return { workspaceGrants, projectGrantsByProject };
}

export async function getOrganizationSettingsData(
  userId: string,
  organizationId: string,
): Promise<OrganizationSettingsData | null> {
  const db = getDb();
  const [[org], role] = await Promise.all([
    db
      .select()
      .from(organization)
      .where(eq(organization.id, organizationId))
      .limit(1),
    getOrgRole(userId, organizationId),
  ]);
  if (!org || !role || !isOrgManagerRole(role)) return null;

  const isOrganizationOwner = isOrgOwner(role);
  const [members, invitations, incomingTransfers, organizationTransfers] =
    await Promise.all([
      getOrganizationMembers(userId, organizationId),
      getPendingInvitations(userId, organizationId),
      listIncomingOwnershipTransfers(userId, organizationId),
      isOrganizationOwner
        ? listOutgoingOwnershipTransfers(userId, organizationId)
        : Promise.resolve<OwnershipTransferDetail[]>([]),
    ]);

  return {
    organization: org,
    role,
    canManageOrganization: true,
    canDeleteOrganization: canDeleteOrganization(role),
    isOrganizationOwner,
    members,
    invitations,
    incomingTransfers,
    organizationTransfers,
  };
}

export async function getWorkspaceDetailData(
  userId: string,
  workspaceId: string,
): Promise<WorkspaceDetailData | null> {
  const access = await getWorkspaceAccess(userId, workspaceId);
  if (!access || !access.canAdminister) return null;

  const db = getDb();
  const organizationId = access.workspace.organizationId;
  const canManageOrganization = isOrgManagerRole(access.orgRole);
  const isOrganizationOwner = isOrgOwner(access.orgRole);
  const canManageTeams = canManageTeamsInOrganization(
    access.orgRole,
    access.isWorkspaceAdmin,
  );

  const [orgRows, members, teams, workspaceAdmins, projectRows, grantData] =
    await Promise.all([
      db
        .select()
        .from(organization)
        .where(eq(organization.id, organizationId))
        .limit(1),
      canManageOrganization
        ? getOrganizationMembers(userId, organizationId)
        : Promise.resolve<OrganizationMemberDetail[]>([]),
      canManageTeams
        ? db
            .select()
            .from(team)
            .where(eq(team.organizationId, organizationId))
            .orderBy(asc(team.name))
        : Promise.resolve<TeamRecord[]>([]),
      listWorkspaceAdmins(workspaceId),
      db
        .select()
        .from(project)
        .where(eq(project.workspaceId, workspaceId))
        .orderBy(asc(project.createdAt), asc(project.name)),
      loadScopeGrants(organizationId, workspaceId),
    ]);
  const [org] = orgRows;
  if (!org) return null;
  const { workspaceGrants, projectGrantsByProject } = grantData;

  return {
    organization: org,
    role: access.orgRole,
    isOrganizationOwner,
    canManageOrganization,
    canManageTeams,
    members,
    teams,
    workspace: access.workspace,
    isWorkspaceAdmin: access.isWorkspaceAdmin,
    workspaceAdmins,
    grants: workspaceGrants,
    projects: projectRows.map((projectRecord) => ({
      project: projectRecord,
      grants: projectGrantsByProject.get(projectRecord.id) ?? [],
    })),
  };
}

export async function getProjectDetailData(
  userId: string,
  projectId: string,
): Promise<ProjectDetailData | null> {
  const access = await getProjectAccess(userId, projectId);
  if (!access || !access.canAdminister) return null;

  const db = getDb();
  const organizationId = access.workspace.organizationId;
  const canManageTeams = canManageTeamsInOrganization(
    access.orgRole,
    access.isWorkspaceAdmin,
  );
  const [orgRows, teams, grantData] = await Promise.all([
    db
      .select()
      .from(organization)
      .where(eq(organization.id, organizationId))
      .limit(1),
    canManageTeams
      ? db
          .select()
          .from(team)
          .where(eq(team.organizationId, organizationId))
          .orderBy(asc(team.name))
      : Promise.resolve<TeamRecord[]>([]),
    loadScopeGrants(organizationId, access.workspace.id, [access.project.id]),
  ]);
  const [org] = orgRows;
  if (!org) return null;
  const { workspaceGrants, projectGrantsByProject } = grantData;

  return {
    organization: org,
    workspace: access.workspace,
    project: access.project,
    workspaceGrants,
    projectGrants: projectGrantsByProject.get(access.project.id) ?? [],
    teams,
  };
}
