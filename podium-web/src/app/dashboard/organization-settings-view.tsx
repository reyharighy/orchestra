import { Plus } from "lucide-react";

import { RoleBadge } from "@/components/role-badge";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/section";
import { eyebrowClass } from "@/components/ui/type";
import type { OrganizationSettingsData } from "@/lib/auth/detail-views";
import { formatDateTimeUtc } from "@/lib/format-date";

import {
  cancelOwnershipTransferAction,
  createInvitationAction,
  deleteOrganizationAction,
  demoteOrganizationAdminAction,
  kickOrganizationMemberAction,
  promoteOrganizationAdminAction,
  requestOwnershipTransferAction,
  resendInvitationAction,
  revokeInvitationAction,
  selfDemoteOrganizationRoleAction,
} from "./actions";
import { ActionDialog } from "./action-dialog";
import { ActionForm } from "./action-form";
import { IncomingOwnershipTransfers } from "./dashboard-view";
import { RowActionMenu, type RowMenuAction } from "./row-action-menu";

export function OrganizationSettingsView({
  data,
  currentUserId,
}: {
  data: OrganizationSettingsData;
  currentUserId: string;
}) {
  const ownerMemberIds = new Set(
    data.members
      .filter((memberRecord) => memberRecord.role === "owner")
      .map((memberRecord) => memberRecord.userId),
  );
  const pendingTransferTargets = new Set(
    data.organizationTransfers.map((transfer) => transfer.toUserId),
  );

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8">
      <IncomingOwnershipTransfers transfers={data.incomingTransfers} />

      <PageHeader
        back={{ href: "/dashboard", label: "Workspaces" }}
        eyebrow={data.organization.name}
        title="Organization settings"
        description="Manage members, organization roles, invitations, ownership transfers, and organization lifecycle."
        meta={<RoleBadge role={data.role} />}
      />

      <div className="mt-8 grid gap-10">
        <Section title="Organization details">
          <dl className="grid gap-4 sm:grid-cols-3">
            <div>
              <dt className={eyebrowClass}>Organization</dt>
              <dd className="mt-1.5 text-sm font-medium">
                {data.organization.name}
              </dd>
            </div>
            <div>
              <dt className={eyebrowClass}>Slug</dt>
              <dd className="mt-1.5 font-mono text-xs text-muted-foreground">
                {data.organization.slug}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className={eyebrowClass}>Organization ID</dt>
              <dd className="mt-1.5 font-mono text-xs break-all text-muted-foreground">
                {data.organization.id}
              </dd>
            </div>
          </dl>
        </Section>

        <Section
          title="Members"
          description="All users enter as members through invitation acceptance. Owners manage organization admins; owners and admins manage workspace-admin assignments inside each workspace."
        >
          {data.members.length === 0 ? (
            <p className="text-sm text-muted-foreground">No members yet.</p>
          ) : (
            <ul>
              {data.members.map((memberRecord) => {
                const isSelf = memberRecord.userId === currentUserId;
                const canOwnerManageRole = data.isOrganizationOwner && !isSelf;
                const canKick =
                  !isSelf &&
                  memberRecord.role === "member" &&
                  (data.isOrganizationOwner || data.role === "admin");
                const canRequestTransfer =
                  data.isOrganizationOwner &&
                  !isSelf &&
                  !ownerMemberIds.has(memberRecord.userId) &&
                  !pendingTransferTargets.has(memberRecord.userId);

                const actions: RowMenuAction[] = [];
                if (canOwnerManageRole && memberRecord.role === "member") {
                  actions.push({
                    kind: "dialog",
                    label: "Make organization admin",
                    icon: "promote",
                    title: "Make organization admin?",
                    description: `${memberRecord.name} will be able to administer workspaces, projects, teams, grants, and invitations.`,
                    action: promoteOrganizationAdminAction,
                    hiddenFields: {
                      organizationId: data.organization.id,
                      userId: memberRecord.userId,
                    },
                    submitLabel: "Make organization admin",
                    pendingLabel: "Saving…",
                  });
                }
                if (canOwnerManageRole && memberRecord.role === "admin") {
                  actions.push({
                    kind: "dialog",
                    label: "Remove organization admin",
                    icon: "demote",
                    title: `Remove ${memberRecord.name} as organization admin?`,
                    description:
                      "They will become an organization member. Their workspace-admin assignments can be managed separately.",
                    action: demoteOrganizationAdminAction,
                    hiddenFields: {
                      organizationId: data.organization.id,
                      userId: memberRecord.userId,
                    },
                    submitLabel: "Remove organization admin",
                    pendingLabel: "Saving…",
                  });
                }
                if (canRequestTransfer) {
                  actions.push({
                    kind: "dialog",
                    label: "Transfer ownership",
                    icon: "transfer",
                    title: `Transfer ownership to ${memberRecord.name}?`,
                    description:
                      "They will receive a request to become a co-owner. Existing owners remain owners unless the request is accepted.",
                    action: requestOwnershipTransferAction,
                    hiddenFields: {
                      organizationId: data.organization.id,
                      userId: memberRecord.userId,
                    },
                    submitLabel: "Transfer ownership",
                    pendingLabel: "Requesting…",
                  });
                }
                if (canKick) {
                  actions.push({
                    kind: "dialog",
                    label: "Remove member",
                    icon: "remove-user",
                    variant: "destructive",
                    title: `Remove ${memberRecord.email} from the organization?`,
                    description:
                      "They will lose organization membership, workspace-admin assignments, and organization notifications.",
                    action: kickOrganizationMemberAction,
                    hiddenFields: {
                      organizationId: data.organization.id,
                      userId: memberRecord.userId,
                    },
                    submitLabel: "Remove member",
                    pendingLabel: "Removing…",
                    destructive: true,
                  });
                }

                return (
                  <li
                    key={memberRecord.id}
                    className="flex items-center gap-3 border-b border-border px-1 py-4 hover:bg-muted/70"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-medium">
                          {memberRecord.name}
                          {isSelf ? " (you)" : ""}
                        </p>
                        <RoleBadge role={memberRecord.role} />
                      </div>
                      <p className="truncate text-xs text-muted-foreground">
                        {memberRecord.email}
                      </p>
                    </div>
                    <RowActionMenu
                      label={`Actions for ${memberRecord.name}`}
                      actions={actions}
                    />
                  </li>
                );
              })}
            </ul>
          )}

          {data.organizationTransfers.length > 0 ? (
            <div className="mt-6 border border-border bg-muted/40 p-4">
              <p className={eyebrowClass}>Pending ownership transfers</p>
              <ul className="mt-3 grid gap-3">
                {data.organizationTransfers.map((transfer) => (
                  <li
                    key={transfer.id}
                    className="flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium">
                        {transfer.toName} ({transfer.toEmail})
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Requested by {transfer.fromName} ·{" "}
                        {formatDateTimeUtc(transfer.createdAt)}
                      </p>
                    </div>
                    <ActionDialog
                      trigger={{
                        label: "Cancel transfer",
                        variant: "outline",
                        size: "sm",
                      }}
                      title="Cancel ownership transfer?"
                      description={`Cancel the ownership transfer request to ${transfer.toName}? They will keep their current role.`}
                      action={cancelOwnershipTransferAction}
                      hiddenFields={{ transferId: transfer.id }}
                      submitLabel="Cancel transfer"
                      pendingLabel="Cancelling…"
                    />
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Section>

        <Section
          title="Invitations"
          description="Email invitations are organization-only, expire after 24 hours, and always grant the member role. Accepting an invitation gives no workspace, project, or team access by itself."
          action={
            <ActionDialog
              trigger={{
                label: "Invite member",
                size: "sm",
                icon: <Plus aria-hidden="true" />,
              }}
              title="Invite member"
              description="Send an email invitation to join the organization as a member. It expires after 24 hours."
              action={createInvitationAction}
              hiddenFields={{ organizationId: data.organization.id }}
              fields={[
                {
                  name: "email",
                  label: "Email",
                  type: "email",
                  placeholder: "person@example.com",
                  required: true,
                  maxLength: 254,
                },
              ]}
              submitLabel="Send invitation"
              pendingLabel="Sending…"
            />
          }
        >
          {data.invitations.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No pending invitations.
            </p>
          ) : (
            <ul>
              {data.invitations.map((invite) => (
                <li
                  key={invite.id}
                  className="flex flex-wrap items-center gap-3 border-b border-border px-1 py-4 hover:bg-muted/70"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {invite.email}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      Invited by {invite.inviterName} ({invite.inviterEmail}) ·
                      Member · Expires {formatDateTimeUtc(invite.expiresAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <ActionForm
                      action={resendInvitationAction}
                      hiddenFields={{ invitationId: invite.id }}
                      fields={[]}
                      submitLabel="Resend invitation"
                      pendingLabel="Sending…"
                      successCooldownSeconds={60}
                      submitVariant="outline"
                      submitSize="sm"
                      className="space-y-0"
                    />
                    <RowActionMenu
                      label={`Actions for invitation to ${invite.email}`}
                      actions={[
                        {
                          kind: "dialog",
                          label: "Revoke invitation",
                          icon: "revoke",
                          variant: "destructive",
                          title: `Revoke invitation for ${invite.email}?`,
                          description:
                            "The invitation link will stop working immediately.",
                          action: revokeInvitationAction,
                          hiddenFields: { invitationId: invite.id },
                          submitLabel: "Revoke invitation",
                          pendingLabel: "Revoking…",
                          destructive: true,
                        },
                      ]}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section
          title="Your membership"
          description="Self-demotion releases your own role and ends at organization member without requiring another user."
        >
          <ActionDialog
            trigger={{
              label: "Step down to member",
              variant: "outline",
              size: "sm",
            }}
            title={
              data.role === "owner"
                ? "Step down from organization owner?"
                : "Step down from organization admin?"
            }
            description={
              data.role === "owner"
                ? "You will become an organization member and lose owner access. Other owners remain owners; make sure another owner exists before continuing."
                : "You will become an organization member and lose organization admin access."
            }
            action={selfDemoteOrganizationRoleAction}
            hiddenFields={{ organizationId: data.organization.id }}
            submitLabel="Step down to member"
            pendingLabel="Saving…"
          />
        </Section>

        {data.canDeleteOrganization ? (
          <Section
            title="Delete organization"
            description="Deleting the organization removes its memberships, workspace admins, workspaces, projects, teams, grants, invitations, ownership transfers, and notifications. This cannot be undone."
          >
            <ActionDialog
              trigger={{
                label: "Delete organization",
                variant: "destructive",
                size: "sm",
              }}
              title={`Delete “${data.organization.name}”?`}
              description="This permanently deletes the organization and all of its resources. This cannot be undone."
              action={deleteOrganizationAction}
              hiddenFields={{ organizationId: data.organization.id }}
              fields={[
                {
                  name: "confirmationName",
                  label: `Type "${data.organization.name}" to confirm deletion`,
                  required: true,
                  maxLength: 80,
                },
              ]}
              submitLabel="Delete organization"
              pendingLabel="Deleting…"
              destructive
              afterSuccessHref="/dashboard"
            />
          </Section>
        ) : null}
      </div>
    </div>
  );
}
