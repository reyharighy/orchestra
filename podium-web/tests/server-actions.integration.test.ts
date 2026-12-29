import { and, eq } from "drizzle-orm";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

const { getSessionMock, revalidatePathMock, redirectMock } = vi.hoisted(() => ({
  getSessionMock: vi.fn(),
  revalidatePathMock: vi.fn(),
  redirectMock: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers()),
}));
vi.mock("next/cache", () => ({
  revalidatePath: revalidatePathMock,
}));
vi.mock("next/navigation", () => ({
  redirect: redirectMock,
}));
vi.mock("@/lib/auth", () => ({
  getAuth: () => ({
    api: { getSession: getSessionMock },
  }),
}));

import {
  acceptInvitationAction,
  acceptOwnershipTransferAction,
  assignWorkspaceAdminAction,
  cancelOwnershipTransferAction,
  createInvitationAction,
  createOrganizationAction,
  createProjectAction,
  createTeamAction,
  createWorkspaceAction,
  declineOwnershipTransferAction,
  deleteOrganizationAction,
  deleteProjectAction,
  deleteTeamAction,
  deleteWorkspaceAction,
  demoteOrganizationAdminAction,
  dismissNotificationAction,
  kickOrganizationMemberAction,
  leaveOrganizationAction,
  promoteOrganizationAdminAction,
  removeWorkspaceAdminAction,
  renameProjectAction,
  renameTeamAction,
  renameWorkspaceAction,
  requestOwnershipTransferAction,
  resendInvitationAction,
  revokeGrantAction,
  revokeInvitationAction,
  selfDemoteOrganizationRoleAction,
  setTeamGrantAction,
  type ActionState,
} from "../src/app/dashboard/actions";
import {
  assignWorkspaceAdmin,
  createOrganizationForUser,
  createProjectForUser,
  createTeamForUser,
  createWorkspaceForUser,
  getOrgRole,
  setTeamGrantForUser,
} from "../src/lib/auth/authorization";
import { getUserOrganizations } from "../src/lib/auth/dashboard";
import { getUnreadNotifications } from "../src/lib/auth/notifications";
import { getTeamsPageData } from "../src/lib/auth/teams";
import { getDb } from "../src/lib/db";
import {
  accessGrant,
  invitation,
  member,
  organization,
  ownershipTransfer,
  project,
  session,
  team,
  user,
  userNotification,
  workspace,
  workspaceAdmin,
} from "../src/lib/db/schema";
import { setEmailProvider } from "../src/lib/email/provider";
import { StubEmailProvider } from "../src/lib/email/stub-provider";

const idleState: ActionState = {
  status: "idle",
  message: "",
  nonce: 0,
};

const allActions = {
  createOrganizationAction,
  createWorkspaceAction,
  renameWorkspaceAction,
  deleteWorkspaceAction,
  createProjectAction,
  renameProjectAction,
  deleteProjectAction,
  createTeamAction,
  renameTeamAction,
  deleteTeamAction,
  setTeamGrantAction,
  revokeGrantAction,
  assignWorkspaceAdminAction,
  removeWorkspaceAdminAction,
  createInvitationAction,
  resendInvitationAction,
  revokeInvitationAction,
  acceptInvitationAction,
  promoteOrganizationAdminAction,
  demoteOrganizationAdminAction,
  selfDemoteOrganizationRoleAction,
  kickOrganizationMemberAction,
  leaveOrganizationAction,
  requestOwnershipTransferAction,
  acceptOwnershipTransferAction,
  declineOwnershipTransferAction,
  cancelOwnershipTransferAction,
  deleteOrganizationAction,
  dismissNotificationAction,
};

async function runAction(
  action: (state: ActionState, formData: FormData) => Promise<ActionState>,
  fields: Record<string, string> = {},
): Promise<ActionState> {
  const formData = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    formData.set(name, value);
  }
  return action(idleState, formData);
}

describe("server action session guards", () => {
  beforeEach(() => {
    getSessionMock.mockReset();
    revalidatePathMock.mockReset();
    redirectMock.mockClear();
  });

  it("rejects every mutation action without a verified session", async () => {
    expect(Object.keys(allActions)).toHaveLength(29);

    const sessionStates = [
      null,
      {
        user: {
          id: "user-1",
          name: "Unverified",
          email: "unverified@example.com",
          emailVerified: false,
        },
        session: { id: "session-1", userId: "user-1" },
      },
    ];

    for (const sessionState of sessionStates) {
      getSessionMock.mockResolvedValue(sessionState);
      for (const [name, action] of Object.entries(allActions)) {
        const result = await runAction(action);
        expect(result, name).toMatchObject({
          status: "error",
          message: "Your session has expired. Please sign in again.",
        });
      }
    }

    expect(revalidatePathMock).not.toHaveBeenCalled();
    expect(redirectMock).not.toHaveBeenCalled();
  });
});

const describeDb = process.env.DATABASE_URL ? describe : describe.skip;
const trackedUserIds = new Set<string>();
const trackedOrganizationIds = new Set<string>();
let emailProvider: StubEmailProvider;

