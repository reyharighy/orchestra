import { hashPassword } from "better-auth/crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import { afterAll, afterEach, describe, expect, it } from "vitest";

import { getAuth } from "../src/lib/auth";
import {
  AuthorizationError,
  DomainRuleError,
  NameConflictError,
  assignWorkspaceAdmin,
  createOrganizationForUser,
  createProjectForUser,
  createTeamForUser,
  createWorkspaceForUser,
  deleteOrganizationForUser,
  deleteProjectForUser,
  deleteTeamForUser,
  deleteWorkspaceForUser,
  getOrgRole,
  getProjectAccess,
  getTeamProjectGrantAccess,
  getTeamWorkspaceGrantAccess,
  getWorkspaceAccess,
  removeWorkspaceAdmin,
  renameProjectForUser,
  renameTeamForUser,
  renameWorkspaceForUser,
  revokeGrantForUser,
  setTeamGrantForUser,
} from "../src/lib/auth/authorization";
import {
  getDashboardData,
  getUserOrganizations,
} from "../src/lib/auth/dashboard";
import {
  getOrganizationSettingsData,
  getProjectDetailData,
  getWorkspaceDetailData,
} from "../src/lib/auth/detail-views";
import {
  acceptOwnershipTransfer,
  cancelOwnershipTransfer,
  declineOwnershipTransfer,
  demoteOrganizationAdmin,
  kickOrganizationMember,
  leaveOrganization,
  listIncomingOwnershipTransfers,
  listOutgoingOwnershipTransfers,
  promoteOrganizationAdmin,
  requestOwnershipTransfer,
  selfDemoteOrganizationRole,
} from "../src/lib/auth/membership";
import {
  getUnreadNotifications,
  markNotificationRead,
} from "../src/lib/auth/notifications";
import { getDb } from "../src/lib/db";
import { isUniqueViolation } from "../src/lib/db/errors";
import {
  accessGrant,
  account,
  invitation,
  member,
  organization,
  ownershipTransfer,
  project,
  session,
  team,
  user,
  userNotification,
  verification,
  workspace,
  workspaceAdmin,
} from "../src/lib/db/schema";

const describeDb = process.env.DATABASE_URL ? describe : describe.skip;

const trackedUserIds = new Set<string>();
const trackedOrganizationIds = new Set<string>();
const trackedEmails = new Set<string>();

function uniqueEmail(prefix: string): string {
  const email = `${prefix}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}@example.com`;
  trackedEmails.add(email);
  return email;
}

async function makeUser(prefix: string, verified = true) {
  const db = getDb();
  const id = crypto.randomUUID();
  const email = uniqueEmail(prefix);
  trackedUserIds.add(id);
  const now = new Date();
  await db.insert(user).values({
    id,
    name: prefix,
    email,
    emailVerified: verified,
    image: null,
    createdAt: now,
    updatedAt: now,
  });
  return { id, email, name: prefix };
}

async function makeSession(
  userId: string,
  activeOrganizationId: string | null = null,
) {
  const db = getDb();
  const id = crypto.randomUUID();
  await db.insert(session).values({
    id,
    token: crypto.randomUUID(),
    userId,
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    activeOrganizationId,
  });
  return id;
}

async function addMember(
  organizationId: string,
  userId: string,
  role: "owner" | "admin" | "member" = "member",
) {
  const db = getDb();
  await db.insert(member).values({
    id: crypto.randomUUID(),
    organizationId,
    userId,
    role,
    createdAt: new Date(),
  });
}

async function makeOrg(ownerId: string, name: string) {
  const sessionId = await makeSession(ownerId);
  const org = await createOrganizationForUser(ownerId, sessionId, name);
  trackedOrganizationIds.add(org.id);
  return { org, sessionId };
}

async function cleanupTestData() {
  if (!process.env.DATABASE_URL) return;
  const db = getDb();
  if (trackedOrganizationIds.size > 0) {
    await db
      .delete(organization)
      .where(inArray(organization.id, [...trackedOrganizationIds]));
  }
  if (trackedUserIds.size > 0) {
    await db.delete(user).where(inArray(user.id, [...trackedUserIds]));
  }
  if (trackedEmails.size > 0) {
    const identifiers = [...trackedEmails].map(
      (email) => `email-signup:${email}`,
    );
    await db
      .delete(verification)
      .where(inArray(verification.identifier, identifiers));
  }
  trackedUserIds.clear();
  trackedOrganizationIds.clear();
  trackedEmails.clear();
}

