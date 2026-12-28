"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { getAuth } from "@/lib/auth";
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
  removeWorkspaceAdmin,
  renameProjectForUser,
  renameTeamForUser,
  renameWorkspaceForUser,
  revokeGrantForUser,
  setTeamGrantForUser,
} from "@/lib/auth/authorization";
import { AuthValidationError } from "@/lib/auth/credentials";
import { EntityValidationError } from "@/lib/entities";
import {
  INVALID_OR_EXPIRED_INVITATION_MESSAGE,
  acceptOrganizationInvitation,
  createOrganizationInvitation,
  resendOrganizationInvitation,
  revokeOrganizationInvitation,
} from "@/lib/auth/invitations";
import {
  acceptOwnershipTransfer,
  cancelOwnershipTransfer,
  declineOwnershipTransfer,
  demoteOrganizationAdmin,
  kickOrganizationMember,
  leaveOrganization,
  promoteOrganizationAdmin,
  requestOwnershipTransfer,
  selfDemoteOrganizationRole,
} from "@/lib/auth/membership";
import { markNotificationRead } from "@/lib/auth/notifications";
import { formatCount } from "@/lib/pluralize";

export type ActionState = {
  status: "idle" | "error" | "success";
  message: string;
  nonce: number;
  retryAfterSeconds?: number;
  redirectTo?: string;
};

function errorState(message: string, retryAfterSeconds?: number): ActionState {
  return {
    status: "error",
    message,
    nonce: Date.now(),
    ...(retryAfterSeconds ? { retryAfterSeconds } : {}),
  };
}

function successState(message: string, redirectTo?: string): ActionState {
  return {
    status: "success",
    message,
    nonce: Date.now(),
    ...(redirectTo ? { redirectTo } : {}),
  };
}

function handleActionError(error: unknown): ActionState {
  if (
    error instanceof AuthValidationError ||
    error instanceof EntityValidationError ||
    error instanceof AuthorizationError ||
    error instanceof DomainRuleError ||
    error instanceof NameConflictError
  ) {
    return errorState(error.message);
  }
  throw error;
}

async function getVerifiedSession() {
  const session = await getAuth().api.getSession({
    headers: await headers(),
  });
  if (!session?.user.emailVerified) return null;
  return session;
}

function getField(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export async function createOrganizationAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await getVerifiedSession();
  if (!session) {
    return errorState("Your session has expired. Please sign in again.");
  }

  try {
    const org = await createOrganizationForUser(
      session.user.id,
      session.session.id,
      formData.get("name"),
    );
    revalidatePath("/dashboard");
    return successState(`Organization “${org.name}” created.`);
  } catch (error) {
    return handleActionError(error);
  }
}

export async function createWorkspaceAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await getVerifiedSession();
  if (!session) {
    return errorState("Your session has expired. Please sign in again.");
  }

  const organizationId = getField(formData, "organizationId");
  if (!organizationId) {
    return errorState(
      "This form is out of date. Refresh the page and try again.",
    );
  }

  try {
    const workspace = await createWorkspaceForUser(
      session.user.id,
      organizationId,
      formData.get("name"),
    );
    revalidatePath("/dashboard");
    return successState(`Workspace “${workspace.name}” created.`);
  } catch (error) {
    return handleActionError(error);
  }
}

export async function renameWorkspaceAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await getVerifiedSession();
  if (!session) {
    return errorState("Your session has expired. Please sign in again.");
  }
  const workspaceId = getField(formData, "workspaceId");
  if (!workspaceId) {
    return errorState(
      "This form is out of date. Refresh the page and try again.",
    );
  }

  try {
    const workspace = await renameWorkspaceForUser(
      session.user.id,
      workspaceId,
      formData.get("name"),
    );
    revalidatePath("/dashboard");
    return successState(`Workspace renamed to “${workspace.name}”.`);
  } catch (error) {
    return handleActionError(error);
  }
}

