export const ORG_ROLES = ["owner", "admin", "member"] as const;
export type OrgRole = (typeof ORG_ROLES)[number];

export const SCOPE_ROLES = ["admin", "editor", "viewer"] as const;
export type ScopeRole = (typeof SCOPE_ROLES)[number];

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

const ROLE_RANK: Record<ScopeRole, number> = {
  viewer: 1,
  editor: 2,
  admin: 3,
};

const WORKSPACE_PERMISSIONS: Record<ScopeRole, readonly WorkspaceAction[]> = {
  admin: ["read", "update", "delete", "create_project", "manage_access"],
  editor: ["read", "create_project"],
  viewer: ["read"],
};

const PROJECT_PERMISSIONS: Record<ScopeRole, readonly ProjectAction[]> = {
  admin: ["read", "update", "delete", "manage_access"],
  editor: ["read", "update"],
  viewer: ["read"],
};

export function parseOrgRoles(role: string | null | undefined): OrgRole[] {
  if (!role) return [];
  return role
    .split(",")
    .map((part) => part.trim())
    .filter((part): part is OrgRole =>
      (ORG_ROLES as readonly string[]).includes(part),
    );
}

export function isOrgManagerRole(role: string | null | undefined): boolean {
  return parseOrgRoles(role).some(
    (parsed) => parsed === "owner" || parsed === "admin",
  );
}

export function getPrimaryOrgRole(
  role: string | null | undefined,
): OrgRole | null {
  const roles = parseOrgRoles(role);
  if (roles.includes("owner")) return "owner";
  if (roles.includes("admin")) return "admin";
  if (roles.includes("member")) return "member";
  return null;
}

export function canCreateWorkspace(
  orgRole: string | null | undefined,
): boolean {
  return isOrgManagerRole(orgRole);
}

export function parseScopeRole(
  value: string | null | undefined,
): ScopeRole | null {
  if (!value) return null;
  return (SCOPE_ROLES as readonly string[]).includes(value)
    ? (value as ScopeRole)
    : null;
}

export function highestScopeRole(
  roles: readonly (ScopeRole | null | undefined)[],
): ScopeRole | null {
  let highest: ScopeRole | null = null;
  for (const role of roles) {
    if (!role) continue;
    if (!highest || ROLE_RANK[role] > ROLE_RANK[highest]) {
      highest = role;
    }
  }
  return highest;
}

export function getEffectiveWorkspaceRole(
  orgRole: string | null | undefined,
  grantRoles: readonly (ScopeRole | null | undefined)[],
): ScopeRole | null {
  if (isOrgManagerRole(orgRole)) return "admin";
  return highestScopeRole(grantRoles);
}

export function getEffectiveProjectRole(
  orgRole: string | null | undefined,
  workspaceGrantRoles: readonly (ScopeRole | null | undefined)[],
  projectGrantRoles: readonly (ScopeRole | null | undefined)[],
): ScopeRole | null {
  if (isOrgManagerRole(orgRole)) return "admin";
  return highestScopeRole([...workspaceGrantRoles, ...projectGrantRoles]);
}

export function canWorkspace(
  role: ScopeRole | null | undefined,
  action: WorkspaceAction,
): boolean {
  if (!role) return false;
  return WORKSPACE_PERMISSIONS[role].includes(action);
}

export function canProject(
  role: ScopeRole | null | undefined,
  action: ProjectAction,
): boolean {
  if (!role) return false;
  return PROJECT_PERMISSIONS[role].includes(action);
}
