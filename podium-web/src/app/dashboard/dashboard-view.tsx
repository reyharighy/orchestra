import { io } from "next/cache";
import Link from "next/link";
import { Plus } from "lucide-react";

import { RoleBadge } from "@/components/role-badge";
import { CatalogFrame } from "@/components/ui/catalog-frame";
import { Section } from "@/components/ui/section";
import { eyebrowClass } from "@/components/ui/type";
import {
  type ActiveOrganizationDashboard,
  type DashboardData,
  type DashboardWorkspaceEntry,
  getDashboardData,
} from "@/lib/auth/dashboard";
import { requireSession } from "@/lib/auth/session";
import { formatCount } from "@/lib/pluralize";

import {
  acceptOwnershipTransferAction,
  createOrganizationAction,
  createWorkspaceAction,
  declineOwnershipTransferAction,
  deleteWorkspaceAction,
  leaveOrganizationAction,
  renameWorkspaceAction,
  selfDemoteOrganizationRoleAction,
} from "./actions";
import { ActionDialog } from "./action-dialog";
import { ActionForm } from "./action-form";
import { RowActionMenu, type RowMenuAction } from "./row-action-menu";

export function IncomingOwnershipTransfers({
  transfers,
}: {
  transfers: ActiveOrganizationDashboard["incomingTransfers"];
}) {
  if (transfers.length === 0) return null;

  return (
    <section
      aria-labelledby="ownership-transfer-request-heading"
      className="mb-6 border border-border bg-muted/40 p-4 sm:p-5"
    >
      <p className={eyebrowClass}>Ownership transfer</p>
      <h2
        id="ownership-transfer-request-heading"
        className="mt-2 text-lg font-medium tracking-tight"
      >
        Ownership transfer request
      </h2>
      <ul className="mt-4 grid gap-4">
        {transfers.map((transfer) => (
          <li
            key={transfer.id}
            className="grid gap-3 border-t border-border pt-4 first:border-t-0 first:pt-0"
          >
            <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
              <span className="font-medium text-foreground">
                {transfer.fromName}
              </span>{" "}
              ({transfer.fromEmail}) invited you to become a co-owner of{" "}
              <span className="font-medium text-foreground">
                {transfer.organizationName}
              </span>
              . Existing owners remain owners.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <ActionForm
                action={acceptOwnershipTransferAction}
                hiddenFields={{ transferId: transfer.id }}
                fields={[]}
                submitLabel="Accept ownership"
                pendingLabel="Accepting…"
                submitSize="sm"
                className="space-y-0"
              />
              <ActionForm
                action={declineOwnershipTransferAction}
                hiddenFields={{ transferId: transfer.id }}
                fields={[]}
                submitLabel="Decline ownership"
                pendingLabel="Declining…"
                submitVariant="outline"
                submitSize="sm"
                className="space-y-0"
              />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function SelfServiceMembership({
  active,
  currentUserId,
}: {
  active: ActiveOrganizationDashboard;
  currentUserId: string;
}) {
  const ownWorkspaceAssignments = active.workspaces.reduce(
    (count, entry) =>
      count +
      entry.workspaceAdmins.filter((admin) => admin.userId === currentUserId)
        .length,
    0,
  );

  return (
    <Section
      title="Your membership"
      description="Self-demotion releases your own role or workspace-admin assignment without requiring another user."
    >
      <div className="flex flex-wrap items-center gap-3">
        {active.role === "owner" ? (
          <ActionDialog
            trigger={{
              label: "Step down to member",
              variant: "outline",
              size: "sm",
            }}
            title="Step down from organization owner?"
            description="You will become an organization member and lose owner access. Other owners remain owners; make sure another owner exists before continuing."
            action={selfDemoteOrganizationRoleAction}
            hiddenFields={{ organizationId: active.organization.id }}
            submitLabel="Step down to member"
            pendingLabel="Saving…"
          />
        ) : null}
        {active.role === "admin" ? (
          <ActionDialog
            trigger={{
              label: "Step down to member",
              variant: "outline",
              size: "sm",
            }}
            title="Step down from organization admin?"
            description="You will become an organization member and lose organization admin access."
            action={selfDemoteOrganizationRoleAction}
            hiddenFields={{ organizationId: active.organization.id }}
            submitLabel="Step down to member"
            pendingLabel="Saving…"
          />
        ) : null}
        {active.role === "member" && ownWorkspaceAssignments === 0 ? (
          <ActionDialog
            trigger={{
              label: "Leave organization",
              variant: "outline",
              size: "sm",
            }}
            title={`Leave ${active.organization.name}?`}
            description="You will lose access to this organization. An owner or admin must invite you again to rejoin."
            action={leaveOrganizationAction}
            hiddenFields={{ organizationId: active.organization.id }}
            submitLabel="Leave organization"
            pendingLabel="Leaving…"
            destructive
          />
        ) : null}
      </div>
      {active.role === "member" && ownWorkspaceAssignments > 0 ? (
        <p className="text-sm leading-6 text-muted-foreground">
          Remove your workspace-admin assignments in the workspace before
          leaving the organization.
        </p>
      ) : null}
    </Section>
  );
}

function ZeroOrganizationView() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8">
      <CatalogFrame
        eyebrow="Get started"
        title="Create or join an organization"
        description="You don't belong to any organization yet. Create one below, or open an invitation link from an organization owner or admin to join an existing organization."
      >
        <div className="max-w-md py-6">
          <ActionForm
            action={createOrganizationAction}
            fields={[
              {
                name: "name",
                label: "Organization name",
                placeholder: "Organization name",
                required: true,
                maxLength: 80,
              },
            ]}
            submitLabel="Create organization"
            pendingLabel="Creating…"
            layout="inline"
          />
        </div>
      </CatalogFrame>
    </div>
  );
}

function workspaceActions(entry: DashboardWorkspaceEntry): RowMenuAction[] {
  return [
    {
      kind: "link",
      label: "Open workspace",
      href: `/dashboard/workspaces/${entry.workspace.id}`,
      icon: "open",
    },
    {
      kind: "dialog",
      label: "Rename",
      icon: "edit",
      title: "Rename workspace",
      description: "Renaming does not change the immutable workspace slug.",
      action: renameWorkspaceAction,
      hiddenFields: { workspaceId: entry.workspace.id },
      fields: [
        {
          name: "name",
          label: "Workspace name",
          defaultValue: entry.workspace.name,
          required: true,
          maxLength: 80,
        },
      ],
      submitLabel: "Rename workspace",
      pendingLabel: "Saving…",
    },
    {
      kind: "dialog",
      label: "Delete",
      icon: "trash",
      variant: "destructive",
      title: `Delete “${entry.workspace.name}”?`,
      description:
        "This removes the workspace, its projects, related grants, and workspace-admin assignments. This cannot be undone.",
      action: deleteWorkspaceAction,
      hiddenFields: { workspaceId: entry.workspace.id },
      submitLabel: "Delete workspace",
      pendingLabel: "Deleting…",
      destructive: true,
      afterSuccessHref: "/dashboard",
    },
  ];
}

function ActiveOrganizationView({
  active,
  currentUserId,
}: {
  active: ActiveOrganizationDashboard;
  currentUserId: string;
}) {
  const plainMemberWithNoAccess =
    active.role === "member" && !active.canManageTeams;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8">
      <IncomingOwnershipTransfers transfers={active.incomingTransfers} />
      <CatalogFrame
        eyebrow={active.organization.name}
        count={active.workspaces.length}
        title="Workspaces"
        description="Group related projects and delegate workspace administration."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <RoleBadge role={active.role} />
            {active.canManageOrganization ? (
              <ActionDialog
                trigger={{
                  label: "New workspace",
                  icon: <Plus aria-hidden="true" />,
                }}
                title="Create workspace"
                description="Workspaces group related projects and delegate workspace administration."
                action={createWorkspaceAction}
                hiddenFields={{ organizationId: active.organization.id }}
                fields={[
                  {
                    name: "name",
                    label: "Workspace name",
                    placeholder: "Workspace name",
                    required: true,
                    maxLength: 80,
                  },
                ]}
                submitLabel="Create workspace"
                pendingLabel="Creating…"
              />
            ) : null}
          </div>
        }
      >
        {active.workspaces.length === 0 ? (
          <p className="py-6 text-sm text-muted-foreground">
            {active.canManageOrganization
              ? "No workspaces yet. Create the first workspace to start organizing projects."
              : plainMemberWithNoAccess
                ? "No workspaces are assigned to you."
                : "No workspaces yet."}
          </p>
        ) : (
          <ul>
            {active.workspaces.map((entry) => (
              <li
                key={entry.workspace.id}
                className="flex items-center gap-3 border-b border-border px-1 py-4 hover:bg-muted/70"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <Link
                      href={`/dashboard/workspaces/${entry.workspace.id}`}
                      className="truncate text-sm font-medium underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                    >
                      {entry.workspace.name}
                    </Link>
                    {entry.isWorkspaceAdmin ? (
                      <RoleBadge role="workspace_admin" />
                    ) : null}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    <span className="font-mono">{entry.workspace.slug}</span> ·{" "}
                    {formatCount(entry.projects.length, "project")}
                  </p>
                </div>
                <RowActionMenu
                  label={`Actions for ${entry.workspace.name}`}
                  actions={workspaceActions(entry)}
                />
              </li>
            ))}
          </ul>
        )}

        {plainMemberWithNoAccess ? (
          <div className="mt-8 grid gap-8">
            <section className="border-t border-border pt-6">
              <h2 className="text-lg font-medium tracking-tight">
                No resource access yet
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
                You are an organization member without a workspace-admin
                assignment, so you don&apos;t have workspace, project, or team
                management access. An organization owner or admin can assign you
                as a workspace admin.
              </p>
            </section>
          </div>
        ) : null}

        {active.role === "member" ? (
          <div className="mt-8 grid gap-6">
            <SelfServiceMembership
              active={active}
              currentUserId={currentUserId}
            />
            {!plainMemberWithNoAccess ? (
              <p className="max-w-3xl text-sm leading-6 text-muted-foreground">
                As a workspace admin you can manage your assigned workspaces,
                their projects, workspace-wide and project grants, and the
                organization team registry. Team grants are for AI agents and
                never make a human user a workspace admin.
              </p>
            ) : null}
          </div>
        ) : null}
      </CatalogFrame>
    </div>
  );
}

export async function DashboardView() {
  await io();
  const session = await requireSession();
  const data: DashboardData = await getDashboardData({
    userId: session.user.id,
    activeOrganizationIdFromSession:
      session.session.activeOrganizationId ?? null,
  });
  const active = data.active;

  if (!active) {
    return <ZeroOrganizationView />;
  }

  return (
    <ActiveOrganizationView active={active} currentUserId={session.user.id} />
  );
}