describeDb("resource, team, and access management", () => {
  afterEach(async () => {
    await cleanupTestData();
  });

  afterAll(async () => {
    await cleanupTestData();
    await getDb().$client.end();
  });

  it("creates organizations manually with immutable random slugs and enforces schema rules", async () => {
    const db = getDb();
    const owner = await makeUser("owner");
    const sessionId = await makeSession(owner.id);

    expect(await getUserOrganizations(owner.id)).toEqual([]);

    const org = await createOrganizationForUser(
      owner.id,
      sessionId,
      "  Acme   Labs ",
    );
    trackedOrganizationIds.add(org.id);

    expect(org.name).toBe("Acme Labs");
    expect(org.slug).toMatch(/^[0-9a-f]{16}$/);
    expect(org.slug).not.toContain("acme");

    const [sessionRow] = await db
      .select()
      .from(session)
      .where(eq(session.id, sessionId));
    expect(sessionRow.activeOrganizationId).toBe(org.id);
    expect(await getOrgRole(owner.id, org.id)).toBe("owner");
    expect(await getUserOrganizations(owner.id)).toMatchObject([
      { organization: { id: org.id }, role: "owner" },
    ]);

    let duplicateError: unknown;
    try {
      await db.insert(member).values({
        id: crypto.randomUUID(),
        organizationId: org.id,
        userId: owner.id,
        role: "member",
        createdAt: new Date(),
      });
    } catch (error) {
      duplicateError = error;
    }
    expect(isUniqueViolation(duplicateError)).toBe(true);

    const tables = await db.execute(
      sql`select table_name from information_schema.tables where table_schema='public' and table_name in ('member','organization_member','team_member')`,
    );
    expect(
      (tables.rows as Array<{ table_name: string }>)
        .map((row) => row.table_name)
        .sort(),
    ).toEqual(["organization_member"]);

    const sessionColumns = await db.execute(
      sql`select column_name from information_schema.columns where table_schema='public' and table_name='session'`,
    );
    expect(
      (sessionColumns.rows as Array<{ column_name: string }>).map(
        (row) => row.column_name,
      ),
    ).not.toContain("active_team_id");

    const grantRoles = await db.execute(
      sql`select e.enumlabel from pg_enum e join pg_type t on t.oid = e.enumtypid where t.typname='access_role' order by e.enumlabel`,
    );
    expect(
      (grantRoles.rows as Array<{ enumlabel: string }>).map(
        (row) => row.enumlabel,
      ),
    ).toEqual(["editor", "viewer"]);
  });

  it("manages workspace/project lifecycle, random immutable slugs, admin-only creation, and cascade cleanup", async () => {
    const db = getDb();
    const owner = await makeUser("owner");
    const { org } = await makeOrg(owner.id, "Org A");

    const workspaceRecord = await createWorkspaceForUser(
      owner.id,
      org.id,
      "  Research  ",
    );
    expect(workspaceRecord.name).toBe("Research");
    expect(workspaceRecord.slug).toMatch(/^[0-9a-f]{16}$/);
    expect(workspaceRecord.slug).not.toBe("research");

    const renamedWorkspace = await renameWorkspaceForUser(
      owner.id,
      workspaceRecord.id,
      "AI Research",
    );
    expect(renamedWorkspace.name).toBe("AI Research");
    expect(renamedWorkspace.slug).toBe(workspaceRecord.slug);

    await expect(
      createWorkspaceForUser(owner.id, org.id, "ai research"),
    ).rejects.toBeInstanceOf(NameConflictError);

    const projectRecord = await createProjectForUser(
      owner.id,
      workspaceRecord.id,
      "Models",
    );
    expect(projectRecord.slug).toMatch(/^[0-9a-f]{16}$/);

    const renamedProject = await renameProjectForUser(
      owner.id,
      projectRecord.id,
      "Model Registry",
    );
    expect(renamedProject.name).toBe("Model Registry");
    expect(renamedProject.slug).toBe(projectRecord.slug);

    await expect(
      createProjectForUser(owner.id, workspaceRecord.id, "model registry"),
    ).rejects.toBeInstanceOf(NameConflictError);

    const teamOne = await createTeamForUser(owner.id, org.id, "Agent One");
    const teamTwo = await createTeamForUser(owner.id, org.id, "Agent Two");
    const workspaceGrant = await setTeamGrantForUser(owner.id, {
      teamId: teamOne.id,
      scopeType: "workspace",
      scopeId: workspaceRecord.id,
      role: "viewer",
    });
    const projectGrant = await setTeamGrantForUser(owner.id, {
      teamId: teamTwo.id,
      scopeType: "project",
      scopeId: projectRecord.id,
      role: "editor",
    });

    const workspaceAdminUser = await makeUser("wsadmin");
    await addMember(org.id, workspaceAdminUser.id, "member");
    await assignWorkspaceAdmin(
      owner.id,
      workspaceRecord.id,
      workspaceAdminUser.id,
    );

    await expect(
      createWorkspaceForUser(workspaceAdminUser.id, org.id, "Denied"),
    ).rejects.toBeInstanceOf(AuthorizationError);

    const secondWorkspace = await createWorkspaceForUser(
      owner.id,
      org.id,
      "Other Workspace",
    );
    const otherAccess = await getWorkspaceAccess(
      workspaceAdminUser.id,
      secondWorkspace.id,
    );
    expect(otherAccess?.canAdminister).toBe(false);
    await expect(
      createProjectForUser(workspaceAdminUser.id, secondWorkspace.id, "Nope"),
    ).rejects.toBeInstanceOf(AuthorizationError);

    const assignedAccess = await getProjectAccess(
      workspaceAdminUser.id,
      projectRecord.id,
    );
    expect(assignedAccess?.canAdminister).toBe(true);

    await removeWorkspaceAdmin(
      workspaceAdminUser.id,
      workspaceRecord.id,
      workspaceAdminUser.id,
    );
    const removedAccess = await getWorkspaceAccess(
      workspaceAdminUser.id,
      workspaceRecord.id,
    );
    expect(removedAccess?.canAdminister).toBe(false);
    await expect(
      createProjectForUser(workspaceAdminUser.id, workspaceRecord.id, "Denied"),
    ).rejects.toBeInstanceOf(AuthorizationError);

    await assignWorkspaceAdmin(
      owner.id,
      workspaceRecord.id,
      workspaceAdminUser.id,
    );
    const deleted = await deleteWorkspaceForUser(
      workspaceAdminUser.id,
      workspaceRecord.id,
    );
    expect(deleted.id).toBe(workspaceRecord.id);
    expect(
      await db
        .select()
        .from(workspace)
        .where(eq(workspace.id, workspaceRecord.id)),
    ).toEqual([]);
    expect(
      await db
        .select()
        .from(project)
        .where(eq(project.workspaceId, workspaceRecord.id)),
    ).toEqual([]);
    expect(
      await db
        .select()
        .from(accessGrant)
        .where(inArray(accessGrant.id, [workspaceGrant.id, projectGrant.id])),
    ).toEqual([]);
    expect(
      await db
        .select()
        .from(workspaceAdmin)
        .where(eq(workspaceAdmin.workspaceId, workspaceRecord.id)),
    ).toEqual([]);
    const [teamStillExists] = await db
      .select()
      .from(team)
      .where(eq(team.id, teamOne.id));
    expect(teamStillExists).toBeTruthy();

    const projectTwo = await createProjectForUser(
      owner.id,
      secondWorkspace.id,
      "Keep",
    );
    const workspaceGrantTwo = await setTeamGrantForUser(owner.id, {
      teamId: teamOne.id,
      scopeType: "workspace",
      scopeId: secondWorkspace.id,
      role: "editor",
    });
    const projectGrantTwo = await setTeamGrantForUser(owner.id, {
      teamId: teamTwo.id,
      scopeType: "project",
      scopeId: projectTwo.id,
      role: "viewer",
    });

    await deleteProjectForUser(owner.id, projectTwo.id);
    const remainingGrants = await db
      .select({ id: accessGrant.id })
      .from(accessGrant)
      .where(
        inArray(accessGrant.id, [workspaceGrantTwo.id, projectGrantTwo.id]),
      );
    expect(remainingGrants).toEqual([{ id: workspaceGrantTwo.id }]);

    await deleteWorkspaceForUser(owner.id, secondWorkspace.id);
    expect(
      await db
        .select()
        .from(workspace)
        .where(eq(workspace.organizationId, org.id)),
    ).toEqual([]);
  });

  it("enforces team registry and grant authority, scope boundaries, and agent grant resolution", async () => {
    const db = getDb();
    const owner = await makeUser("owner");
    const { org } = await makeOrg(owner.id, "Org One");
    const wsOne = await createWorkspaceForUser(owner.id, org.id, "WS One");
    const wsTwo = await createWorkspaceForUser(owner.id, org.id, "WS Two");

    const workspaceAdminUser = await makeUser("wsadmin");
    await addMember(org.id, workspaceAdminUser.id, "member");
    await assignWorkspaceAdmin(owner.id, wsOne.id, workspaceAdminUser.id);

    const plainMember = await makeUser("plain");
    await addMember(org.id, plainMember.id, "member");

    await expect(
      createTeamForUser(plainMember.id, org.id, "Nope"),
    ).rejects.toBeInstanceOf(AuthorizationError);

    const teamOne = await createTeamForUser(
      workspaceAdminUser.id,
      org.id,
      "Agents A",
    );
    const zeroGrantTeam = await createTeamForUser(
      owner.id,
      org.id,
      "Zero Grants",
    );
    const renamedTeam = await renameTeamForUser(
      workspaceAdminUser.id,
      teamOne.id,
      "Agents Alpha",
    );
    expect(renamedTeam.name).toBe("Agents Alpha");

    const wsTwoGrant = await setTeamGrantForUser(owner.id, {
      teamId: teamOne.id,
      scopeType: "workspace",
      scopeId: wsTwo.id,
      role: "viewer",
    });

    await expect(
      setTeamGrantForUser(workspaceAdminUser.id, {
        teamId: teamOne.id,
        scopeType: "workspace",
        scopeId: wsTwo.id,
        role: "editor",
      }),
    ).rejects.toBeInstanceOf(AuthorizationError);

    const wsOneGrant = await setTeamGrantForUser(workspaceAdminUser.id, {
      teamId: teamOne.id,
      scopeType: "workspace",
      scopeId: wsOne.id,
      role: "viewer",
    });
    const projectOne = await createProjectForUser(
      workspaceAdminUser.id,
      wsOne.id,
      "Project One",
    );
    const projectTwo = await createProjectForUser(
      workspaceAdminUser.id,
      wsOne.id,
      "Project Two",
    );
    const projectOneGrant = await setTeamGrantForUser(workspaceAdminUser.id, {
      teamId: teamOne.id,
      scopeType: "project",
      scopeId: projectOne.id,
      role: "editor",
    });

    const updatedGrant = await setTeamGrantForUser(owner.id, {
      teamId: teamOne.id,
      scopeType: "workspace",
      scopeId: wsOne.id,
      role: "editor",
    });
    expect(updatedGrant.id).toBe(wsOneGrant.id);
    expect(updatedGrant.role).toBe("editor");

    await expect(
      setTeamGrantForUser(owner.id, {
        teamId: teamOne.id,
        scopeType: "project",
        scopeId: projectTwo.id,
        role: "viewer",
      }),
    ).rejects.toThrow("project grant has no effect");
    await expect(
      setTeamGrantForUser(owner.id, {
        teamId: teamOne.id,
        scopeType: "project",
        scopeId: projectTwo.id,
        role: "editor",
      }),
    ).rejects.toThrow("project grant has no effect");

    await expect(
      setTeamGrantForUser(owner.id, {
        teamId: teamOne.id,
        scopeType: "workspace",
        scopeId: wsOne.id,
        role: "admin",
      }),
    ).rejects.toBeInstanceOf(DomainRuleError);

    const otherWorkspaceProject = await createProjectForUser(
      owner.id,
      wsTwo.id,
      "Other Project",
    );
    await expect(
      setTeamGrantForUser(workspaceAdminUser.id, {
        teamId: teamOne.id,
        scopeType: "project",
        scopeId: otherWorkspaceProject.id,
        role: "viewer",
      }),
    ).rejects.toBeInstanceOf(AuthorizationError);

    const ownerTwo = await makeUser("owner2");
    const { org: otherOrg } = await makeOrg(ownerTwo.id, "Org Two");
    const otherWorkspace = await createWorkspaceForUser(
      ownerTwo.id,
      otherOrg.id,
      "Other WS",
    );
    const otherTeam = await createTeamForUser(
      ownerTwo.id,
      otherOrg.id,
      "Other Team",
    );
    await expect(
      setTeamGrantForUser(owner.id, {
        teamId: otherTeam.id,
        scopeType: "workspace",
        scopeId: wsOne.id,
        role: "viewer",
      }),
    ).rejects.toBeInstanceOf(DomainRuleError);
    await expect(
      setTeamGrantForUser(ownerTwo.id, {
        teamId: otherTeam.id,
        scopeType: "workspace",
        scopeId: wsOne.id,
        role: "viewer",
      }),
    ).rejects.toBeInstanceOf(AuthorizationError);

    const teamWorkspaceAccess = await getTeamWorkspaceGrantAccess(
      teamOne.id,
      wsOne.id,
    );
    expect(teamWorkspaceAccess?.role).toBe("editor");

    let projectOneAccess = await getTeamProjectGrantAccess(
      teamOne.id,
      projectOne.id,
    );
    expect(projectOneAccess?.workspaceRole).toBe("editor");
    expect(projectOneAccess?.projectRole).toBe("editor");
    expect(projectOneAccess?.role).toBe("editor");

    const projectTwoAccess = await getTeamProjectGrantAccess(
      teamOne.id,
      projectTwo.id,
    );
    expect(projectTwoAccess?.workspaceRole).toBe("editor");
    expect(projectTwoAccess?.projectRole).toBeNull();
    expect(projectTwoAccess?.role).toBe("editor");

    await setTeamGrantForUser(owner.id, {
      teamId: teamOne.id,
      scopeType: "workspace",
      scopeId: wsOne.id,
      role: "viewer",
    });
    projectOneAccess = await getTeamProjectGrantAccess(
      teamOne.id,
      projectOne.id,
    );
    expect(projectOneAccess?.workspaceRole).toBe("viewer");
    expect(projectOneAccess?.projectRole).toBe("editor");
    expect(projectOneAccess?.role).toBe("editor");

    const projectOnlyTeam = await createTeamForUser(
      owner.id,
      org.id,
      "Project Only",
    );
    await setTeamGrantForUser(owner.id, {
      teamId: projectOnlyTeam.id,
      scopeType: "project",
      scopeId: projectOne.id,
      role: "viewer",
    });
    expect(
      (await getTeamProjectGrantAccess(projectOnlyTeam.id, projectOne.id))
        ?.role,
    ).toBe("viewer");
    expect(
      (await getTeamProjectGrantAccess(projectOnlyTeam.id, projectTwo.id))
        ?.role,
    ).toBeNull();
    expect(
      (await getTeamWorkspaceGrantAccess(projectOnlyTeam.id, wsOne.id))?.role,
    ).toBeNull();

    expect(
      await getTeamWorkspaceGrantAccess(otherTeam.id, wsOne.id),
    ).toBeNull();
    expect(
      await getTeamProjectGrantAccess(otherTeam.id, projectOne.id),
    ).toBeNull();

    const plainWorkspaceAccess = await getWorkspaceAccess(
      plainMember.id,
      wsOne.id,
    );
    expect(plainWorkspaceAccess?.canAdminister).toBe(false);
    const plainDashboard = await getDashboardData({
      userId: plainMember.id,
      activeOrganizationIdFromSession: org.id,
    });
    expect(plainDashboard.active?.workspaces).toEqual([]);
    expect(plainDashboard.active?.teams).toEqual([]);
    expect(plainDashboard.active?.canManageTeams).toBe(false);

    await revokeGrantForUser(workspaceAdminUser.id, projectOneGrant.id);
    await expect(
      revokeGrantForUser(workspaceAdminUser.id, wsTwoGrant.id),
    ).rejects.toBeInstanceOf(AuthorizationError);
    await revokeGrantForUser(owner.id, wsTwoGrant.id);

    const teamDeleteResult = await deleteTeamForUser(
      workspaceAdminUser.id,
      teamOne.id,
    );
    expect(teamDeleteResult.removedGrants).toBeGreaterThan(0);
    expect(
      await db
        .select()
        .from(accessGrant)
        .where(eq(accessGrant.teamId, teamOne.id)),
    ).toEqual([]);
    expect(
      await db.select().from(workspace).where(eq(workspace.id, wsOne.id)),
    ).toHaveLength(1);

    const zeroGrantDelete = await deleteTeamForUser(owner.id, zeroGrantTeam.id);
    expect(zeroGrantDelete.removedGrants).toBe(0);

    await deleteWorkspaceForUser(ownerTwo.id, otherWorkspace.id);
  });

  it("enforces workspace-admin assignment authority, role exclusivity, self-demotion, and notifications", async () => {
    const db = getDb();
    const owner = await makeUser("owner");
    const { org } = await makeOrg(owner.id, "Org Roles");
    const wsOne = await createWorkspaceForUser(owner.id, org.id, "WS One");
    const wsTwo = await createWorkspaceForUser(owner.id, org.id, "WS Two");

    const orgAdmin = await makeUser("orgadmin");
    await addMember(org.id, orgAdmin.id, "admin");
    const orgAdminTwo = await makeUser("orgadmin2");
    await addMember(org.id, orgAdminTwo.id, "admin");
    const memberOne = await makeUser("member1");
    await addMember(org.id, memberOne.id, "member");
    const memberTwo = await makeUser("member2");
    await addMember(org.id, memberTwo.id, "member");

    await expect(
      assignWorkspaceAdmin(memberOne.id, wsOne.id, memberTwo.id),
    ).rejects.toBeInstanceOf(AuthorizationError);

    const assignedByAdmin = await assignWorkspaceAdmin(
      orgAdmin.id,
      wsOne.id,
      memberOne.id,
    );
    expect(assignedByAdmin.movedFromOrganizationAdmin).toBe(false);
    expect(await getOrgRole(memberOne.id, org.id)).toBe("member");

    const notifications = await getUnreadNotifications(memberOne.id);
    expect(
      notifications.some((row) => row.type === "workspace_admin_assigned"),
    ).toBe(true);
    await markNotificationRead(orgAdmin.id, notifications[0].id);
    expect(
      (await getUnreadNotifications(memberOne.id)).some(
        (row) => row.id === notifications[0].id,
      ),
    ).toBe(true);
    expect(await markNotificationRead(memberOne.id, notifications[0].id)).toBe(
      true,
    );

    await expect(
      assignWorkspaceAdmin(orgAdmin.id, wsOne.id, orgAdminTwo.id),
    ).rejects.toBeInstanceOf(DomainRuleError);

    const movedFromAdmin = await assignWorkspaceAdmin(
      owner.id,
      wsTwo.id,
      orgAdminTwo.id,
    );
    expect(movedFromAdmin.movedFromOrganizationAdmin).toBe(true);
    expect(await getOrgRole(orgAdminTwo.id, org.id)).toBe("member");
    const movedAssignments = await db
      .select()
      .from(workspaceAdmin)
      .where(
        and(
          eq(workspaceAdmin.organizationId, org.id),
          eq(workspaceAdmin.userId, orgAdminTwo.id),
        ),
      );
    expect(movedAssignments).toHaveLength(1);

    await expect(
      assignWorkspaceAdmin(owner.id, wsOne.id, owner.id),
    ).rejects.toBeInstanceOf(DomainRuleError);

    const secondAssignment = await assignWorkspaceAdmin(
      owner.id,
      wsTwo.id,
      memberOne.id,
    );
    expect(secondAssignment.movedFromOrganizationAdmin).toBe(false);
    expect(
      await db
        .select()
        .from(workspaceAdmin)
        .where(eq(workspaceAdmin.userId, memberOne.id)),
    ).toHaveLength(2);

    await expect(
      removeWorkspaceAdmin(orgAdminTwo.id, wsOne.id, memberOne.id),
    ).rejects.toBeInstanceOf(AuthorizationError);

    await removeWorkspaceAdmin(orgAdmin.id, wsOne.id, memberOne.id);
    expect(
      await db
        .select()
        .from(workspaceAdmin)
        .where(eq(workspaceAdmin.userId, memberOne.id)),
    ).toHaveLength(1);

    await promoteOrganizationAdmin(owner.id, org.id, memberOne.id);
    expect(await getOrgRole(memberOne.id, org.id)).toBe("admin");
    expect(
      await db
        .select()
        .from(workspaceAdmin)
        .where(eq(workspaceAdmin.userId, memberOne.id)),
    ).toEqual([]);

    await expect(
      promoteOrganizationAdmin(orgAdmin.id, org.id, memberTwo.id),
    ).rejects.toBeInstanceOf(AuthorizationError);
    await expect(
      promoteOrganizationAdmin(owner.id, org.id, orgAdmin.id),
    ).rejects.toBeInstanceOf(DomainRuleError);

    await demoteOrganizationAdmin(owner.id, org.id, memberOne.id);
    expect(await getOrgRole(memberOne.id, org.id)).toBe("member");
    expect(
      await db
        .select()
        .from(workspaceAdmin)
        .where(eq(workspaceAdmin.userId, memberOne.id)),
    ).toEqual([]);

    await selfDemoteOrganizationRole(orgAdmin.id, org.id);
    expect(await getOrgRole(orgAdmin.id, org.id)).toBe("member");

    const adminRoleNotifications = await getUnreadNotifications(memberOne.id);
    expect(
      adminRoleNotifications.some(
        (row) => row.type === "organization_role_changed",
      ),
    ).toBe(true);

    await assignWorkspaceAdmin(owner.id, wsOne.id, memberTwo.id);
    expect(
      await db
        .select()
        .from(workspaceAdmin)
        .where(eq(workspaceAdmin.userId, memberTwo.id)),
    ).toHaveLength(1);
  });

  it("enforces owner invariants, ownership transfers with acceptance, kick/leave rules, and membership cascades", async () => {
    const db = getDb();
    const ownerOne = await makeUser("owner1");
    const { org } = await makeOrg(ownerOne.id, "Org Ownership");
    const ws = await createWorkspaceForUser(ownerOne.id, org.id, "Main WS");

    const admin = await makeUser("admin");
    await addMember(org.id, admin.id, "admin");
    const member = await makeUser("member");
    await addMember(org.id, member.id, "member");
    const memberTwo = await makeUser("member2");
    await addMember(org.id, memberTwo.id, "member");
    const outsider = await makeUser("outsider");

    await expect(
      selfDemoteOrganizationRole(ownerOne.id, org.id),
    ).rejects.toBeInstanceOf(DomainRuleError);

    await expect(
      requestOwnershipTransfer(ownerOne.id, org.id, outsider.id),
    ).rejects.toBeInstanceOf(DomainRuleError);
    await expect(
      requestOwnershipTransfer(ownerOne.id, org.id, ownerOne.id),
    ).rejects.toBeInstanceOf(DomainRuleError);
    await expect(
      requestOwnershipTransfer(admin.id, org.id, member.id),
    ).rejects.toBeInstanceOf(AuthorizationError);

    await assignWorkspaceAdmin(ownerOne.id, ws.id, member.id);
    const transfer = await requestOwnershipTransfer(
      ownerOne.id,
      org.id,
      member.id,
    );
    await expect(
      requestOwnershipTransfer(ownerOne.id, org.id, member.id),
    ).rejects.toBeInstanceOf(DomainRuleError);

    const incoming = await listIncomingOwnershipTransfers(member.id, org.id);
    expect(incoming).toHaveLength(1);
    expect(incoming[0].id).toBe(transfer.id);
    expect(incoming[0].fromName).toBe(ownerOne.name);

    const transferNotifications = await getUnreadNotifications(member.id);
    expect(
      transferNotifications.some(
        (row) => row.type === "ownership_transfer_requested",
      ),
    ).toBe(true);

    await expect(
      acceptOwnershipTransfer(admin.id, transfer.id),
    ).rejects.toBeInstanceOf(AuthorizationError);

    const accepted = await acceptOwnershipTransfer(member.id, transfer.id);
    expect(accepted.organizationId).toBe(org.id);
    expect(await getOrgRole(member.id, org.id)).toBe("owner");
    expect(await getOrgRole(ownerOne.id, org.id)).toBe("owner");
    expect(
      await db
        .select()
        .from(workspaceAdmin)
        .where(eq(workspaceAdmin.userId, member.id)),
    ).toEqual([]);

    await expect(
      demoteOrganizationAdmin(ownerOne.id, org.id, member.id),
    ).rejects.toBeInstanceOf(DomainRuleError);
    await expect(
      kickOrganizationMember(ownerOne.id, org.id, member.id),
    ).rejects.toBeInstanceOf(DomainRuleError);

    const declineTransfer = await requestOwnershipTransfer(
      ownerOne.id,
      org.id,
      memberTwo.id,
    );
    await declineOwnershipTransfer(memberTwo.id, declineTransfer.id);
    expect(
      await listIncomingOwnershipTransfers(memberTwo.id, org.id),
    ).toHaveLength(0);

    const cancelTransfer = await requestOwnershipTransfer(
      ownerOne.id,
      org.id,
      memberTwo.id,
    );
    await cancelOwnershipTransfer(ownerOne.id, cancelTransfer.id);
    expect(
      await listIncomingOwnershipTransfers(memberTwo.id, org.id),
    ).toHaveLength(0);
    await expect(
      acceptOwnershipTransfer(memberTwo.id, cancelTransfer.id),
    ).rejects.toBeInstanceOf(DomainRuleError);

    await selfDemoteOrganizationRole(ownerOne.id, org.id);
    expect(await getOrgRole(ownerOne.id, org.id)).toBe("member");

    const ownerOneSession = await makeSession(ownerOne.id, org.id);
    await kickOrganizationMember(member.id, org.id, ownerOne.id);
    expect(await getOrgRole(ownerOne.id, org.id)).toBeNull();
    const [clearedSession] = await db
      .select()
      .from(session)
      .where(eq(session.id, ownerOneSession));
    expect(clearedSession.activeOrganizationId).toBeNull();

    await expect(
      kickOrganizationMember(member.id, org.id, memberTwo.id),
    ).resolves.toBeUndefined();

    await expect(leaveOrganization(admin.id, org.id)).rejects.toBeInstanceOf(
      DomainRuleError,
    );

    const wsAdminUser = await makeUser("wsadmin");
    await addMember(org.id, wsAdminUser.id, "member");
    await assignWorkspaceAdmin(member.id, ws.id, wsAdminUser.id);
    await expect(
      leaveOrganization(wsAdminUser.id, org.id),
    ).rejects.toBeInstanceOf(DomainRuleError);
    await removeWorkspaceAdmin(wsAdminUser.id, ws.id, wsAdminUser.id);
    await leaveOrganization(wsAdminUser.id, org.id);
    expect(await getOrgRole(wsAdminUser.id, org.id)).toBeNull();

    const plainToKick = await makeUser("kickme");
    await addMember(org.id, plainToKick.id, "member");
    await assignWorkspaceAdmin(member.id, ws.id, plainToKick.id);
    const kickSession = await makeSession(plainToKick.id, org.id);
    await kickOrganizationMember(member.id, org.id, plainToKick.id);
    expect(await getOrgRole(plainToKick.id, org.id)).toBeNull();
    expect(
      await db
        .select()
        .from(workspaceAdmin)
        .where(eq(workspaceAdmin.userId, plainToKick.id)),
    ).toEqual([]);
    const [kickedSession] = await db
      .select()
      .from(session)
      .where(eq(session.id, kickSession));
    expect(kickedSession.activeOrganizationId).toBeNull();
  });

  it("deletes organizations only with owner confirmation and cascades all resources", async () => {
    const db = getDb();
    const owner = await makeUser("owner");
    const { org, sessionId } = await makeOrg(owner.id, "Delete Me Org");
    const admin = await makeUser("admin");
    await addMember(org.id, admin.id, "admin");
    const memberUser = await makeUser("member");
    await addMember(org.id, memberUser.id, "member");
    const memberSession = await makeSession(memberUser.id, org.id);

    const ws = await createWorkspaceForUser(owner.id, org.id, "WS");
    const proj = await createProjectForUser(owner.id, ws.id, "Project");
    const orgTeam = await createTeamForUser(owner.id, org.id, "Team");
    await setTeamGrantForUser(owner.id, {
      teamId: orgTeam.id,
      scopeType: "workspace",
      scopeId: ws.id,
      role: "editor",
    });
    await assignWorkspaceAdmin(owner.id, ws.id, memberUser.id);
    await db.insert(invitation).values({
      id: crypto.randomUUID(),
      organizationId: org.id,
      email: "pending@example.com",
      role: "member",
      status: "pending",
      tokenHash: crypto.randomUUID(),
      expiresAt: new Date(Date.now() + 60_000),
      inviterId: owner.id,
    });
    await db.insert(ownershipTransfer).values({
      id: crypto.randomUUID(),
      organizationId: org.id,
      fromUserId: owner.id,
      toUserId: memberUser.id,
      status: "pending",
    });

    await expect(
      deleteOrganizationForUser(owner.id, org.id, "wrong name"),
    ).rejects.toBeInstanceOf(DomainRuleError);
    await expect(
      deleteOrganizationForUser(admin.id, org.id, "Delete Me Org"),
    ).rejects.toBeInstanceOf(AuthorizationError);

    const deleted = await deleteOrganizationForUser(
      owner.id,
      org.id,
      "Delete Me Org",
    );
    expect(deleted.id).toBe(org.id);

    expect(
      await db.select().from(organization).where(eq(organization.id, org.id)),
    ).toEqual([]);
    expect(
      await db.select().from(member).where(eq(member.organizationId, org.id)),
    ).toEqual([]);
    expect(
      await db.select().from(workspace).where(eq(workspace.id, ws.id)),
    ).toEqual([]);
    expect(
      await db.select().from(project).where(eq(project.id, proj.id)),
    ).toEqual([]);
    expect(await db.select().from(team).where(eq(team.id, orgTeam.id))).toEqual(
      [],
    );
    expect(
      await db
        .select()
        .from(accessGrant)
        .where(eq(accessGrant.organizationId, org.id)),
    ).toEqual([]);
    expect(
      await db
        .select()
        .from(workspaceAdmin)
        .where(eq(workspaceAdmin.organizationId, org.id)),
    ).toEqual([]);
    expect(
      await db
        .select()
        .from(invitation)
        .where(eq(invitation.organizationId, org.id)),
    ).toEqual([]);
    expect(
      await db
        .select()
        .from(ownershipTransfer)
        .where(eq(ownershipTransfer.organizationId, org.id)),
    ).toEqual([]);
    expect(
      await db
        .select()
        .from(userNotification)
        .where(eq(userNotification.organizationId, org.id)),
    ).toEqual([]);

    const [sessionAfter] = await db
      .select()
      .from(session)
      .where(eq(session.id, memberSession));
    expect(sessionAfter.activeOrganizationId).toBeNull();
    const [ownerSession] = await db
      .select()
      .from(session)
      .where(eq(session.id, sessionId));
    expect(ownerSession.activeOrganizationId).toBeNull();
    expect(
      await db.select().from(user).where(eq(user.id, memberUser.id)),
    ).toHaveLength(1);
  });

  it("filters dashboard data by active organization, falls back safely without mutating session during reads, and keeps human authorization separate from grants", async () => {
    const db = getDb();
    const owner = await makeUser("owner");
    const { org: orgOne } = await makeOrg(owner.id, "Org One");
    const ownerTwo = await makeUser("owner2");
    const { org: orgTwo } = await makeOrg(ownerTwo.id, "Org Two");
    const ownerThree = await makeUser("owner3");
    const { org: orgThree } = await makeOrg(ownerThree.id, "Org Three");

    const multiUser = await makeUser("multi");
    await addMember(orgOne.id, multiUser.id, "owner");
    await addMember(orgTwo.id, multiUser.id, "member");
    await addMember(orgThree.id, multiUser.id, "member");

    const wsOne = await createWorkspaceForUser(
      multiUser.id,
      orgOne.id,
      "WS One",
    );
    await createProjectForUser(multiUser.id, wsOne.id, "Project One");
    await createTeamForUser(multiUser.id, orgOne.id, "Team One");

    const wsTwo = await createWorkspaceForUser(
      ownerTwo.id,
      orgTwo.id,
      "WS Two",
    );
    const teamTwo = await createTeamForUser(ownerTwo.id, orgTwo.id, "Team Two");
    await setTeamGrantForUser(ownerTwo.id, {
      teamId: teamTwo.id,
      scopeType: "workspace",
      scopeId: wsTwo.id,
      role: "editor",
    });

    const wsThree = await createWorkspaceForUser(
      ownerThree.id,
      orgThree.id,
      "WS Three",
    );
    const wsThreeOther = await createWorkspaceForUser(
      ownerThree.id,
      orgThree.id,
      "WS Three Other",
    );
    await assignWorkspaceAdmin(ownerThree.id, wsThree.id, multiUser.id);
    const teamThree = await createTeamForUser(
      ownerThree.id,
      orgThree.id,
      "Team Three",
    );

    const orgThreeDashboard = await getDashboardData({
      userId: multiUser.id,
      activeOrganizationIdFromSession: orgThree.id,
    });
    expect(orgThreeDashboard.organizations).toHaveLength(3);
    expect(orgThreeDashboard.active?.organization.id).toBe(orgThree.id);
    expect(orgThreeDashboard.active?.role).toBe("member");
    expect(orgThreeDashboard.active?.canManageOrganization).toBe(false);
    expect(orgThreeDashboard.active?.canManageTeams).toBe(true);
    expect(orgThreeDashboard.active?.members).toEqual([]);
    expect(orgThreeDashboard.active?.invitations).toEqual([]);
    expect(
      orgThreeDashboard.active?.workspaces.map((entry) => entry.workspace.id),
    ).toEqual([wsThree.id]);
    expect(
      orgThreeDashboard.active?.workspaces.some(
        (entry) => entry.workspace.id === wsThreeOther.id,
      ),
    ).toBe(false);
    expect(orgThreeDashboard.active?.teams.map((entry) => entry.id)).toEqual([
      teamThree.id,
    ]);

    const orgOneDashboard = await getDashboardData({
      userId: multiUser.id,
      activeOrganizationIdFromSession: orgOne.id,
    });
    expect(orgOneDashboard.active?.organization.id).toBe(orgOne.id);
    expect(orgOneDashboard.active?.role).toBe("owner");
    expect(orgOneDashboard.active?.canManageOrganization).toBe(true);
    expect(orgOneDashboard.active?.members).toHaveLength(2);
    expect(
      orgOneDashboard.active?.workspaces.map((entry) => entry.workspace.id),
    ).toEqual([wsOne.id]);

    const orgTwoDashboard = await getDashboardData({
      userId: multiUser.id,
      activeOrganizationIdFromSession: orgTwo.id,
    });
    expect(orgTwoDashboard.active?.role).toBe("member");
    expect(orgTwoDashboard.active?.workspaces).toEqual([]);
    expect(orgTwoDashboard.active?.teams).toEqual([]);
    expect(await getOrgRole(multiUser.id, orgTwo.id)).toBe("member");

    const staleSession = await makeSession(multiUser.id, "missing-org-id");
    const fallbackDashboard = await getDashboardData({
      userId: multiUser.id,
      activeOrganizationIdFromSession: "missing-org-id",
    });
    expect(fallbackDashboard.active?.organization.id).toBe(orgOne.id);
    const [staleRow] = await db
      .select()
      .from(session)
      .where(eq(session.id, staleSession));
    expect(staleRow.activeOrganizationId).toBe("missing-org-id");

    const orgTwoFallbackSession = await makeSession(multiUser.id, orgTwo.id);
    await db
      .delete(member)
      .where(
        and(
          eq(member.organizationId, orgTwo.id),
          eq(member.userId, multiUser.id),
        ),
      );
    const afterRemoval = await getDashboardData({
      userId: multiUser.id,
      activeOrganizationIdFromSession: orgTwo.id,
    });
    expect(afterRemoval.active?.organization.id).toBe(orgOne.id);
    const [removalSession] = await db
      .select()
      .from(session)
      .where(eq(session.id, orgTwoFallbackSession));
    expect(removalSession.activeOrganizationId).toBe(orgTwo.id);

    const zeroUser = await makeUser("zero");
    const zeroSession = await makeSession(zeroUser.id, "stale-org");
    const zeroDashboard = await getDashboardData({
      userId: zeroUser.id,
      activeOrganizationIdFromSession: "stale-org",
    });
    expect(zeroDashboard.active).toBeNull();
    expect(zeroDashboard.organizations).toEqual([]);
    const [zeroSessionRow] = await db
      .select()
      .from(session)
      .where(eq(session.id, zeroSession));
    expect(zeroSessionRow.activeOrganizationId).toBe("stale-org");

    const crossOrgWorkspace = await createWorkspaceForUser(
      multiUser.id,
      orgOne.id,
      "Cross Active Workspace",
    );
    expect(crossOrgWorkspace.organizationId).toBe(orgOne.id);
  });

  it("enforces case-insensitive unique workspace, project, and team names even under interleaved creates", async () => {
    const db = getDb();
    const owner = await makeUser("unique-owner");
    const { org } = await makeOrg(owner.id, "Unique Org");
    const pool = db.$client;

    const workspaceBlocker = await pool.connect();
    let workspaceResults;
    try {
      await workspaceBlocker.query("BEGIN");
      await workspaceBlocker.query("LOCK TABLE workspace IN SHARE MODE");
      const first = createWorkspaceForUser(owner.id, org.id, "Race Workspace");
      const second = createWorkspaceForUser(owner.id, org.id, "race workspace");
      await new Promise((resolve) => setTimeout(resolve, 100));
      await workspaceBlocker.query("COMMIT");
      workspaceResults = await Promise.allSettled([first, second]);
    } finally {
      workspaceBlocker.release();
    }
    expect(
      workspaceResults.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    const rejectedWorkspace = workspaceResults.find(
      (result): result is PromiseRejectedResult => result.status === "rejected",
    );
    expect(rejectedWorkspace?.reason).toBeInstanceOf(NameConflictError);
    const workspaceRows = await db
      .select()
      .from(workspace)
      .where(eq(workspace.organizationId, org.id));
    expect(workspaceRows).toHaveLength(1);

    const projectBlocker = await pool.connect();
    let projectResults;
    try {
      await projectBlocker.query("BEGIN");
      await projectBlocker.query("LOCK TABLE project IN SHARE MODE");
      const first = createProjectForUser(
        owner.id,
        workspaceRows[0].id,
        "Race Project",
      );
      const second = createProjectForUser(
        owner.id,
        workspaceRows[0].id,
        "race project",
      );
      await new Promise((resolve) => setTimeout(resolve, 100));
      await projectBlocker.query("COMMIT");
      projectResults = await Promise.allSettled([first, second]);
    } finally {
      projectBlocker.release();
    }
    expect(
      projectResults.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    const rejectedProject = projectResults.find(
      (result): result is PromiseRejectedResult => result.status === "rejected",
    );
    expect(rejectedProject?.reason).toBeInstanceOf(NameConflictError);
    expect(
      await db
        .select()
        .from(project)
        .where(eq(project.workspaceId, workspaceRows[0].id)),
    ).toHaveLength(1);

    const firstTeam = await createTeamForUser(owner.id, org.id, "Agents");
    await expect(
      createTeamForUser(owner.id, org.id, "agents"),
    ).rejects.toBeInstanceOf(NameConflictError);
    const secondTeam = await createTeamForUser(owner.id, org.id, "Other");
    await expect(
      renameTeamForUser(owner.id, secondTeam.id, "AGENTS"),
    ).rejects.toBeInstanceOf(NameConflictError);
    expect(firstTeam.name).toBe("Agents");
    expect(
      await db.select().from(team).where(eq(team.organizationId, org.id)),
    ).toHaveLength(2);
  });

  it("clears stale notifications on membership removal and ownership transfer resolution", async () => {
    const db = getDb();
    const owner = await makeUser("notif-owner");
    const { org } = await makeOrg(owner.id, "Notif Org");
    const ws = await createWorkspaceForUser(owner.id, org.id, "Notif WS");
    const target = await makeUser("notif-target");
    await addMember(org.id, target.id, "member");
    await assignWorkspaceAdmin(owner.id, ws.id, target.id);
    expect(
      (await getUnreadNotifications(target.id)).some(
        (row) => row.type === "workspace_admin_assigned",
      ),
    ).toBe(true);

    await kickOrganizationMember(owner.id, org.id, target.id);
    expect(await getUnreadNotifications(target.id)).toEqual([]);
    expect(
      await db
        .select()
        .from(userNotification)
        .where(eq(userNotification.userId, target.id)),
    ).toEqual([]);

    const acceptUser = await makeUser("transfer-accept");
    await addMember(org.id, acceptUser.id, "member");
    const acceptedTransfer = await requestOwnershipTransfer(
      owner.id,
      org.id,
      acceptUser.id,
    );
    expect(
      (await getUnreadNotifications(acceptUser.id)).some(
        (row) => row.type === "ownership_transfer_requested",
      ),
    ).toBe(true);
    await acceptOwnershipTransfer(acceptUser.id, acceptedTransfer.id);
    expect(
      (await getUnreadNotifications(acceptUser.id)).some(
        (row) => row.type === "ownership_transfer_requested",
      ),
    ).toBe(false);

    const declineUser = await makeUser("transfer-decline");
    await addMember(org.id, declineUser.id, "member");
    const declinedTransfer = await requestOwnershipTransfer(
      owner.id,
      org.id,
      declineUser.id,
    );
    await declineOwnershipTransfer(declineUser.id, declinedTransfer.id);
    expect(
      (await getUnreadNotifications(declineUser.id)).some(
        (row) => row.type === "ownership_transfer_requested",
      ),
    ).toBe(false);

    const cancelUser = await makeUser("transfer-cancel");
    await addMember(org.id, cancelUser.id, "member");
    const cancelledTransfer = await requestOwnershipTransfer(
      owner.id,
      org.id,
      cancelUser.id,
    );
    await cancelOwnershipTransfer(owner.id, cancelledTransfer.id);
    expect(
      (await getUnreadNotifications(cancelUser.id)).some(
        (row) => row.type === "ownership_transfer_requested",
      ),
    ).toBe(false);
  });

  it("loads ownership transfer listings in a constant number of queries", async () => {
    const owner = await makeUser("n1-owner");
    const { org } = await makeOrg(owner.id, "N1 Org");
    for (let index = 0; index < 4; index += 1) {
      const target = await makeUser(`n1-target-${index}`);
      await addMember(org.id, target.id, "member");
      await requestOwnershipTransfer(owner.id, org.id, target.id);
    }

    const db = getDb();
    const client = db.$client as unknown as {
      query: (...args: unknown[]) => Promise<unknown>;
    };
    const originalQuery = client.query.bind(client);
    let queryCount = 0;
    client.query = (...args: unknown[]) => {
      queryCount += 1;
      return originalQuery(...args);
    };
    let transfers;
    try {
      transfers = await listOutgoingOwnershipTransfers(owner.id, org.id);
    } finally {
      client.query = originalQuery;
    }
    expect(transfers).toHaveLength(4);
    expect(queryCount).toBeLessThanOrEqual(3);
  });

  it("loads organization settings, workspace detail, and project detail only for authorized admins", async () => {
    const owner = await makeUser("detail-owner");
    const { org } = await makeOrg(owner.id, "Detail Org");
    const admin = await makeUser("detail-admin");
    await addMember(org.id, admin.id, "admin");
    const workspaceAdminUser = await makeUser("detail-wsadmin");
    await addMember(org.id, workspaceAdminUser.id, "member");
    const plainMember = await makeUser("detail-plain");
    await addMember(org.id, plainMember.id, "member");
    const otherOwner = await makeUser("detail-other");
    await makeOrg(otherOwner.id, "Other Detail Org");

    const wsOne = await createWorkspaceForUser(
      owner.id,
      org.id,
      "Detail WS One",
    );
    const wsTwo = await createWorkspaceForUser(
      owner.id,
      org.id,
      "Detail WS Two",
    );
    const projectOneA = await createProjectForUser(
      owner.id,
      wsOne.id,
      "Project One A",
    );
    const projectOneB = await createProjectForUser(
      owner.id,
      wsOne.id,
      "Project One B",
    );
    const projectTwoA = await createProjectForUser(
      owner.id,
      wsTwo.id,
      "Project Two A",
    );
    const teamOne = await createTeamForUser(
      owner.id,
      org.id,
      "Detail Team One",
    );
    const teamTwo = await createTeamForUser(
      owner.id,
      org.id,
      "Detail Team Two",
    );
    await setTeamGrantForUser(owner.id, {
      teamId: teamOne.id,
      scopeType: "workspace",
      scopeId: wsOne.id,
      role: "editor",
    });
    await setTeamGrantForUser(owner.id, {
      teamId: teamTwo.id,
      scopeType: "project",
      scopeId: projectOneA.id,
      role: "viewer",
    });
    await assignWorkspaceAdmin(owner.id, wsOne.id, workspaceAdminUser.id);

    const ownerSettings = await getOrganizationSettingsData(owner.id, org.id);
    expect(ownerSettings?.organization.id).toBe(org.id);
    expect(ownerSettings?.members).toHaveLength(4);
    expect(ownerSettings?.canDeleteOrganization).toBe(true);
    expect(
      (await getOrganizationSettingsData(admin.id, org.id))?.members,
    ).toHaveLength(4);
    expect(
      await getOrganizationSettingsData(workspaceAdminUser.id, org.id),
    ).toBeNull();
    expect(
      await getOrganizationSettingsData(plainMember.id, org.id),
    ).toBeNull();
    expect(await getOrganizationSettingsData(otherOwner.id, org.id)).toBeNull();

    const ownerWorkspace = await getWorkspaceDetailData(owner.id, wsOne.id);
    expect(ownerWorkspace?.organization.id).toBe(org.id);
    expect(ownerWorkspace?.workspace.id).toBe(wsOne.id);
    expect(
      ownerWorkspace?.projects.map((entry) => entry.project.id).sort(),
    ).toEqual([projectOneA.id, projectOneB.id].sort());
    expect(ownerWorkspace?.grants).toHaveLength(1);
    expect(ownerWorkspace?.grants[0].teamName).toBe("Detail Team One");
    expect(
      ownerWorkspace?.projects.find(
        (entry) => entry.project.id === projectOneA.id,
      )?.grants,
    ).toHaveLength(1);
    expect(ownerWorkspace?.teams.map((entry) => entry.id).sort()).toEqual(
      [teamOne.id, teamTwo.id].sort(),
    );
    expect(
      ownerWorkspace?.workspaceAdmins.map((entry) => entry.userId),
    ).toEqual([workspaceAdminUser.id]);
    expect(ownerWorkspace?.members).toHaveLength(4);

    const waWorkspace = await getWorkspaceDetailData(
      workspaceAdminUser.id,
      wsOne.id,
    );
    expect(waWorkspace?.canManageOrganization).toBe(false);
    expect(waWorkspace?.members).toEqual([]);
    expect(waWorkspace?.canManageTeams).toBe(true);
    expect(waWorkspace?.teams).toHaveLength(2);
    expect(waWorkspace?.projects).toHaveLength(2);
    expect(
      await getWorkspaceDetailData(workspaceAdminUser.id, wsTwo.id),
    ).toBeNull();
    expect(await getWorkspaceDetailData(plainMember.id, wsOne.id)).toBeNull();
    expect(await getWorkspaceDetailData(otherOwner.id, wsOne.id)).toBeNull();

    const ownerProject = await getProjectDetailData(owner.id, projectOneA.id);
    expect(ownerProject?.workspace.id).toBe(wsOne.id);
    expect(ownerProject?.workspaceGrants).toHaveLength(1);
    expect(ownerProject?.projectGrants).toHaveLength(1);
    expect(ownerProject?.teams).toHaveLength(2);
    const waProject = await getProjectDetailData(
      workspaceAdminUser.id,
      projectOneA.id,
    );
    expect(waProject?.project.id).toBe(projectOneA.id);
    expect(waProject?.projectGrants).toHaveLength(1);
    expect(
      await getProjectDetailData(workspaceAdminUser.id, projectTwoA.id),
    ).toBeNull();
    expect(
      await getProjectDetailData(plainMember.id, projectOneA.id),
    ).toBeNull();
    expect(
      await getProjectDetailData(otherOwner.id, projectOneA.id),
    ).toBeNull();
  });

  it("switches the per-session active organization through Better Auth set-active", async () => {
    const db = getDb();
    const userRecord = await makeUser("switcher");
    const { org: orgOne } = await makeOrg(userRecord.id, "Switch Org One");
    const ownerTwo = await makeUser("owner2");
    const { org: orgTwo } = await makeOrg(ownerTwo.id, "Switch Org Two");
    await addMember(orgTwo.id, userRecord.id, "member");

    const passwordHash = await hashPassword("Password1!");
    const now = new Date();
    await db.insert(account).values({
      id: crypto.randomUUID(),
      accountId: userRecord.id,
      providerId: "credential",
      userId: userRecord.id,
      password: passwordHash,
      createdAt: now,
      updatedAt: now,
    });

    const auth = getAuth();
    const origin = process.env.BETTER_AUTH_URL ?? "http://localhost:3100";
    const signInResponse = await auth.handler(
      new Request(`${origin}/api/auth/sign-in/email`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin,
        },
        body: JSON.stringify({
          email: userRecord.email,
          password: "Password1!",
        }),
      }),
    );
    expect(signInResponse.status).toBe(200);
    const headers = signInResponse.headers as Headers & {
      getSetCookie?: () => string[];
    };
    const cookies =
      typeof headers.getSetCookie === "function"
        ? headers.getSetCookie()
        : [headers.get("set-cookie") ?? ""];
    const cookie = cookies
      .filter(Boolean)
      .map((value) => value.split(";")[0])
      .join("; ");
    expect(cookie).not.toBe("");

    const switchResponse = await auth.handler(
      new Request(`${origin}/api/auth/organization/set-active`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin,
          cookie,
        },
        body: JSON.stringify({ organizationId: orgTwo.id }),
      }),
    );
    expect(switchResponse.status).toBe(200);

    const sessions = await db
      .select()
      .from(session)
      .where(eq(session.userId, userRecord.id));
    expect(sessions).toHaveLength(2);
    expect(
      sessions.filter((row) => row.activeOrganizationId === orgTwo.id),
    ).toHaveLength(1);
    // The other (existing) session keeps its original active organization.
    expect(
      sessions.filter((row) => row.activeOrganizationId === orgOne.id),
    ).toHaveLength(1);

    const switchBackResponse = await auth.handler(
      new Request(`${origin}/api/auth/organization/set-active`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin,
          cookie,
        },
        body: JSON.stringify({ organizationId: orgOne.id }),
      }),
    );
    expect(switchBackResponse.status).toBe(200);
    const sessionsAfter = await db
      .select()
      .from(session)
      .where(eq(session.userId, userRecord.id));
    expect(
      sessionsAfter.filter((row) => row.activeOrganizationId === orgOne.id),
    ).toHaveLength(2);
    expect(
      sessionsAfter.filter((row) => row.activeOrganizationId === orgTwo.id),
    ).toHaveLength(0);
  });
});