export async function deleteWorkspaceAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await getVerifiedSession();
  if (!session) {
    return errorState("Your session has expired. Please sign in again.");
  }
  const workspaceId = getField(formData, "workspaceId");
  if (!workspaceId) {
    return errorState(
      "This form is out of date. Refresh the page and try again.",
    );
  }

  try {
    const workspace = await deleteWorkspaceForUser(
      session.user.id,
      workspaceId,
    );
    revalidatePath("/dashboard");
    return successState(
      `Workspace “${workspace.name}” deleted with its projects and grants.`,
    );
  } catch (error) {
    return handleActionError(error);
  }
}

export async function createProjectAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await getVerifiedSession();
  if (!session) {
    return errorState("Your session has expired. Please sign in again.");
  }

  const workspaceId = getField(formData, "workspaceId");
  if (!workspaceId) {
    return errorState(
      "This form is out of date. Refresh the page and try again.",
    );
  }

  try {
    const project = await createProjectForUser(
      session.user.id,
      workspaceId,
      formData.get("name"),
    );
    revalidatePath("/dashboard");
    return successState(`Project “${project.name}” created.`);
  } catch (error) {
    return handleActionError(error);
  }
}

export async function renameProjectAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await getVerifiedSession();
  if (!session) {
    return errorState("Your session has expired. Please sign in again.");
  }
  const projectId = getField(formData, "projectId");
  if (!projectId) {
    return errorState(
      "This form is out of date. Refresh the page and try again.",
    );
  }

  try {
    const project = await renameProjectForUser(
      session.user.id,
      projectId,
      formData.get("name"),
    );
    revalidatePath("/dashboard");
    return successState(`Project renamed to “${project.name}”.`);
  } catch (error) {
    return handleActionError(error);
  }
}

export async function deleteProjectAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await getVerifiedSession();
  if (!session) {
    return errorState("Your session has expired. Please sign in again.");
  }
  const projectId = getField(formData, "projectId");
  if (!projectId) {
    return errorState(
      "This form is out of date. Refresh the page and try again.",
    );
  }

  try {
    const project = await deleteProjectForUser(session.user.id, projectId);
    revalidatePath("/dashboard");
    return successState(`Project “${project.name}” deleted.`);
  } catch (error) {
    return handleActionError(error);
  }
}

export async function createTeamAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await getVerifiedSession();
  if (!session) {
    return errorState("Your session has expired. Please sign in again.");
  }
  const organizationId = getField(formData, "organizationId");
  if (!organizationId) {
    return errorState(
      "This form is out of date. Refresh the page and try again.",
    );
  }

  try {
    const team = await createTeamForUser(
      session.user.id,
      organizationId,
      formData.get("name"),
    );
    revalidatePath("/dashboard");
    return successState(`Team “${team.name}” created.`);
  } catch (error) {
    return handleActionError(error);
  }
}

export async function renameTeamAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await getVerifiedSession();
  if (!session) {
    return errorState("Your session has expired. Please sign in again.");
  }
  const teamId = getField(formData, "teamId");
  if (!teamId) {
    return errorState(
      "This form is out of date. Refresh the page and try again.",
    );
  }

  try {
    const team = await renameTeamForUser(
      session.user.id,
      teamId,
      formData.get("name"),
    );
    revalidatePath("/dashboard");
    return successState(`Team renamed to “${team.name}”.`);
  } catch (error) {
    return handleActionError(error);
  }
}

export async function deleteTeamAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await getVerifiedSession();
  if (!session) {
    return errorState("Your session has expired. Please sign in again.");
  }
  const teamId = getField(formData, "teamId");
  if (!teamId) {
    return errorState(
      "This form is out of date. Refresh the page and try again.",
    );
  }

  try {
    const result = await deleteTeamForUser(session.user.id, teamId);
    revalidatePath("/dashboard");
    return successState(
      `Team “${result.team.name}” deleted and ${formatCount(result.removedGrants, "grant")} removed.`,
    );
  } catch (error) {
    return handleActionError(error);
  }
}

