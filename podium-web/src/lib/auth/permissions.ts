export const ORG_ROLES = ["owner", "admin", "member"] as const;
export type OrgRole = (typeof ORG_ROLES)[number];

export const GRANT_ROLES = ["editor", "viewer"] as const;
export type GrantRole = (typeof GRANT_ROLES)[number];

export const WORKSPACE_ACTIONS = [
  "read",
  "update",
  "delete",
  "create_project",
  "manage_access",
] as const;
export type WorkspaceAction = (typeof WORKSPACE_ACTIONS)[number];

export const PROJECT_ACTIONS = [
  "read",
  "update",
  "delete",
  "manage_access",
] as const;
export type ProjectAction = (typeof PROJECT_ACTIONS)[number];

const ORG_ROLE_RANK: Record<OrgRole, number> = {
  owner: 3,
  admin: 2,
  member: 1,
};

const GRANT_ROLE_RANK: Record<GrantRole, number> = {
  editor: 2,
  viewer: 1,
};

function isOrgRole(value: string): value is OrgRole {
  return (ORG_ROLES as readonly string[]).includes(value);
}

export function parseOrgRole(role: string | null | undefined): OrgRole | null {
  if (!role) return null;
  const trimmed = role.trim();
  return isOrgRole(trimmed) ? trimmed : null;
}

export function parseOrgRoles(role: string | null | undefined): OrgRole[] {
  if (!role) return [];
  const parsed: OrgRole[] = [];
  for (const part of role.split(",")) {
    const candidate = part.trim();
    if (isOrgRole(candidate) && !parsed.includes(candidate)) {
      parsed.push(candidate);
    }
  }
  return parsed;
}

export function getPrimaryOrgRole(
  role: string | null | undefined,
): OrgRole | null {
  const roles = parseOrgRoles(role);
  let primary: OrgRole | null = null;
  for (const candidate of roles) {
    if (!primary || ORG_ROLE_RANK[candidate] > ORG_ROLE_RANK[primary]) {
      primary = candidate;
    }
  }
  return primary;
}

export function isOrgOwner(role: string | null | undefined): boolean {
  return getPrimaryOrgRole(role) === "owner";
}

export function isOrgManagerRole(role: string | null | undefined): boolean {
  const primary = getPrimaryOrgRole(role);
  return primary === "owner" || primary === "admin";
}

export function canCreateWorkspace(
  orgRole: string | null | undefined,
): boolean {
  return isOrgManagerRole(orgRole);
}

export function canManageOrganizationInvitations(
  orgRole: string | null | undefined,
): boolean {
  return isOrgManagerRole(orgRole);
}

export function canManageOrganizationMembers(
  orgRole: string | null | undefined,
): boolean {
  return isOrgManagerRole(orgRole);
}

export function canManageOrganizationAdmins(
  orgRole: string | null | undefined,
): boolean {
  return isOrgOwner(orgRole);
}

export function canDeleteOrganization(
  orgRole: string | null | undefined,
): boolean {
  return isOrgOwner(orgRole);
}

export function canAssignWorkspaceAdmins(
  orgRole: string | null | undefined,
): boolean {
  return isOrgManagerRole(orgRole);
}

export function canRemoveWorkspaceAdmin(
  actorOrgRole: string | null | undefined,
  isSelf: boolean,
): boolean {
  return isSelf || isOrgManagerRole(actorOrgRole);
}

export function canAdministerWorkspace(
  orgRole: string | null | undefined,
  isWorkspaceAdmin: boolean,
): boolean {
  return isOrgManagerRole(orgRole) || isWorkspaceAdmin;
}

export function canAdministerProject(
  orgRole: string | null | undefined,
  isWorkspaceAdmin: boolean,
): boolean {
  return isOrgManagerRole(orgRole) || isWorkspaceAdmin;
}

export function canManageTeamsInOrganization(
  orgRole: string | null | undefined,
  hasAnyWorkspaceAdminAssignment: boolean,
): boolean {
  return isOrgManagerRole(orgRole) || hasAnyWorkspaceAdminAssignment;
}

export function parseGrantRole(
  value: string | null | undefined,
): GrantRole | null {
  if (!value) return null;
  return (GRANT_ROLES as readonly string[]).includes(value)
    ? (value as GrantRole)
    : null;
}

export function highestGrantRole(
  roles: readonly (GrantRole | null | undefined)[],
): GrantRole | null {
  let highest: GrantRole | null = null;
  for (const role of roles) {
    if (!role) continue;
    if (!highest || GRANT_ROLE_RANK[role] > GRANT_ROLE_RANK[highest]) {
      highest = role;
    }
  }
  return highest;
}

export function getEffectiveWorkspaceGrantRole(
  workspaceGrantRoles: readonly (GrantRole | null | undefined)[],
): GrantRole | null {
  return highestGrantRole(workspaceGrantRoles);
}

export function getEffectiveProjectGrantRole(
  workspaceGrantRoles: readonly (GrantRole | null | undefined)[],
  projectGrantRoles: readonly (GrantRole | null | undefined)[],
): GrantRole | null {
  return highestGrantRole([...workspaceGrantRoles, ...projectGrantRoles]);
}

export type ProjectGrantSource =
  "workspace" | "project" | "workspace_and_project";

export type ProjectGrantAccessSummary = {
  role: GrantRole;
  source: ProjectGrantSource;
  projectGrantHasNoEffect: boolean;
};

export function getProjectGrantAccessSummary(
  workspaceRole: GrantRole | null,
  projectRole: GrantRole | null,
): ProjectGrantAccessSummary | null {
  if (!workspaceRole && !projectRole) return null;
  if (workspaceRole && projectRole) {
    const role = highestGrantRole([workspaceRole, projectRole]) as GrantRole;
    return {
      role,
      source: "workspace_and_project",
      projectGrantHasNoEffect: role === workspaceRole,
    };
  }
  if (workspaceRole) {
    return {
      role: workspaceRole,
      source: "workspace",
      projectGrantHasNoEffect: false,
    };
  }
  return {
    role: projectRole as GrantRole,
    source: "project",
    projectGrantHasNoEffect: false,
  };
}

const HUMAN_WORKSPACE_ACTIONS: Record<
  "admin" | "none",
  readonly WorkspaceAction[]
> = {
  admin: ["read", "update", "delete", "create_project", "manage_access"],
  none: [],
};

const HUMAN_PROJECT_ACTIONS: Record<
  "admin" | "none",
  readonly ProjectAction[]
> = {
  admin: ["read", "update", "delete", "manage_access"],
  none: [],
};

export function getHumanWorkspaceRole(
  orgRole: string | null | undefined,
  isWorkspaceAdmin: boolean,
): "admin" | "none" {
  return canAdministerWorkspace(orgRole, isWorkspaceAdmin) ? "admin" : "none";
}

export function getHumanProjectRole(
  orgRole: string | null | undefined,
  isWorkspaceAdmin: boolean,
): "admin" | "none" {
  return canAdministerProject(orgRole, isWorkspaceAdmin) ? "admin" : "none";
}

export function canWorkspace(
  role: "admin" | "none" | null | undefined,
  action: WorkspaceAction,
): boolean {
  if (role !== "admin") return false;
  return HUMAN_WORKSPACE_ACTIONS[role].includes(action);
}

export function canProject(
  role: "admin" | "none" | null | undefined,
  action: ProjectAction,
): boolean {
  if (role !== "admin") return false;
  return HUMAN_PROJECT_ACTIONS[role].includes(action);
}
