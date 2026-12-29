import { hasAnyWorkspaceAdminAssignment } from "@/lib/auth/authorization";
import { getUserOrganizations } from "@/lib/auth/dashboard";
import { getUnreadNotifications } from "@/lib/auth/notifications";
import {
  canManageTeamsInOrganization,
  isOrgManagerRole,
  type OrgRole,
} from "@/lib/auth/permissions";

export type AppShellOrganization = {
  id: string;
  name: string;
  role: OrgRole;
};

export type AppShellNotification = {
  id: string;
  message: string;
  createdAt: string;
};

export type AppShellData = {
  user: { name: string; email: string };
  organizations: AppShellOrganization[];
  activeOrganizationId: string | null;
  activeRole: OrgRole | null;
  canManageOrganization: boolean;
  canManageTeams: boolean;
  notifications: AppShellNotification[];
};

type ShellSession = {
  user: { id: string; name: string; email: string };
  session: { activeOrganizationId?: string | null };
};

export async function getShellViewData(
  session: ShellSession,
): Promise<AppShellData> {
  const organizations = await getUserOrganizations(session.user.id);
  const active =
    organizations.find(
      (entry) => entry.organization.id === session.session.activeOrganizationId,
    ) ??
    organizations[0] ??
    null;
  const activeOrganizationId = active?.organization.id ?? null;
  const activeRole = active?.role ?? null;

  const [notifications, hasWorkspaceAdmin] = await Promise.all([
    getUnreadNotifications(session.user.id),
    activeOrganizationId
      ? hasAnyWorkspaceAdminAssignment(session.user.id, activeOrganizationId)
      : Promise.resolve(false),
  ]);

  return {
    user: { name: session.user.name, email: session.user.email },
    organizations: organizations.map(({ organization, role }) => ({
      id: organization.id,
      name: organization.name,
      role,
    })),
    activeOrganizationId,
    activeRole,
    canManageOrganization: activeRole ? isOrgManagerRole(activeRole) : false,
    canManageTeams: activeRole
      ? canManageTeamsInOrganization(activeRole, hasWorkspaceAdmin)
      : false,
    notifications: notifications.map((notification) => ({
      id: notification.id,
      message: notification.message,
      createdAt: notification.createdAt.toISOString(),
    })),
  };
}
