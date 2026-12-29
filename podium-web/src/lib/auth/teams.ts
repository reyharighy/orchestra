import { asc, eq } from "drizzle-orm";

import {
  type OrganizationRecord,
  type TeamRecord,
  hasAnyWorkspaceAdminAssignment,
} from "@/lib/auth/authorization";
import { getUserOrganizations } from "@/lib/auth/dashboard";
import {
  canManageTeamsInOrganization,
  isOrgManagerRole,
} from "@/lib/auth/permissions";
import { getDb } from "@/lib/db";
import { team } from "@/lib/db/schema";

export type TeamsPageData = {
  organization: OrganizationRecord;
  teams: TeamRecord[];
};

export async function getTeamsPageData(
  userId: string,
  activeOrganizationIdFromSession: string | null,
): Promise<TeamsPageData | null> {
  const organizations = await getUserOrganizations(userId);
  if (organizations.length === 0) return null;

  const active =
    organizations.find(
      (entry) => entry.organization.id === activeOrganizationIdFromSession,
    ) ?? organizations[0];
  const organizationId = active.organization.id;
  const hasWorkspaceAdmin = isOrgManagerRole(active.role)
    ? false
    : await hasAnyWorkspaceAdminAssignment(userId, organizationId);

  if (!canManageTeamsInOrganization(active.role, hasWorkspaceAdmin)) {
    return null;
  }

  const teams = await getDb()
    .select()
    .from(team)
    .where(eq(team.organizationId, organizationId))
    .orderBy(asc(team.name));

  return { organization: active.organization, teams };
}