export async function setTeamGrantAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await getVerifiedSession();
  if (!session) {
    return errorState("Your session has expired. Please sign in again.");
  }

  try {
    await setTeamGrantForUser(session.user.id, {
      teamId: getField(formData, "teamId"),
      scopeType: getField(formData, "scopeType"),
      scopeId: getField(formData, "scopeId"),
      role: getField(formData, "role"),
    });
    revalidatePath("/dashboard");
    return successState("Team grant saved.");
  } catch (error) {
    return handleActionError(error);
  }
}

export async function revokeGrantAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await getVerifiedSession();
  if (!session) {
    return errorState("Your session has expired. Please sign in again.");
  }
  const grantId = getField(formData, "grantId");
  if (!grantId) {
    return errorState(
      "This form is out of date. Refresh the page and try again.",
    );
  }

  try {
    await revokeGrantForUser(session.user.id, grantId);
    revalidatePath("/dashboard");
    return successState("Team grant revoked.");
  } catch (error) {
    return handleActionError(error);
  }
}

export async function assignWorkspaceAdminAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await getVerifiedSession();
  if (!session) {
    return errorState("Your session has expired. Please sign in again.");
  }
  const workspaceId = getField(formData, "workspaceId");
  const userId = getField(formData, "userId");
  if (!workspaceId || !userId) {
    return errorState(
      "This form is out of date. Refresh the page and try again.",
    );
  }

  try {
    const result = await assignWorkspaceAdmin(
      session.user.id,
      workspaceId,
      userId,
    );
    revalidatePath("/dashboard");
    return successState(
      result.movedFromOrganizationAdmin
        ? "Organization admin moved to workspace admin."
        : "Workspace admin assigned.",
    );
  } catch (error) {
    return handleActionError(error);
  }
}

export async function removeWorkspaceAdminAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await getVerifiedSession();
  if (!session) {
    return errorState("Your session has expired. Please sign in again.");
  }
  const workspaceId = getField(formData, "workspaceId");
  const userId = getField(formData, "userId");
  if (!workspaceId || !userId) {
    return errorState(
      "This form is out of date. Refresh the page and try again.",
    );
  }

  try {
    await removeWorkspaceAdmin(session.user.id, workspaceId, userId);
    revalidatePath("/dashboard");
    return successState("Workspace admin assignment removed.");
  } catch (error) {
    return handleActionError(error);
  }
}

export async function createInvitationAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await getVerifiedSession();
  if (!session) {
    return errorState("Your session has expired. Please sign in again.");
  }
  const organizationId = getField(formData, "organizationId");
  if (!organizationId) {
    return errorState(
      "This form is out of date. Refresh the page and try again.",
    );
  }

  try {
    const result = await createOrganizationInvitation(
      session.user.id,
      organizationId,
      formData.get("email"),
    );
    switch (result.status) {
      case "sent":
        revalidatePath("/dashboard");
        return successState(
          `Invitation sent to ${result.invitation.email}. It expires in 24 hours.`,
        );
      case "already_member":
        return errorState(
          "That email already belongs to an organization member.",
        );
      case "duplicate_pending":
        return errorState(
          "A pending invitation already exists for that email in this organization.",
        );
      case "send_failed":
        return errorState(
          "We couldn't send the invitation email. Please try again.",
        );
    }
  } catch (error) {
    return handleActionError(error);
  }
}

export async function resendInvitationAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await getVerifiedSession();
  if (!session) {
    return errorState("Your session has expired. Please sign in again.");
  }
  const invitationId = getField(formData, "invitationId");
  if (!invitationId) {
    return errorState(INVALID_OR_EXPIRED_INVITATION_MESSAGE);
  }

  try {
    const result = await resendOrganizationInvitation(
      session.user.id,
      invitationId,
    );
    switch (result.status) {
      case "sent":
        revalidatePath("/dashboard");
        return successState(`Invitation resent to ${result.invitation.email}.`);
      case "invalid_or_expired":
        return errorState(INVALID_OR_EXPIRED_INVITATION_MESSAGE);
      case "rate_limited":
        return errorState(
          `Please wait ${formatCount(result.retryAfterSeconds, "second")} before resending this invitation.`,
          result.retryAfterSeconds,
        );
      case "send_failed":
        return errorState(
          "We couldn't send the invitation email. Please try again.",
        );
    }
  } catch (error) {
    return handleActionError(error);
  }
}

