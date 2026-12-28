import { and, eq, inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";

import { getAuth } from "../src/lib/auth";
import {
  AuthorizationError,
  assignWorkspaceAdmin,
  createOrganizationForUser,
  createTeamForUser,
  createWorkspaceForUser,
  getOrgRole,
  getWorkspaceAccess,
} from "../src/lib/auth/authorization";
import { getDashboardData } from "../src/lib/auth/dashboard";
import {
  AuthValidationError,
  INVITATION_RESEND_COOLDOWN_SECONDS,
  ORGANIZATION_INVITATION_TTL_SECONDS,
} from "../src/lib/auth/credentials";
import {
  INVALID_OR_EXPIRED_INVITATION_MESSAGE,
  acceptOrganizationInvitation,
  createOrganizationInvitation,
  getInvitationPreview,
  getPendingInvitations,
  resendOrganizationInvitation,
  revokeOrganizationInvitation,
} from "../src/lib/auth/invitations";
import { hashToken } from "../src/lib/auth/tokens";
import { runExpiredCleanup } from "../src/lib/cleanup";
import { getDb } from "../src/lib/db";
import {
  invitation,
  member,
  organization,
  session,
  user,
  verification,
  workspaceAdmin,
} from "../src/lib/db/schema";
import { setEmailProvider } from "../src/lib/email/provider";
import { StubEmailProvider } from "../src/lib/email/stub-provider";
import type { EmailMessage } from "../src/lib/email/types";

const describeDb = process.env.DATABASE_URL ? describe : describe.skip;

const trackedUserIds = new Set<string>();
const trackedOrganizationIds = new Set<string>();
const trackedEmails = new Set<string>();
const trackedVerificationIds = new Set<string>();

let emailProvider: StubEmailProvider;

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

async function makeOrg(ownerId: string, name: string) {
  const db = getDb();
  const sessionId = crypto.randomUUID();
  await db.insert(session).values({
    id: sessionId,
    token: crypto.randomUUID(),
    userId: ownerId,
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });
  const org = await createOrganizationForUser(ownerId, sessionId, name);
  trackedOrganizationIds.add(org.id);
  return { org, sessionId };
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

function invitationEmails(): EmailMessage[] {
  return emailProvider.messages.filter(
    (message) =>
      message.subject.startsWith("Join ") &&
      message.subject.endsWith(" on Podium"),
  );
}

function latestInvitationEmail(): {
  to: string;
  token: string;
  message: EmailMessage;
} {
  const messages = invitationEmails();
  expect(messages.length).toBeGreaterThan(0);
  const message = messages.at(-1)!;
  const match = /\/invitations\/([A-Za-z0-9_-]+)/.exec(message.text);
  expect(match).toBeTruthy();
  return {
    to: message.to,
    token: decodeURIComponent(match![1]),
    message,
  };
}

async function cleanupTestData() {
  if (!process.env.DATABASE_URL) return;
  const db = getDb();
  if (trackedOrganizationIds.size > 0) {
    await db
      .delete(organization)
      .where(inArray(organization.id, [...trackedOrganizationIds]));
  }
  if (trackedVerificationIds.size > 0) {
    await db
      .delete(verification)
      .where(inArray(verification.id, [...trackedVerificationIds]));
  }
  if (trackedUserIds.size > 0) {
    await db.delete(user).where(inArray(user.id, [...trackedUserIds]));
  }
  trackedUserIds.clear();
  trackedOrganizationIds.clear();
  trackedEmails.clear();
  trackedVerificationIds.clear();
}

describeDb("organization invitations and access grants", () => {
  beforeEach(() => {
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

  it("serializes concurrent invitation resends so cooldown allows only one send", async () => {
    const db = getDb();
    const owner = await makeUser("resend-owner");
    const { org } = await makeOrg(owner.id, "Resend Race Org");
    const inviteEmail = uniqueEmail("resend-race");
    const created = await createOrganizationInvitation(
      owner.id,
      org.id,
      inviteEmail,
    );
    if (created.status !== "sent") throw new Error("expected sent");
    const now = new Date();
    const stale = new Date(now.getTime() - 120_000);
    await db
      .update(invitation)
      .set({ lastSentAt: stale })
      .where(eq(invitation.id, created.invitation.id));
    const emailCountBefore = invitationEmails().length;

    const results = await Promise.all([
      resendOrganizationInvitation(owner.id, created.invitation.id, now),
      resendOrganizationInvitation(owner.id, created.invitation.id, now),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual([
      "rate_limited",
      "sent",
    ]);
    expect(invitationEmails()).toHaveLength(emailCountBefore + 1);
    const sentResult = results.find(
      (result): result is Extract<typeof result, { status: "sent" }> =>
        result.status === "sent",
    );
    expect(
      sentResult ? await getInvitationPreview(sentResult.token, now) : null,
    ).toMatchObject({ status: "valid" });
    expect(await getInvitationPreview(created.token, now)).toEqual({
      status: "invalid_or_expired",
    });
  });

  it("enforces invitation authority, creation rules, listing, resend rotation/cooldown, and revocation", async () => {
    const db = getDb();
    const owner = await makeUser("owner");
    const { org } = await makeOrg(owner.id, "Invite Org");

    const admin = await makeUser("admin");
    await addMember(org.id, admin.id, "admin");
    const workspaceAdminUser = await makeUser("wsadmin");
    await addMember(org.id, workspaceAdminUser.id, "member");
    const plainMember = await makeUser("plain");
    await addMember(org.id, plainMember.id, "member");
    const outsider = await makeUser("outsider");

    const ws = await createWorkspaceForUser(owner.id, org.id, "Workspace");
    await assignWorkspaceAdmin(owner.id, ws.id, workspaceAdminUser.id);

    const inviteeEmail = uniqueEmail("invitee");
    const secondEmail = uniqueEmail("second");

    await expect(
      createOrganizationInvitation(workspaceAdminUser.id, org.id, inviteeEmail),
    ).rejects.toBeInstanceOf(AuthorizationError);
    await expect(
      createOrganizationInvitation(plainMember.id, org.id, inviteeEmail),
    ).rejects.toBeInstanceOf(AuthorizationError);
    await expect(
      createOrganizationInvitation(outsider.id, org.id, inviteeEmail),
    ).rejects.toBeInstanceOf(AuthorizationError);
    await expect(
      createOrganizationInvitation(owner.id, org.id, "not-an-email"),
    ).rejects.toBeInstanceOf(AuthValidationError);

    const created = await createOrganizationInvitation(
      owner.id,
      org.id,
      `  ${inviteeEmail.toUpperCase()}  `,
    );
    expect(created.status).toBe("sent");
    if (created.status !== "sent") throw new Error("expected sent");
    expect(created.invitation.email).toBe(inviteeEmail);
    expect(created.invitation.role).toBe("member");
    expect(created.organizationName).toBe("Invite Org");
    expect(invitationEmails()).toHaveLength(1);
    const firstMail = latestInvitationEmail();
    expect(firstMail.to).toBe(inviteeEmail);
    expect(firstMail.token).toBe(created.token);
    expect(firstMail.message.text).toContain("24 hours");
    expect(firstMail.message.text).toContain(owner.name);

    const [stored] = await db
      .select()
      .from(invitation)
      .where(eq(invitation.id, created.invitation.id));
    expect(stored.tokenHash).toBe(hashToken(created.token));
    expect(stored.tokenHash).not.toBe(created.token);
    expect(stored.expiresAt.getTime() - stored.createdAt.getTime()).toBe(
      ORGANIZATION_INVITATION_TTL_SECONDS * 1000,
    );
    expect(stored.expiresAt.getTime() - stored.lastSentAt.getTime()).toBe(
      ORGANIZATION_INVITATION_TTL_SECONDS * 1000,
    );

    await expect(
      getPendingInvitations(workspaceAdminUser.id, org.id),
    ).rejects.toBeInstanceOf(AuthorizationError);
    await expect(
      getPendingInvitations(plainMember.id, org.id),
    ).rejects.toBeInstanceOf(AuthorizationError);
    const adminInvitations = await getPendingInvitations(admin.id, org.id);
    expect(adminInvitations.map((row) => row.email)).toEqual([inviteeEmail]);
    expect(adminInvitations[0].inviterName).toBe(owner.name);

    const duplicate = await createOrganizationInvitation(
      admin.id,
      org.id,
      inviteeEmail,
    );
    expect(duplicate).toEqual({ status: "duplicate_pending" });
    expect(invitationEmails()).toHaveLength(1);

    const existingMember = await createOrganizationInvitation(
      owner.id,
      org.id,
      `  ${admin.email.toUpperCase()} `,
    );
    expect(existingMember).toEqual({ status: "already_member" });
    expect(invitationEmails()).toHaveLength(1);

    const existingAccountNotMember = await createOrganizationInvitation(
      owner.id,
      org.id,
      outsider.email,
    );
    expect(existingAccountNotMember.status).toBe("sent");
    expect(invitationEmails()).toHaveLength(2);

    await expect(
      resendOrganizationInvitation(
        workspaceAdminUser.id,
        created.invitation.id,
      ),
    ).rejects.toBeInstanceOf(AuthorizationError);
    await expect(
      revokeOrganizationInvitation(
        workspaceAdminUser.id,
        created.invitation.id,
      ),
    ).rejects.toBeInstanceOf(AuthorizationError);
    await expect(getInvitationPreview(created.token)).resolves.toMatchObject({
      status: "valid",
    });

    const immediate = await resendOrganizationInvitation(
      owner.id,
      created.invitation.id,
    );
    expect(immediate.status).toBe("rate_limited");
    if (immediate.status === "rate_limited") {
      expect(immediate.retryAfterSeconds).toBeGreaterThan(0);
      expect(immediate.retryAfterSeconds).toBeLessThanOrEqual(
        INVITATION_RESEND_COOLDOWN_SECONDS,
      );
    }
    expect(invitationEmails()).toHaveLength(2);

    const resendNow = new Date(stored.lastSentAt.getTime() + 61_000);
    const resent = await resendOrganizationInvitation(
      owner.id,
      created.invitation.id,
      resendNow,
    );
    expect(resent.status).toBe("sent");
    if (resent.status !== "sent") throw new Error("expected sent");
    expect(resent.token).not.toBe(created.token);
    expect(invitationEmails()).toHaveLength(3);
    const resentMail = latestInvitationEmail();
    expect(resentMail.token).toBe(resent.token);
    expect(await getInvitationPreview(created.token)).toEqual({
      status: "invalid_or_expired",
    });
    expect(await getInvitationPreview(resent.token)).toMatchObject({
      status: "valid",
    });

    const [resentRow] = await db
      .select()
      .from(invitation)
      .where(eq(invitation.id, created.invitation.id));
    expect(resentRow.tokenHash).toBe(hashToken(resent.token));
    expect(resentRow.expiresAt.getTime() - resendNow.getTime()).toBe(
      ORGANIZATION_INVITATION_TTL_SECONDS * 1000,
    );
    expect(resentRow.lastSentAt.getTime()).toBe(resendNow.getTime());

    const secondInvite = await createOrganizationInvitation(
      admin.id,
      org.id,
      secondEmail,
    );
    expect(secondInvite.status).toBe("sent");
    if (secondInvite.status !== "sent") throw new Error("expected sent");
    const secondBefore = await db
      .select()
      .from(invitation)
      .where(eq(invitation.id, secondInvite.invitation.id));
    const secondNow = new Date(secondBefore[0].lastSentAt.getTime() + 30_000);
    const secondLimited = await resendOrganizationInvitation(
      owner.id,
      secondInvite.invitation.id,
      secondNow,
    );
    expect(secondLimited.status).toBe("rate_limited");

    const firstAllowedNow = new Date(resendNow.getTime() + 61_000);
    const firstAllowed = await resendOrganizationInvitation(
      owner.id,
      created.invitation.id,
      firstAllowedNow,
    );
    expect(firstAllowed.status).toBe("sent");

    const beforeFailure = await db
      .select()
      .from(invitation)
      .where(eq(invitation.id, created.invitation.id));
    const failureNow = new Date(firstAllowedNow.getTime() + 61_000);
    emailProvider.failNext(new Error("smtp down"));
    const failedResend = await resendOrganizationInvitation(
      owner.id,
      created.invitation.id,
      failureNow,
    );
    expect(failedResend).toEqual({ status: "send_failed" });
    const afterFailure = await db
      .select()
      .from(invitation)
      .where(eq(invitation.id, created.invitation.id));
    expect(afterFailure[0].tokenHash).toBe(beforeFailure[0].tokenHash);
    expect(afterFailure[0].expiresAt.getTime()).toBe(
      beforeFailure[0].expiresAt.getTime(),
    );
    expect(afterFailure[0].lastSentAt.getTime()).toBe(
      beforeFailure[0].lastSentAt.getTime(),
    );

    const failEmail = uniqueEmail("invite-fail");
    emailProvider.failNext(new Error("smtp down"));
    const failedCreate = await createOrganizationInvitation(
      owner.id,
      org.id,
      failEmail,
    );
    expect(failedCreate).toEqual({ status: "send_failed" });
    const failedRows = await db
      .select()
      .from(invitation)
      .where(
        and(
          eq(invitation.organizationId, org.id),
          eq(invitation.email, failEmail),
        ),
      );
    expect(failedRows).toEqual([]);
    const retriedCreate = await createOrganizationInvitation(
      owner.id,
      org.id,
      failEmail,
    );
    expect(retriedCreate.status).toBe("sent");

    const revoked = await revokeOrganizationInvitation(
      owner.id,
      created.invitation.id,
    );
    expect(revoked).toEqual({ status: "revoked" });
    const [revokedRow] = await db
      .select()
      .from(invitation)
      .where(eq(invitation.id, created.invitation.id));
    expect(revokedRow.status).toBe("revoked");
    expect(await getInvitationPreview(resent.token)).toEqual({
      status: "invalid_or_expired",
    });
    expect(
      await resendOrganizationInvitation(owner.id, created.invitation.id),
    ).toEqual({ status: "invalid_or_expired" });
    expect(
      await revokeOrganizationInvitation(owner.id, created.invitation.id),
    ).toEqual({ status: "invalid_or_expired" });
    expect(
      await resendOrganizationInvitation(owner.id, "missing-invitation-id"),
    ).toEqual({ status: "invalid_or_expired" });
    expect(
      await revokeOrganizationInvitation(owner.id, "missing-invitation-id"),
    ).toEqual({ status: "invalid_or_expired" });

    const adminRevoked = await revokeOrganizationInvitation(
      admin.id,
      secondInvite.invitation.id,
    );
    expect(adminRevoked).toEqual({ status: "revoked" });

    const expiringEmail = uniqueEmail("list-expiry");
    const expiringInvite = await createOrganizationInvitation(
      owner.id,
      org.id,
      expiringEmail,
    );
    if (expiringInvite.status !== "sent") throw new Error("expected sent");
    await db
      .update(invitation)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(invitation.id, expiringInvite.invitation.id));
    const listAfterExpiry = await getPendingInvitations(owner.id, org.id);
    expect(
      listAfterExpiry.some((row) => row.id === expiringInvite.invitation.id),
    ).toBe(false);
    expect(
      listAfterExpiry.some((row) => row.id === secondInvite.invitation.id),
    ).toBe(false);
  });

  it("requires explicit acceptance with matching verified email and gives only member role with no resource access", async () => {
    const db = getDb();
    const owner = await makeUser("owner");
    const { org } = await makeOrg(owner.id, "Accept Org");
    const ws = await createWorkspaceForUser(owner.id, org.id, "WS");
    const ownerTeam = await createTeamForUser(owner.id, org.id, "Team");

    const newEmail = uniqueEmail("new-invitee");
    const created = await createOrganizationInvitation(
      owner.id,
      org.id,
      newEmail,
    );
    expect(created.status).toBe("sent");
    if (created.status !== "sent") throw new Error("expected sent");
    const token = latestInvitationEmail().token;

    const newUser = await makeUser("new-invitee", true);
    await db
      .update(user)
      .set({ email: newEmail })
      .where(eq(user.id, newUser.id));
    trackedEmails.add(newEmail);
    const sessionId = await makeSession(newUser.id);

    const wrongUser = await makeUser("wrong", true);
    const acceptedWrong = await acceptOrganizationInvitation({
      userId: wrongUser.id,
      sessionId: await makeSession(wrongUser.id),
      rawToken: token,
    });
    expect(acceptedWrong).toEqual({
      status: "email_mismatch",
      invitationEmail: newEmail,
    });
    expect(await getOrgRole(wrongUser.id, org.id)).toBeNull();

    const unverifiedEmail = uniqueEmail("unverified-invitee");
    const unverifiedInvite = await createOrganizationInvitation(
      owner.id,
      org.id,
      unverifiedEmail,
    );
    if (unverifiedInvite.status !== "sent") throw new Error("expected sent");
    const unverifiedToken = latestInvitationEmail().token;
    const unverifiedUser = await makeUser("unverified", false);
    await db
      .update(user)
      .set({ email: unverifiedEmail })
      .where(eq(user.id, unverifiedUser.id));
    trackedEmails.add(unverifiedEmail);
    const unverifiedSession = await makeSession(unverifiedUser.id);
    expect(
      await acceptOrganizationInvitation({
        userId: unverifiedUser.id,
        sessionId: unverifiedSession,
        rawToken: unverifiedToken,
      }),
    ).toEqual({ status: "unverified" });
    expect(await getOrgRole(unverifiedUser.id, org.id)).toBeNull();
    await db
      .update(user)
      .set({ emailVerified: true })
      .where(eq(user.id, unverifiedUser.id));
    expect(
      await acceptOrganizationInvitation({
        userId: unverifiedUser.id,
        sessionId: unverifiedSession,
        rawToken: unverifiedToken,
      }),
    ).toEqual({
      status: "accepted",
      organizationId: org.id,
      organizationName: "Accept Org",
    });
    expect(await getOrgRole(unverifiedUser.id, org.id)).toBe("member");

    const accepted = await acceptOrganizationInvitation({
      userId: newUser.id,
      sessionId,
      rawToken: token,
    });
    expect(accepted).toEqual({
      status: "accepted",
      organizationId: org.id,
      organizationName: "Accept Org",
    });
    expect(await getInvitationPreview(token)).toMatchObject({
      status: "accepted",
      organizationName: "Accept Org",
    });
    expect(await getOrgRole(newUser.id, org.id)).toBe("member");
    const [sessionRow] = await db
      .select()
      .from(session)
      .where(eq(session.id, sessionId));
    expect(sessionRow.activeOrganizationId).toBe(org.id);

    const membership = await db
      .select()
      .from(member)
      .where(
        and(eq(member.organizationId, org.id), eq(member.userId, newUser.id)),
      );
    expect(membership).toHaveLength(1);
    expect(membership[0].role).toBe("member");
    expect(
      await db
        .select()
        .from(workspaceAdmin)
        .where(eq(workspaceAdmin.userId, newUser.id)),
    ).toEqual([]);

    const [acceptedInvite] = await db
      .select()
      .from(invitation)
      .where(eq(invitation.id, created.invitation.id));
    expect(acceptedInvite.status).toBe("accepted");

    const workspaceAccess = await getWorkspaceAccess(newUser.id, ws.id);
    expect(workspaceAccess?.canAdminister).toBe(false);
    const dashboard = await getDashboardData({
      userId: newUser.id,
      activeOrganizationIdFromSession: org.id,
    });
    expect(dashboard.active?.role).toBe("member");
    expect(dashboard.active?.workspaces).toEqual([]);
    expect(dashboard.active?.teams).toEqual([]);
    expect(dashboard.active?.canManageTeams).toBe(false);
    expect(ownerTeam.name).toBe("Team");

    expect(
      await acceptOrganizationInvitation({
        userId: newUser.id,
        sessionId,
        rawToken: token,
      }),
    ).toEqual({ status: "invalid_or_expired" });

    // Expired, revoked, missing, and invalid tokens all look the same.
    const expiredEmail = uniqueEmail("expired-invitee");
    const expiredInvite = await createOrganizationInvitation(
      owner.id,
      org.id,
      expiredEmail,
    );
    if (expiredInvite.status !== "sent") throw new Error("expected sent");
    await db
      .update(invitation)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(invitation.id, expiredInvite.invitation.id));
    const expiredUser = await makeUser("expired-invitee", true);
    await db
      .update(user)
      .set({ email: expiredEmail })
      .where(eq(user.id, expiredUser.id));
    trackedEmails.add(expiredEmail);
    const expiredSession = await makeSession(expiredUser.id);
    const expiredToken = latestInvitationEmail().token;
    expect(await getInvitationPreview(expiredToken)).toEqual({
      status: "invalid_or_expired",
    });
    expect(
      await acceptOrganizationInvitation({
        userId: expiredUser.id,
        sessionId: expiredSession,
        rawToken: expiredToken,
      }),
    ).toEqual({ status: "invalid_or_expired" });
    expect(
      await acceptOrganizationInvitation({
        userId: expiredUser.id,
        sessionId: expiredSession,
        rawToken: "never-issued-token",
      }),
    ).toEqual({ status: "invalid_or_expired" });
    expect(await getInvitationPreview("never-issued-token")).toEqual({
      status: "invalid_or_expired",
    });
    expect(
      await resendOrganizationInvitation(owner.id, expiredInvite.invitation.id),
    ).toEqual({ status: "invalid_or_expired" });
    expect(
      await revokeOrganizationInvitation(owner.id, expiredInvite.invitation.id),
    ).toEqual({ status: "invalid_or_expired" });
    expect(await getOrgRole(expiredUser.id, org.id)).toBeNull();
    expect(
      await db.select().from(member).where(eq(member.userId, expiredUser.id)),
    ).toEqual([]);

    // An expired pending invitation is replaced by a fresh invite.
    const replacement = await createOrganizationInvitation(
      owner.id,
      org.id,
      expiredEmail,
    );
    expect(replacement.status).toBe("sent");
    if (replacement.status !== "sent") throw new Error("expected sent");
    expect(latestInvitationEmail().token).not.toBe(expiredToken);
    expect(await getInvitationPreview(expiredToken)).toEqual({
      status: "invalid_or_expired",
    });
    expect(await getInvitationPreview(replacement.token)).toMatchObject({
      status: "valid",
    });
    const pendingForEmail = await db
      .select()
      .from(invitation)
      .where(
        and(
          eq(invitation.organizationId, org.id),
          eq(invitation.email, expiredEmail),
          eq(invitation.status, "pending"),
        ),
      );
    expect(pendingForEmail).toHaveLength(1);

    // A deleted organization makes the token invalid too.
    const deletedOrgInvite = await createOrganizationInvitation(
      owner.id,
      org.id,
      uniqueEmail("deleted-org"),
    );
    if (deletedOrgInvite.status !== "sent") throw new Error("expected sent");
    await db.delete(organization).where(eq(organization.id, org.id));
    trackedOrganizationIds.delete(org.id);
    expect(await getInvitationPreview(deletedOrgInvite.token)).toEqual({
      status: "invalid_or_expired",
    });
    expect(
      await acceptOrganizationInvitation({
        userId: newUser.id,
        sessionId,
        rawToken: deletedOrgInvite.token,
      }),
    ).toEqual({ status: "invalid_or_expired" });

    // Keep imports used and verify the canonical message text.
    expect(INVALID_OR_EXPIRED_INVITATION_MESSAGE).toContain(
      "invalid or has expired",
    );
  });

  it("cleans up only expired pending invitations and expired verification rows", async () => {
    const db = getDb();
    const owner = await makeUser("owner");
    const { org } = await makeOrg(owner.id, "Cleanup Org");
    const oldExpiry = new Date("2000-01-01T00:00:00.000Z");
    const farFuture = new Date("2999-01-01T00:00:00.000Z");

    async function insertVerification(identifier: string, expiresAt: Date) {
      const id = crypto.randomUUID();
      trackedVerificationIds.add(id);
      await db.insert(verification).values({
        id,
        identifier,
        value: "value",
        expiresAt,
        createdAt: new Date("1999-01-01T00:00:00.000Z"),
        updatedAt: new Date("1999-01-01T00:00:00.000Z"),
      });
      return id;
    }

    async function insertInvitation(
      status: string,
      expiresAt: Date,
      email: string,
    ) {
      const id = crypto.randomUUID();
      await db.insert(invitation).values({
        id,
        organizationId: org.id,
        email,
        role: "member",
        status,
        tokenHash: crypto.randomUUID(),
        expiresAt,
        lastSentAt: new Date("1999-01-01T00:00:00.000Z"),
        createdAt: new Date("1999-01-01T00:00:00.000Z"),
        inviterId: owner.id,
      });
      return id;
    }

    const expiredVerificationId = await insertVerification(
      `email-signup:${uniqueEmail("cleanup")}`,
      oldExpiry,
    );
    const liveVerificationId = await insertVerification(
      `email-signup:${uniqueEmail("cleanup-live")}`,
      farFuture,
    );
    const expiredPendingId = await insertInvitation(
      "pending",
      oldExpiry,
      uniqueEmail("cleanup-pending"),
    );
    const livePendingId = await insertInvitation(
      "pending",
      farFuture,
      uniqueEmail("cleanup-live-pending"),
    );
    const expiredRevokedId = await insertInvitation(
      "revoked",
      oldExpiry,
      uniqueEmail("cleanup-revoked"),
    );
    const expiredAcceptedId = await insertInvitation(
      "accepted",
      oldExpiry,
      uniqueEmail("cleanup-accepted"),
    );

    const result = await runExpiredCleanup(
      new Date("2001-01-01T00:00:00.000Z"),
    );
    expect(result.deletedVerifications).toBeGreaterThanOrEqual(1);
    expect(result.deletedInvitations).toBeGreaterThanOrEqual(1);

    const verificationRows = await db
      .select({ id: verification.id })
      .from(verification)
      .where(
        inArray(verification.id, [expiredVerificationId, liveVerificationId]),
      );
    expect(verificationRows).toEqual([{ id: liveVerificationId }]);

    const invitationRows = await db
      .select({ id: invitation.id })
      .from(invitation)
      .where(
        inArray(invitation.id, [
          expiredPendingId,
          livePendingId,
          expiredRevokedId,
          expiredAcceptedId,
        ]),
      );
    expect(invitationRows.map((row) => row.id).sort()).toEqual(
      [livePendingId, expiredRevokedId, expiredAcceptedId].sort(),
    );
  });

  it("blocks Better Auth built-in organization mutation and invitation endpoints", async () => {
    const auth = getAuth();
    const origin = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";

    for (const path of [
      "/organization/invite-member",
      "/organization/accept-invitation",
      "/organization/reject-invitation",
      "/organization/cancel-invitation",
      "/organization/update-member-role",
      "/organization/remove-member",
      "/organization/leave",
      "/organization/create",
      "/organization/delete",
      "/organization/update",
    ]) {
      const response = await auth.handler(
        new Request(`${origin}/api/auth${path}`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin,
          },
          body: JSON.stringify({}),
        }),
      );
      expect(response.status).toBe(404);
    }
  });
});