function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}@example.com`;
}

async function makeUser(prefix: string) {
  const db = getDb();
  const id = crypto.randomUUID();
  const email = uniqueEmail(prefix);
  trackedUserIds.add(id);
  const now = new Date();
  await db.insert(user).values({
    id,
    name: `Action ${prefix}`,
    email,
    emailVerified: true,
    image: null,
    createdAt: now,
    updatedAt: now,
  });
  return { id, email, name: `Action ${prefix}` };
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

async function makeOrg(ownerId: string, name: string) {
  const sessionId = await makeSession(ownerId);
  const org = await createOrganizationForUser(ownerId, sessionId, name);
  trackedOrganizationIds.add(org.id);
  return { org, sessionId };
}

async function addMember(
  organizationId: string,
  userId: string,
  role: "owner" | "admin" | "member" = "member",
) {
  await getDb().insert(member).values({
    id: crypto.randomUUID(),
    organizationId,
    userId,
    role,
    createdAt: new Date(),
  });
}

function actAs(
  actor: { id: string; email: string } | null,
  options: { sessionId?: string; emailVerified?: boolean } = {},
) {
  if (!actor) {
    getSessionMock.mockResolvedValue(null);
    return;
  }
  getSessionMock.mockResolvedValue({
    user: {
      id: actor.id,
      name: "Action Actor",
      email: actor.email,
      emailVerified: options.emailVerified ?? true,
    },
    session: {
      id: options.sessionId ?? `mock-session-${actor.id}`,
      userId: actor.id,
    },
  });
}

async function cleanupTestData() {
  if (!process.env.DATABASE_URL) return;
  const db = getDb();
  for (const organizationId of trackedOrganizationIds) {
    await db.delete(organization).where(eq(organization.id, organizationId));
  }
  for (const userId of trackedUserIds) {
    await db.delete(user).where(eq(user.id, userId));
  }
  trackedOrganizationIds.clear();
  trackedUserIds.clear();
}

async function createFixture() {
  const owner = await makeUser("owner");
  const admin = await makeUser("admin");
  const workspaceAdminUser = await makeUser("wsadmin");
  const plainMember = await makeUser("member");
  const outsider = await makeUser("outsider");
  const { org } = await makeOrg(owner.id, "Action Org");
  await addMember(org.id, admin.id, "admin");
  await addMember(org.id, workspaceAdminUser.id, "member");
  await addMember(org.id, plainMember.id, "member");
  const workspaceOne = await createWorkspaceForUser(
    owner.id,
    org.id,
    "Action WS One",
  );
  const workspaceTwo = await createWorkspaceForUser(
    owner.id,
    org.id,
    "Action WS Two",
  );
  await assignWorkspaceAdmin(owner.id, workspaceOne.id, workspaceAdminUser.id);
  return {
    owner,
    admin,
    workspaceAdminUser,
    plainMember,
    outsider,
    org,
    workspaceOne,
    workspaceTwo,
  };
}

async function findWorkspace(organizationId: string, name: string) {
  const [row] = await getDb()
    .select()
    .from(workspace)
    .where(
      and(
        eq(workspace.organizationId, organizationId),
        eq(workspace.name, name),
      ),
    )
    .limit(1);
  if (!row) throw new Error(`Workspace not found: ${name}`);
  return row;
}

async function findProject(workspaceId: string, name: string) {
  const [row] = await getDb()
    .select()
    .from(project)
    .where(and(eq(project.workspaceId, workspaceId), eq(project.name, name)))
    .limit(1);
  if (!row) throw new Error(`Project not found: ${name}`);
  return row;
}

async function findTeam(organizationId: string, name: string) {
  const [row] = await getDb()
    .select()
    .from(team)
    .where(and(eq(team.organizationId, organizationId), eq(team.name, name)))
    .limit(1);
  if (!row) throw new Error(`Team not found: ${name}`);
  return row;
}

function latestInvitationTokenFor(email: string): string {
  const messages = emailProvider.messages.filter(
    (message) =>
      message.to === email &&
      message.subject.startsWith("Join ") &&
      message.subject.endsWith(" on Podium"),
  );
  expect(messages.length).toBeGreaterThan(0);
  const match = /\/invitations\/([A-Za-z0-9_-]+)/.exec(messages.at(-1)!.text);
  expect(match).toBeTruthy();
  return decodeURIComponent(match![1]);
}

async function findInvitationByEmail(organizationId: string, email: string) {
  const [row] = await getDb()
    .select()
    .from(invitation)
    .where(
      and(
        eq(invitation.organizationId, organizationId),
        eq(invitation.email, email),
      ),
    )
    .limit(1);
  if (!row) throw new Error(`Invitation not found: ${email}`);
  return row;
}

async function findPendingTransfer(organizationId: string, toUserId: string) {
  const [row] = await getDb()
    .select()
    .from(ownershipTransfer)
    .where(
      and(
        eq(ownershipTransfer.organizationId, organizationId),
        eq(ownershipTransfer.toUserId, toUserId),
        eq(ownershipTransfer.status, "pending"),
      ),
    )
    .limit(1);
  return row;
}

describeDb("server actions with a real database", () => {
  beforeEach(() => {
    getSessionMock.mockReset();
    revalidatePathMock.mockReset();
    redirectMock.mockClear();
    emailProvider = new StubEmailProvider();
    setEmailProvider(emailProvider);
  });

  afterEach(async () => {
    setEmailProvider(null);
    await cleanupTestData();
  });

  afterAll(async () => {
    setEmailProvider(null);
    await cleanupTestData();
    await getDb().$client.end();
  });

  it("enforces authorization for organization, workspace, project, and team actions", async () => {
    const db = getDb();
    const founder = await makeUser("founder");
    const founderSession = await makeSession(founder.id);
    actAs(founder, { sessionId: founderSession });
    const createdOrgState = await runAction(createOrganizationAction, {
      name: "Action Founder Org",
    });
    expect(createdOrgState.status).toBe("success");
    expect(createdOrgState.message).toContain("Action Founder Org");
    const founderOrgs = await getUserOrganizations(founder.id);
    expect(founderOrgs).toHaveLength(1);
    expect(founderOrgs[0].role).toBe("owner");
    trackedOrganizationIds.add(founderOrgs[0].organization.id);
    const [founderSessionRow] = await db
      .select()
      .from(session)
      .where(eq(session.id, founderSession));
    expect(founderSessionRow.activeOrganizationId).toBe(
      founderOrgs[0].organization.id,
    );
    actAs(founder);
    const invalidOrg = await runAction(createOrganizationAction, { name: " " });
    expect(invalidOrg).toMatchObject({
      status: "error",
      message: "Name is required.",
    });

    const fixture = await createFixture();
    const {
      org,
      workspaceOne,
      workspaceTwo,
      owner,
      admin,
      workspaceAdminUser,
      plainMember,
    } = fixture;

    actAs(plainMember);
    const memberCreateWorkspace = await runAction(createWorkspaceAction, {
      organizationId: org.id,
      name: "Denied Workspace",
    });
    expect(memberCreateWorkspace.status).toBe("error");
    expect(memberCreateWorkspace.message).toMatch(
      /Only organization owners and admins can create workspaces/,
    );

    actAs(workspaceAdminUser);
    const wsAdminCreateWorkspace = await runAction(createWorkspaceAction, {
      organizationId: org.id,
      name: "Denied Workspace Two",
    });
    expect(wsAdminCreateWorkspace.status).toBe("error");

    actAs(admin);
    const adminCreateWorkspace = await runAction(createWorkspaceAction, {
      organizationId: org.id,
      name: "Admin Workspace",
    });
    expect(adminCreateWorkspace.status).toBe("success");
    expect(await findWorkspace(org.id, "Admin Workspace")).toBeTruthy();

    actAs(plainMember);
    const memberRenameWorkspace = await runAction(renameWorkspaceAction, {
      workspaceId: workspaceOne.id,
      name: "Denied Rename",
    });
    expect(memberRenameWorkspace.status).toBe("error");
    expect(memberRenameWorkspace.message).toMatch(
      /don't have permission to update this workspace/,
    );

    actAs(workspaceAdminUser);
    const wsAdminRenameWorkspace = await runAction(renameWorkspaceAction, {
      workspaceId: workspaceOne.id,
      name: "Renamed Action WS One",
    });
    expect(wsAdminRenameWorkspace.status).toBe("success");
    expect((await findWorkspace(org.id, "Renamed Action WS One"))?.slug).toBe(
      workspaceOne.slug,
    );

    const wsDelete = await createWorkspaceForUser(
      owner.id,
      org.id,
      "Delete Workspace",
    );
    await createProjectForUser(owner.id, wsDelete.id, "Delete WS Project");
    actAs(plainMember);
    const memberDeleteWorkspace = await runAction(deleteWorkspaceAction, {
      workspaceId: wsDelete.id,
    });
    expect(memberDeleteWorkspace.status).toBe("error");
    expect(memberDeleteWorkspace.message).toMatch(
      /don't have permission to delete this workspace/,
    );

    actAs(workspaceAdminUser);
    const unassignedDelete = await runAction(deleteWorkspaceAction, {
      workspaceId: wsDelete.id,
    });
    expect(unassignedDelete.status).toBe("error");

    await assignWorkspaceAdmin(owner.id, wsDelete.id, workspaceAdminUser.id);
    actAs(workspaceAdminUser);
    const assignedDelete = await runAction(deleteWorkspaceAction, {
      workspaceId: wsDelete.id,
    });
    expect(assignedDelete.status).toBe("success");
    expect(
      await db.select().from(workspace).where(eq(workspace.id, wsDelete.id)),
    ).toEqual([]);

    actAs(plainMember);
    const memberCreateProject = await runAction(createProjectAction, {
      workspaceId: workspaceOne.id,
      name: "Denied Project",
    });
    expect(memberCreateProject.status).toBe("error");
    expect(memberCreateProject.message).toMatch(
      /don't have permission to create projects in this workspace/,
    );

    actAs(workspaceAdminUser);
    const wsAdminCreateProject = await runAction(createProjectAction, {
      workspaceId: workspaceOne.id,
      name: "Action Project One",
    });
    expect(wsAdminCreateProject.status).toBe("success");
    const projectOne = await findProject(workspaceOne.id, "Action Project One");
    expect(projectOne).toBeTruthy();
    expect(
      (
        await runAction(createProjectAction, {
          workspaceId: workspaceTwo.id,
          name: "Out Of Scope Project",
        })
      ).status,
    ).toBe("error");

    actAs(plainMember);
    const memberRenameProject = await runAction(renameProjectAction, {
      projectId: projectOne.id,
      name: "Denied Project Rename",
    });
    expect(memberRenameProject.status).toBe("error");
    expect(memberRenameProject.message).toMatch(
      /don't have permission to update this project/,
    );

    actAs(workspaceAdminUser);
    const wsAdminRenameProject = await runAction(renameProjectAction, {
      projectId: projectOne.id,
      name: "Renamed Action Project One",
    });
    expect(wsAdminRenameProject.status).toBe("success");
    const renamedProject = await findProject(
      workspaceOne.id,
      "Renamed Action Project One",
    );
    expect(renamedProject?.slug).toBe(projectOne.slug);

    await runAction(createProjectAction, {
      workspaceId: workspaceOne.id,
      name: "Delete Action Project",
    });
    const projectDelete = await findProject(
      workspaceOne.id,
      "Delete Action Project",
    );
    actAs(plainMember);
    const memberDeleteProject = await runAction(deleteProjectAction, {
      projectId: projectDelete.id,
    });
    expect(memberDeleteProject.status).toBe("error");
    expect(memberDeleteProject.message).toMatch(
      /don't have permission to delete this project/,
    );
    actAs(workspaceAdminUser);
    const wsAdminDeleteProject = await runAction(deleteProjectAction, {
      projectId: projectDelete.id,
    });
    expect(wsAdminDeleteProject.status).toBe("success");
    expect(
      await db.select().from(project).where(eq(project.id, projectDelete.id)),
    ).toEqual([]);

    actAs(plainMember);
    const memberCreateTeam = await runAction(createTeamAction, {
      organizationId: org.id,
      name: "Denied Team",
    });
    expect(memberCreateTeam.status).toBe("error");
    expect(memberCreateTeam.message).toMatch(
      /don't have permission to manage teams/,
    );

    actAs(workspaceAdminUser);
    const wsAdminCreateTeam = await runAction(createTeamAction, {
      organizationId: org.id,
      name: "Action Team",
    });
    expect(wsAdminCreateTeam.status).toBe("success");
    const actionTeam = await findTeam(org.id, "Action Team");
    expect(actionTeam).toBeTruthy();

    actAs(plainMember);
    const memberRenameTeam = await runAction(renameTeamAction, {
      teamId: actionTeam.id,
      name: "Denied Team Rename",
    });
    expect(memberRenameTeam.status).toBe("error");
    actAs(workspaceAdminUser);
    const wsAdminRenameTeam = await runAction(renameTeamAction, {
      teamId: actionTeam.id,
      name: "Action Team Renamed",
    });
    expect(wsAdminRenameTeam.status).toBe("success");
    expect(await findTeam(org.id, "Action Team Renamed")).toBeTruthy();

    await runAction(createTeamAction, {
      organizationId: org.id,
      name: "Delete Action Team",
    });
    const teamToDelete = await findTeam(org.id, "Delete Action Team");
    actAs(plainMember);
    expect(
      (
        await runAction(deleteTeamAction, {
          teamId: teamToDelete.id,
        })
      ).status,
    ).toBe("error");
    actAs(workspaceAdminUser);
    const wsAdminDeleteTeam = await runAction(deleteTeamAction, {
      teamId: teamToDelete.id,
    });
    expect(wsAdminDeleteTeam.status).toBe("success");
    expect(
      await db.select().from(team).where(eq(team.id, teamToDelete.id)),
    ).toEqual([]);
  });

  it("enforces authorization for grant actions and validates grant rules", async () => {
    const db = getDb();
    const fixture = await createFixture();
    const {
      org,
      workspaceOne,
      workspaceTwo,
      owner,
      workspaceAdminUser,
      plainMember,
    } = fixture;
    const projectOne = await createProjectForUser(
      owner.id,
      workspaceOne.id,
      "Grant Project One",
    );
    const projectTwo = await createProjectForUser(
      owner.id,
      workspaceOne.id,
      "Grant Project Two",
    );
    const grantTeam = await createTeamForUser(
      owner.id,
      org.id,
      "Grant Action Team",
    );

    actAs(plainMember);
    const memberSetGrant = await runAction(setTeamGrantAction, {
      teamId: grantTeam.id,
      scopeType: "workspace",
      scopeId: workspaceOne.id,
      role: "viewer",
    });
    expect(memberSetGrant.status).toBe("error");
    expect(memberSetGrant.message).toMatch(
      /don't have permission to manage grants for this scope/,
    );

    actAs(workspaceAdminUser);
    const wsAdminWorkspaceGrant = await runAction(setTeamGrantAction, {
      teamId: grantTeam.id,
      scopeType: "workspace",
      scopeId: workspaceOne.id,
      role: "viewer",
    });
    expect(wsAdminWorkspaceGrant.status).toBe("success");
    const [workspaceGrant] = await db
      .select()
      .from(accessGrant)
      .where(
        and(
          eq(accessGrant.teamId, grantTeam.id),
          eq(accessGrant.scopeType, "workspace"),
          eq(accessGrant.scopeId, workspaceOne.id),
        ),
      );
    expect(workspaceGrant?.role).toBe("viewer");

    const wsAdminOutOfScope = await runAction(setTeamGrantAction, {
      teamId: grantTeam.id,
      scopeType: "workspace",
      scopeId: workspaceTwo.id,
      role: "viewer",
    });
    expect(wsAdminOutOfScope.status).toBe("error");
    expect(wsAdminOutOfScope.message).toMatch(
      /don't have permission to manage grants for this scope/,
    );

    const wsAdminProjectGrant = await runAction(setTeamGrantAction, {
      teamId: grantTeam.id,
      scopeType: "project",
      scopeId: projectOne.id,
      role: "editor",
    });
    expect(wsAdminProjectGrant.status).toBe("success");
    const [projectGrant] = await db
      .select()
      .from(accessGrant)
      .where(
        and(
          eq(accessGrant.teamId, grantTeam.id),
          eq(accessGrant.scopeType, "project"),
          eq(accessGrant.scopeId, projectOne.id),
        ),
      );
    expect(projectGrant?.role).toBe("editor");

    actAs(owner);
    const invalidRole = await runAction(setTeamGrantAction, {
      teamId: grantTeam.id,
      scopeType: "workspace",
      scopeId: workspaceOne.id,
      role: "admin",
    });
    expect(invalidRole.status).toBe("error");
    expect(invalidRole.message).toMatch(/Grant role must be editor or viewer/);

    const noOpGrant = await runAction(setTeamGrantAction, {
      teamId: grantTeam.id,
      scopeType: "project",
      scopeId: projectTwo.id,
      role: "viewer",
    });
    expect(noOpGrant.status).toBe("error");
    expect(noOpGrant.message).toMatch(/project grant has no effect/);

    const outOfScopeGrant = await setTeamGrantForUser(owner.id, {
      teamId: grantTeam.id,
      scopeType: "workspace",
      scopeId: workspaceTwo.id,
      role: "viewer",
    });

    actAs(plainMember);
    const memberRevoke = await runAction(revokeGrantAction, {
      grantId: projectGrant.id,
    });
    expect(memberRevoke.status).toBe("error");

    actAs(workspaceAdminUser);
    const wsAdminRevokeOutOfScope = await runAction(revokeGrantAction, {
      grantId: outOfScopeGrant.id,
    });
    expect(wsAdminRevokeOutOfScope.status).toBe("error");
    expect(
      await db
        .select()
        .from(accessGrant)
        .where(eq(accessGrant.id, outOfScopeGrant.id)),
    ).toHaveLength(1);

    const wsAdminRevokeProject = await runAction(revokeGrantAction, {
      grantId: projectGrant.id,
    });
    expect(wsAdminRevokeProject.status).toBe("success");
    expect(
      await db
        .select()
        .from(accessGrant)
        .where(eq(accessGrant.id, projectGrant.id)),
    ).toEqual([]);

    actAs(owner);
    const ownerRevoke = await runAction(revokeGrantAction, {
      grantId: outOfScopeGrant.id,
    });
    expect(ownerRevoke.status).toBe("success");
    expect(
      await db
        .select()
        .from(accessGrant)
        .where(eq(accessGrant.id, workspaceGrant.id)),
    ).toHaveLength(1);
  });

  it("enforces workspace-admin and organization-role action authority", async () => {
    const db = getDb();
    const fixture = await createFixture();
    const {
      org,
      workspaceOne,
      workspaceTwo,
      owner,
      admin,
      workspaceAdminUser,
      plainMember,
    } = fixture;
    const memberTwo = await makeUser("member2");
    await addMember(org.id, memberTwo.id, "member");
    const adminTwo = await makeUser("admin2");
    await addMember(org.id, adminTwo.id, "admin");

    actAs(plainMember);
    const memberAssign = await runAction(assignWorkspaceAdminAction, {
      workspaceId: workspaceOne.id,
      userId: memberTwo.id,
    });
    expect(memberAssign.status).toBe("error");
    expect(memberAssign.message).toMatch(
      /Only organization owners and admins can assign workspace admins/,
    );

    actAs(workspaceAdminUser);
    const wsAdminAssign = await runAction(assignWorkspaceAdminAction, {
      workspaceId: workspaceOne.id,
      userId: memberTwo.id,
    });
    expect(wsAdminAssign.status).toBe("error");

    actAs(admin);
    const adminAssign = await runAction(assignWorkspaceAdminAction, {
      workspaceId: workspaceOne.id,
      userId: memberTwo.id,
    });
    expect(adminAssign.status).toBe("success");
    expect(
      await db
        .select()
        .from(workspaceAdmin)
        .where(
          and(
            eq(workspaceAdmin.workspaceId, workspaceOne.id),
            eq(workspaceAdmin.userId, memberTwo.id),
          ),
        ),
    ).toHaveLength(1);

    actAs(owner);
    const ownerMoveAdmin = await runAction(assignWorkspaceAdminAction, {
      workspaceId: workspaceTwo.id,
      userId: admin.id,
    });
    expect(ownerMoveAdmin.status).toBe("success");
    expect(ownerMoveAdmin.message).toContain("moved to workspace admin");
    expect(await getOrgRole(admin.id, org.id)).toBe("member");
    expect(
      await db
        .select()
        .from(workspaceAdmin)
        .where(
          and(
            eq(workspaceAdmin.workspaceId, workspaceTwo.id),
            eq(workspaceAdmin.userId, admin.id),
          ),
        ),
    ).toHaveLength(1);

    actAs(workspaceAdminUser);
    const wsAdminRemoveOther = await runAction(removeWorkspaceAdminAction, {
      workspaceId: workspaceOne.id,
      userId: memberTwo.id,
    });
    expect(wsAdminRemoveOther.status).toBe("error");
    expect(wsAdminRemoveOther.message).toMatch(
      /don't have permission to remove this workspace admin assignment/,
    );

    actAs(owner);
    const ownerRemove = await runAction(removeWorkspaceAdminAction, {
      workspaceId: workspaceOne.id,
      userId: memberTwo.id,
    });
    expect(ownerRemove.status).toBe("success");

    actAs(workspaceAdminUser);
    const selfRemove = await runAction(removeWorkspaceAdminAction, {
      workspaceId: workspaceOne.id,
      userId: workspaceAdminUser.id,
    });
    expect(selfRemove.status).toBe("success");
    expect(
      await db
        .select()
        .from(workspaceAdmin)
        .where(
          and(
            eq(workspaceAdmin.workspaceId, workspaceOne.id),
            eq(workspaceAdmin.userId, workspaceAdminUser.id),
          ),
        ),
    ).toEqual([]);

    actAs(adminTwo);
    const adminPromote = await runAction(promoteOrganizationAdminAction, {
      organizationId: org.id,
      userId: memberTwo.id,
    });
    expect(adminPromote.status).toBe("error");
    expect(adminPromote.message).toMatch(
      /Only organization owners can manage organization admins/,
    );
    actAs(plainMember);
    expect(
      (
        await runAction(promoteOrganizationAdminAction, {
          organizationId: org.id,
          userId: memberTwo.id,
        })
      ).status,
    ).toBe("error");

    actAs(owner);
    const ownerPromote = await runAction(promoteOrganizationAdminAction, {
      organizationId: org.id,
      userId: memberTwo.id,
    });
    expect(ownerPromote.status).toBe("success");
    expect(await getOrgRole(memberTwo.id, org.id)).toBe("admin");

    actAs(adminTwo);
    const adminDemote = await runAction(demoteOrganizationAdminAction, {
      organizationId: org.id,
      userId: memberTwo.id,
    });
    expect(adminDemote.status).toBe("error");
    actAs(owner);
    const ownerDemote = await runAction(demoteOrganizationAdminAction, {
      organizationId: org.id,
      userId: memberTwo.id,
    });
    expect(ownerDemote.status).toBe("success");
    expect(await getOrgRole(memberTwo.id, org.id)).toBe("member");

    actAs(adminTwo);
    const adminSelfDemote = await runAction(selfDemoteOrganizationRoleAction, {
      organizationId: org.id,
    });
    expect(adminSelfDemote.status).toBe("success");
    expect(await getOrgRole(adminTwo.id, org.id)).toBe("member");

    actAs(owner);
    const soleOwnerSelfDemote = await runAction(
      selfDemoteOrganizationRoleAction,
      { organizationId: org.id },
    );
    expect(soleOwnerSelfDemote.status).toBe("error");
    expect(soleOwnerSelfDemote.message).toMatch(
      /last organization owner cannot step down/,
    );

    const secondOwner = await makeUser("owner2");
    await addMember(org.id, secondOwner.id, "owner");
    actAs(owner);
    const ownerSelfDemote = await runAction(selfDemoteOrganizationRoleAction, {
      organizationId: org.id,
    });
    expect(ownerSelfDemote.status).toBe("success");
    expect(await getOrgRole(owner.id, org.id)).toBe("member");
  });

  it("enforces kick, leave, and notification dismissal actions", async () => {
    const db = getDb();
    const fixture = await createFixture();
    const { org, workspaceOne, owner, admin, workspaceAdminUser, plainMember } =
      fixture;
    const kickTarget = await makeUser("kicktarget");
    await addMember(org.id, kickTarget.id, "member");
    await assignWorkspaceAdmin(owner.id, workspaceOne.id, kickTarget.id);

    actAs(workspaceAdminUser);
    const wsAdminKick = await runAction(kickOrganizationMemberAction, {
      organizationId: org.id,
      userId: plainMember.id,
    });
    expect(wsAdminKick.status).toBe("error");
    expect(wsAdminKick.message).toMatch(
      /Only organization owners and admins can remove members/,
    );
    actAs(plainMember);
    expect(
      (
        await runAction(kickOrganizationMemberAction, {
          organizationId: org.id,
          userId: workspaceAdminUser.id,
        })
      ).status,
    ).toBe("error");

    actAs(owner);
    const ownerKickAdmin = await runAction(kickOrganizationMemberAction, {
      organizationId: org.id,
      userId: admin.id,
    });
    expect(ownerKickAdmin.status).toBe("error");
    expect(ownerKickAdmin.message).toMatch(/must be demoted to member/);

    actAs(admin);
    const adminKickMember = await runAction(kickOrganizationMemberAction, {
      organizationId: org.id,
      userId: kickTarget.id,
    });
    expect(adminKickMember.status).toBe("success");
    expect(await getOrgRole(kickTarget.id, org.id)).toBeNull();
    expect(
      await db
        .select()
        .from(workspaceAdmin)
        .where(eq(workspaceAdmin.userId, kickTarget.id)),
    ).toEqual([]);

    actAs(admin);
    const adminLeave = await runAction(leaveOrganizationAction, {
      organizationId: org.id,
    });
    expect(adminLeave.status).toBe("error");
    expect(adminLeave.message).toMatch(
      /Step down to organization member before leaving/,
    );

    actAs(workspaceAdminUser);
    const wsAdminLeave = await runAction(leaveOrganizationAction, {
      organizationId: org.id,
    });
    expect(wsAdminLeave.status).toBe("error");
    expect(wsAdminLeave.message).toMatch(
      /Remove your workspace admin assignments/,
    );

    const leaver = await makeUser("leaver");
    await addMember(org.id, leaver.id, "member");
    actAs(leaver);
    const memberLeave = await runAction(leaveOrganizationAction, {
      organizationId: org.id,
    });
    expect(memberLeave.status).toBe("success");
    expect(await getOrgRole(leaver.id, org.id)).toBeNull();

    const notificationRows = await getUnreadNotifications(
      workspaceAdminUser.id,
    );
    expect(notificationRows.length).toBeGreaterThan(0);
    const notificationId = notificationRows[0].id;
    actAs(plainMember);
    const otherDismiss = await runAction(dismissNotificationAction, {
      notificationId,
    });
    expect(otherDismiss.status).toBe("error");
    expect(otherDismiss.message).toBe("Notification not found.");
    actAs(workspaceAdminUser);
    const ownDismiss = await runAction(dismissNotificationAction, {
      notificationId,
    });
    expect(ownDismiss.status).toBe("success");
    const [dismissed] = await db
      .select()
      .from(userNotification)
      .where(eq(userNotification.id, notificationId));
    expect(dismissed.readAt).not.toBeNull();
  });

  it("enforces invitation action authority and lifecycle rules", async () => {
    const db = getDb();
    const fixture = await createFixture();
    const { org, owner, admin, workspaceAdminUser, plainMember } = fixture;
    const invitee = await makeUser("invitee");
    const wrongUser = await makeUser("wronguser");
    const expiredUser = await makeUser("expireduser");
    const revokeTargetEmail = uniqueEmail("revoke-target");

    actAs(workspaceAdminUser);
    const wsAdminCreateInvite = await runAction(createInvitationAction, {
      organizationId: org.id,
      email: invitee.email,
    });
    expect(wsAdminCreateInvite.status).toBe("error");
    expect(wsAdminCreateInvite.message).toMatch(
      /Only organization owners and admins can manage organization invitations/,
    );

    actAs(owner);
    const invalidEmailInvite = await runAction(createInvitationAction, {
      organizationId: org.id,
      email: "not-an-email",
    });
    expect(invalidEmailInvite.status).toBe("error");
    expect(invalidEmailInvite.message).toBe("Enter a valid email address.");

    const createdInvite = await runAction(createInvitationAction, {
      organizationId: org.id,
      email: invitee.email,
    });
    expect(createdInvite.status).toBe("success");
    expect(createdInvite.message).toContain(invitee.email);
    const inviteeInvitation = await findInvitationByEmail(
      org.id,
      invitee.email,
    );
    expect(inviteeInvitation?.status).toBe("pending");

    const duplicateInvite = await runAction(createInvitationAction, {
      organizationId: org.id,
      email: invitee.email,
    });
    expect(duplicateInvite.status).toBe("error");
    expect(duplicateInvite.message).toMatch(
      /pending invitation already exists/,
    );

    const existingMemberInvite = await runAction(createInvitationAction, {
      organizationId: org.id,
      email: plainMember.email,
    });
    expect(existingMemberInvite.status).toBe("error");
    expect(existingMemberInvite.message).toMatch(
      /already belongs to an organization member/,
    );

    actAs(admin);
    const adminCreatedInvite = await runAction(createInvitationAction, {
      organizationId: org.id,
      email: revokeTargetEmail,
    });
    expect(adminCreatedInvite.status).toBe("success");
    const revokeInvitation = await findInvitationByEmail(
      org.id,
      revokeTargetEmail,
    );

    actAs(workspaceAdminUser);
    const wsAdminResend = await runAction(resendInvitationAction, {
      invitationId: inviteeInvitation.id,
    });
    expect(wsAdminResend.status).toBe("error");

    actAs(owner);
    const immediateResend = await runAction(resendInvitationAction, {
      invitationId: inviteeInvitation.id,
    });
    expect(immediateResend.status).toBe("error");
    expect(immediateResend.message).toMatch(/Please wait/);
    expect(immediateResend.retryAfterSeconds).toBeGreaterThan(0);

    await db
      .update(invitation)
      .set({ lastSentAt: new Date(Date.now() - 120_000) })
      .where(eq(invitation.id, inviteeInvitation.id));
    const oldTokenHash = inviteeInvitation.tokenHash;
    const resent = await runAction(resendInvitationAction, {
      invitationId: inviteeInvitation.id,
    });
    expect(resent.status).toBe("success");
    const [afterResend] = await db
      .select()
      .from(invitation)
      .where(eq(invitation.id, inviteeInvitation.id));
    expect(afterResend.tokenHash).not.toBe(oldTokenHash);

    actAs(workspaceAdminUser);
    const wsAdminRevoke = await runAction(revokeInvitationAction, {
      invitationId: revokeInvitation.id,
    });
    expect(wsAdminRevoke.status).toBe("error");
    actAs(admin);
    const adminRevoke = await runAction(revokeInvitationAction, {
      invitationId: revokeInvitation.id,
    });
    expect(adminRevoke.status).toBe("success");
    const [revokedRow] = await db
      .select()
      .from(invitation)
      .where(eq(invitation.id, revokeInvitation.id));
    expect(revokedRow.status).toBe("revoked");

    const inviteeToken = latestInvitationTokenFor(invitee.email);
    const inviteeSessionId = await makeSession(invitee.id);
    actAs(invitee, { sessionId: inviteeSessionId });
    await expect(
      runAction(acceptInvitationAction, { token: inviteeToken }),
    ).rejects.toThrow("NEXT_REDIRECT:/dashboard");
    expect(await getOrgRole(invitee.id, org.id)).toBe("member");
    const [inviteeSessionRow] = await db
      .select()
      .from(session)
      .where(eq(session.id, inviteeSessionId));
    expect(inviteeSessionRow.activeOrganizationId).toBe(org.id);
    const [acceptedInvitation] = await db
      .select()
      .from(invitation)
      .where(eq(invitation.id, inviteeInvitation.id));
    expect(acceptedInvitation.status).toBe("accepted");

    actAs(owner);
    const wrongInvite = await runAction(createInvitationAction, {
      organizationId: org.id,
      email: wrongUser.email,
    });
    expect(wrongInvite.status).toBe("success");
    actAs(invitee);
    const mismatch = await runAction(acceptInvitationAction, {
      token: latestInvitationTokenFor(wrongUser.email),
    });
    expect(mismatch.status).toBe("error");
    expect(mismatch.message).toMatch(/was sent to/);
    expect(await getOrgRole(wrongUser.id, org.id)).toBeNull();

    actAs(owner);
    const expiredInvite = await runAction(createInvitationAction, {
      organizationId: org.id,
      email: expiredUser.email,
    });
    expect(expiredInvite.status).toBe("success");
    const expiredInvitation = await findInvitationByEmail(
      org.id,
      expiredUser.email,
    );
    await db
      .update(invitation)
      .set({ expiresAt: new Date(Date.now() - 1_000) })
      .where(eq(invitation.id, expiredInvitation.id));
    actAs(expiredUser);
    const expiredAccept = await runAction(acceptInvitationAction, {
      token: latestInvitationTokenFor(expiredUser.email),
    });
    expect(expiredAccept.status).toBe("error");
    expect(expiredAccept.message).toMatch(/invalid or has expired/);
    expect(await getOrgRole(expiredUser.id, org.id)).toBeNull();
  });

  it("enforces ownership transfer and organization deletion actions", async () => {
    const db = getDb();
    const fixture = await createFixture();
    const { org, owner, admin, workspaceOne, plainMember } = fixture;
    const memberTwo = await makeUser("transfer2");
    await addMember(org.id, memberTwo.id, "member");
    const memberThree = await makeUser("transfer3");
    await addMember(org.id, memberThree.id, "member");

    actAs(admin);
    const adminRequestTransfer = await runAction(
      requestOwnershipTransferAction,
      { organizationId: org.id, userId: plainMember.id },
    );
    expect(adminRequestTransfer.status).toBe("error");
    expect(adminRequestTransfer.message).toMatch(
      /Only organization owners can request an ownership transfer/,
    );
    actAs(plainMember);
    expect(
      (
        await runAction(requestOwnershipTransferAction, {
          organizationId: org.id,
          userId: memberTwo.id,
        })
      ).status,
    ).toBe("error");

    actAs(owner);
    const requested = await runAction(requestOwnershipTransferAction, {
      organizationId: org.id,
      userId: plainMember.id,
    });
    expect(requested.status).toBe("success");
    const transfer = await findPendingTransfer(org.id, plainMember.id);
    expect(transfer).toBeTruthy();
    if (!transfer) throw new Error("Expected pending transfer");
    expect(
      (await getUnreadNotifications(plainMember.id)).some(
        (row) => row.type === "ownership_transfer_requested",
      ),
    ).toBe(true);

    const duplicateTransfer = await runAction(requestOwnershipTransferAction, {
      organizationId: org.id,
      userId: plainMember.id,
    });
    expect(duplicateTransfer.status).toBe("error");
    expect(duplicateTransfer.message).toMatch(/pending ownership transfer/);

    actAs(admin);
    const wrongAccept = await runAction(acceptOwnershipTransferAction, {
      transferId: transfer.id,
    });
    expect(wrongAccept.status).toBe("error");
    expect(wrongAccept.message).toMatch(/Only the invited member can accept/);

    actAs(plainMember);
    const accepted = await runAction(acceptOwnershipTransferAction, {
      transferId: transfer.id,
    });
    expect(accepted.status).toBe("success");
    expect(accepted.message).toContain("You are now an owner");
    expect(await getOrgRole(plainMember.id, org.id)).toBe("owner");

    actAs(owner);
    expect(
      (
        await runAction(requestOwnershipTransferAction, {
          organizationId: org.id,
          userId: memberTwo.id,
        })
      ).status,
    ).toBe("success");
    const declineTransfer = await findPendingTransfer(org.id, memberTwo.id);
    expect(declineTransfer).toBeTruthy();
    if (!declineTransfer) throw new Error("Expected pending transfer");
    actAs(admin);
    const wrongDecline = await runAction(declineOwnershipTransferAction, {
      transferId: declineTransfer.id,
    });
    expect(wrongDecline.status).toBe("error");
    actAs(memberTwo);
    const declined = await runAction(declineOwnershipTransferAction, {
      transferId: declineTransfer.id,
    });
    expect(declined.status).toBe("success");
    expect(await findPendingTransfer(org.id, memberTwo.id)).toBeUndefined();

    actAs(owner);
    expect(
      (
        await runAction(requestOwnershipTransferAction, {
          organizationId: org.id,
          userId: memberThree.id,
        })
      ).status,
    ).toBe("success");
    const cancelTransfer = await findPendingTransfer(org.id, memberThree.id);
    expect(cancelTransfer).toBeTruthy();
    if (!cancelTransfer) throw new Error("Expected pending transfer");
    actAs(admin);
    const nonOwnerCancel = await runAction(cancelOwnershipTransferAction, {
      transferId: cancelTransfer.id,
    });
    expect(nonOwnerCancel.status).toBe("error");
    expect(nonOwnerCancel.message).toMatch(
      /Only organization owners can cancel/,
    );
    actAs(owner);
    const ownerCancel = await runAction(cancelOwnershipTransferAction, {
      transferId: cancelTransfer.id,
    });
    expect(ownerCancel.status).toBe("success");
    expect(
      await db
        .select()
        .from(ownershipTransfer)
        .where(eq(ownershipTransfer.id, cancelTransfer.id)),
    ).toMatchObject([{ status: "cancelled" }]);

    actAs(admin);
    const nonOwnerDelete = await runAction(deleteOrganizationAction, {
      organizationId: org.id,
      confirmationName: org.name,
    });
    expect(nonOwnerDelete.status).toBe("error");
    expect(nonOwnerDelete.message).toMatch(
      /Only organization owners can delete the organization/,
    );

    actAs(owner);
    const wrongConfirmation = await runAction(deleteOrganizationAction, {
      organizationId: org.id,
      confirmationName: "wrong name",
    });
    expect(wrongConfirmation.status).toBe("error");
    expect(wrongConfirmation.message).toMatch(
      /confirmation name does not match/,
    );
    const deleted = await runAction(deleteOrganizationAction, {
      organizationId: org.id,
      confirmationName: org.name,
    });
    expect(deleted.status).toBe("success");
    expect(
      await db.select().from(organization).where(eq(organization.id, org.id)),
    ).toEqual([]);
    expect(
      await db
        .select()
        .from(workspaceAdmin)
        .where(eq(workspaceAdmin.workspaceId, workspaceOne.id)),
    ).toEqual([]);
  });

  it("loads teams page data for owners and workspace admins only", async () => {
    const fixture = await createFixture();
    actAs(fixture.owner);
    const created = await runAction(createTeamAction, {
      organizationId: fixture.org.id,
      name: "Platform Agents",
    });
    expect(created.status).toBe("success");

    await expect(
      getTeamsPageData(fixture.owner.id, fixture.org.id),
    ).resolves.toMatchObject({
      organization: { id: fixture.org.id },
      teams: [{ name: "Platform Agents" }],
    });
    await expect(
      getTeamsPageData(fixture.workspaceAdminUser.id, fixture.org.id),
    ).resolves.toMatchObject({
      organization: { id: fixture.org.id },
      teams: [{ name: "Platform Agents" }],
    });
    await expect(
      getTeamsPageData(fixture.owner.id, "stale-organization-id"),
    ).resolves.toMatchObject({
      organization: { id: fixture.org.id },
    });
    await expect(
      getTeamsPageData(fixture.plainMember.id, fixture.org.id),
    ).resolves.toBeNull();
    await expect(
      getTeamsPageData(fixture.outsider.id, fixture.org.id),
    ).resolves.toBeNull();
  });
});