export async function revokeInvitationAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await getVerifiedSession();
  if (!session) {
    return errorState("Your session has expired. Please sign in again.");
  }
  const invitationId = getField(formData, "invitationId");
  if (!invitationId) {
    return errorState(INVALID_OR_EXPIRED_INVITATION_MESSAGE);
  }

  try {
    const result = await revokeOrganizationInvitation(
      session.user.id,
      invitationId,
    );
    if (result.status === "revoked") {
      revalidatePath("/dashboard");
      return successState("Invitation revoked.");
    }
    return errorState(INVALID_OR_EXPIRED_INVITATION_MESSAGE);
  } catch (error) {
    return handleActionError(error);
  }
}

export async function acceptInvitationAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await getVerifiedSession();
  if (!session) {
    return errorState("Your session has expired. Please sign in again.");
  }
  const token = getField(formData, "token");

  try {
    const result = await acceptOrganizationInvitation({
      userId: session.user.id,
      sessionId: session.session.id,
      rawToken: token,
    });
    switch (result.status) {
      case "accepted":
        revalidatePath("/dashboard");
        redirect("/dashboard");
      case "invalid_or_expired":
        return errorState(INVALID_OR_EXPIRED_INVITATION_MESSAGE);
      case "email_mismatch":
        return errorState(
          `This invitation was sent to ${result.invitationEmail}. Sign out and sign in with that email to accept it.`,
        );
      case "unverified":
        return errorState(
          "Verify your email address before accepting this invitation.",
        );
      case "already_member":
        revalidatePath("/dashboard");
        redirect("/dashboard");
    }
  } catch (error) {
    return handleActionError(error);
  }
}

export async function promoteOrganizationAdminAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await getVerifiedSession();
  if (!session) {
    return errorState("Your session has expired. Please sign in again.");
  }
  const organizationId = getField(formData, "organizationId");
  const userId = getField(formData, "userId");
  if (!organizationId || !userId) {
    return errorState(
      "This form is out of date. Refresh the page and try again.",
    );
  }

  try {
    await promoteOrganizationAdmin(session.user.id, organizationId, userId);
    revalidatePath("/dashboard");
    return successState("Organization admin role granted.");
  } catch (error) {
    return handleActionError(error);
  }
}

export async function demoteOrganizationAdminAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await getVerifiedSession();
  if (!session) {
    return errorState("Your session has expired. Please sign in again.");
  }
  const organizationId = getField(formData, "organizationId");
  const userId = getField(formData, "userId");
  if (!organizationId || !userId) {
    return errorState(
      "This form is out of date. Refresh the page and try again.",
    );
  }

  try {
    await demoteOrganizationAdmin(session.user.id, organizationId, userId);
    revalidatePath("/dashboard");
    return successState("Organization admin role removed.");
  } catch (error) {
    return handleActionError(error);
  }
}

export async function selfDemoteOrganizationRoleAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await getVerifiedSession();
  if (!session) {
    return errorState("Your session has expired. Please sign in again.");
  }
  const organizationId = getField(formData, "organizationId");
  if (!organizationId) {
    return errorState(
      "This form is out of date. Refresh the page and try again.",
    );
  }

  try {
    const result = await selfDemoteOrganizationRole(
      session.user.id,
      organizationId,
    );
    revalidatePath("/dashboard");
    return successState(
      `You stepped down from ${result.previousRole} to organization member in “${result.organizationName}”.`,
    );
  } catch (error) {
    return handleActionError(error);
  }
}

export async function kickOrganizationMemberAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await getVerifiedSession();
  if (!session) {
    return errorState("Your session has expired. Please sign in again.");
  }
  const organizationId = getField(formData, "organizationId");
  const userId = getField(formData, "userId");
  if (!organizationId || !userId) {
    return errorState(
      "This form is out of date. Refresh the page and try again.",
    );
  }

  try {
    await kickOrganizationMember(session.user.id, organizationId, userId);
    revalidatePath("/dashboard");
    return successState("Member removed from the organization.");
  } catch (error) {
    return handleActionError(error);
  }
}

export async function leaveOrganizationAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await getVerifiedSession();
  if (!session) {
    return errorState("Your session has expired. Please sign in again.");
  }
  const organizationId = getField(formData, "organizationId");
  if (!organizationId) {
    return errorState(
      "This form is out of date. Refresh the page and try again.",
    );
  }

  try {
    await leaveOrganization(session.user.id, organizationId);
    revalidatePath("/dashboard");
    return successState("You left the organization.");
  } catch (error) {
    return handleActionError(error);
  }
}

export async function requestOwnershipTransferAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await getVerifiedSession();
  if (!session) {
    return errorState("Your session has expired. Please sign in again.");
  }
  const organizationId = getField(formData, "organizationId");
  const userId = getField(formData, "userId");
  if (!organizationId || !userId) {
    return errorState(
      "This form is out of date. Refresh the page and try again.",
    );
  }

  try {
    await requestOwnershipTransfer(session.user.id, organizationId, userId);
    revalidatePath("/dashboard");
    return successState("Ownership transfer request sent.");
  } catch (error) {
    return handleActionError(error);
  }
}

export async function acceptOwnershipTransferAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await getVerifiedSession();
  if (!session) {
    return errorState("Your session has expired. Please sign in again.");
  }
  const transferId = getField(formData, "transferId");
  if (!transferId) {
    return errorState(
      "This form is out of date. Refresh the page and try again.",
    );
  }

  try {
    const result = await acceptOwnershipTransfer(session.user.id, transferId);
    revalidatePath("/dashboard");
    return successState(
      `You are now an owner of “${result.organizationName}”.`,
    );
  } catch (error) {
    return handleActionError(error);
  }
}

export async function declineOwnershipTransferAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await getVerifiedSession();
  if (!session) {
    return errorState("Your session has expired. Please sign in again.");
  }
  const transferId = getField(formData, "transferId");
  if (!transferId) {
    return errorState(
      "This form is out of date. Refresh the page and try again.",
    );
  }

  try {
    await declineOwnershipTransfer(session.user.id, transferId);
    revalidatePath("/dashboard");
    return successState("Ownership transfer declined.");
  } catch (error) {
    return handleActionError(error);
  }
}

export async function cancelOwnershipTransferAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await getVerifiedSession();
  if (!session) {
    return errorState("Your session has expired. Please sign in again.");
  }
  const transferId = getField(formData, "transferId");
  if (!transferId) {
    return errorState(
      "This form is out of date. Refresh the page and try again.",
    );
  }

  try {
    await cancelOwnershipTransfer(session.user.id, transferId);
    revalidatePath("/dashboard");
    return successState("Ownership transfer cancelled.");
  } catch (error) {
    return handleActionError(error);
  }
}

export async function deleteOrganizationAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await getVerifiedSession();
  if (!session) {
    return errorState("Your session has expired. Please sign in again.");
  }
  const organizationId = getField(formData, "organizationId");
  if (!organizationId) {
    return errorState(
      "This form is out of date. Refresh the page and try again.",
    );
  }

  try {
    const org = await deleteOrganizationForUser(
      session.user.id,
      organizationId,
      formData.get("confirmationName"),
    );
    revalidatePath("/dashboard");
    return successState(`Organization “${org.name}” deleted.`);
  } catch (error) {
    return handleActionError(error);
  }
}

export async function dismissNotificationAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await getVerifiedSession();
  if (!session) {
    return errorState("Your session has expired. Please sign in again.");
  }
  const notificationId = getField(formData, "notificationId");
  if (!notificationId) {
    return errorState(
      "This form is out of date. Refresh the page and try again.",
    );
  }

  try {
    const updated = await markNotificationRead(session.user.id, notificationId);
    if (!updated) {
      return errorState("Notification not found.");
    }
    revalidatePath("/dashboard");
    return successState("Notification dismissed.");
  } catch (error) {
    return handleActionError(error);
  }
}
