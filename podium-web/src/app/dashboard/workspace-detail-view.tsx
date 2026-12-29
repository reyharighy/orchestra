import Link from "next/link";
import { Plus, UserPlus } from "lucide-react";

import { RoleBadge } from "@/components/role-badge";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/section";
import type { WorkspaceDetailData } from "@/lib/auth/detail-views";
import { formatCount } from "@/lib/pluralize";

import {
  assignWorkspaceAdminAction,
  createProjectAction,
  deleteProjectAction,
  deleteWorkspaceAction,
  removeWorkspaceAdminAction,
  renameProjectAction,
  renameWorkspaceAction,
  revokeGrantAction,
  setTeamGrantAction,
} from "./actions";
import { ActionDialog } from "./action-dialog";
import { RowActionMenu } from "./row-action-menu";

export function WorkspaceDetailView({
  data,
  currentUserId,
}: {
  data: WorkspaceDetailData;
  currentUserId: string;
}) {
  const {
    workspace,
    workspaceAdmins,
    grants,
    projects,
    teams,
    members,
    isWorkspaceAdmin,
  } = data;
  const assignableMembers = members.filter((memberRecord) => {
    if (memberRecord.role === "owner") return false;
    if (workspaceAdmins.some((admin) => admin.userId === memberRecord.userId)) {
      return false;
    }
    if (memberRecord.role === "admin" && !data.isOrganizationOwner) {
      return false;
    }
    return true;
  });

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8">
      <PageHeader
        back={{ href: "/dashboard", label: "Workspaces" }}
        eyebrow={data.organization.name}
        title={workspace.name}
        description={`Manage workspace settings, administrators, grants, and projects in ${data.organization.name}.`}
        meta={
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs text-muted-foreground">
              Slug{" "}
              <span className="font-mono text-foreground">
                {workspace.slug}
              </span>
            </p>
            {isWorkspaceAdmin ? <RoleBadge role="workspace_admin" /> : null}
          </div>
        }
        action={
          <RowActionMenu
            label={`Actions for ${workspace.name}`}
            actions={[
              {
                kind: "dialog",
                label: "Rename",
                icon: "edit",
                title: "Rename workspace",
                description:
                  "Renaming does not change the immutable workspace slug.",
                action: renameWorkspaceAction,
                hiddenFields: { workspaceId: workspace.id },
                fields: [
                  {
                    name: "name",
                    label: "Workspace name",
                    defaultValue: workspace.name,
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
                title: `Delete “${workspace.name}”?`,
                description:
                  "This removes the workspace, its projects, related grants, and workspace-admin assignments. This cannot be undone.",
                action: deleteWorkspaceAction,
                hiddenFields: { workspaceId: workspace.id },
                submitLabel: "Delete workspace",
                pendingLabel: "Deleting…",
                destructive: true,
                afterSuccessHref: "/dashboard",
              },
            ]}
          />
        }
      />

      <div className="mt-8 grid gap-10">
        <Section
          title="Workspace admins"
          description={
            data.canManageOrganization
              ? "Workspace admins administer this workspace and its projects. They cannot manage other users' workspace-admin assignments."
              : "Organization owners and admins manage workspace-admin assignments. You can remove your own assignment."
          }
          action={
            data.canManageOrganization && assignableMembers.length > 0 ? (
              <ActionDialog
                trigger={{
                  label: "Assign admin",
                  variant: "outline",
                  size: "sm",
                  icon: <UserPlus aria-hidden="true" />,
                }}
                title="Assign workspace admin"
                description="Choose an organization member to administer this workspace and its projects."
                action={assignWorkspaceAdminAction}
                hiddenFields={{ workspaceId: workspace.id }}
                fields={[
                  {
                    name: "userId",
                    label: "Member",
                    type: "select",
                    options: assignableMembers.map((memberRecord) => ({
                      value: memberRecord.userId,
                      label:
                        memberRecord.role === "admin"
                          ? `${memberRecord.name} (${memberRecord.email}) — organization admin → workspace admin`
                          : `${memberRecord.name} (${memberRecord.email})`,
                    })),
                  },
                ]}
                submitLabel="Assign workspace admin"
                pendingLabel="Assigning…"
              />
            ) : null
          }
        >
          {workspaceAdmins.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No workspace admins assigned.
            </p>
          ) : (
            <ul>
              {workspaceAdmins.map((admin) => {
                const isSelf = admin.userId === currentUserId;
                const canRemove = data.canManageOrganization || isSelf;
                return (
                  <li
                    key={admin.id}
                    className="flex items-center gap-3 border-b border-border px-1 py-4 hover:bg-muted/70"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {admin.name}
                        {isSelf ? " (you)" : ""}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {admin.email}
                      </p>
                    </div>
                    <RowActionMenu
                      label={`Actions for ${admin.name}`}
                      actions={
                        canRemove
                          ? [
                              {
                                kind: "dialog" as const,
                                label: isSelf
                                  ? "Remove my workspace admin assignment"
                                  : "Remove workspace admin",
                                icon: "remove-user" as const,
                                variant: "destructive" as const,
                                title: isSelf
                                  ? "Remove your workspace admin assignment?"
                                  : `Remove ${admin.name} as workspace admin?`,
                                description: isSelf
                                  ? "You will lose admin access to this workspace. An organization owner or admin can assign you again."
                                  : `${admin.name} (${admin.email}) will lose admin access to this workspace.`,
                                action: removeWorkspaceAdminAction,
                                hiddenFields: {
                                  workspaceId: workspace.id,
                                  userId: admin.userId,
                                },
                                submitLabel: isSelf
                                  ? "Remove assignment"
                                  : "Remove workspace admin",
                                pendingLabel: "Removing…",
                                destructive: true,
                              },
                            ]
                          : []
                      }
                    />
                  </li>
                );
              })}
            </ul>
          )}
          {data.canManageOrganization && assignableMembers.length === 0 ? (
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              Invite members before assigning workspace admins.
            </p>
          ) : null}
        </Section>

        <Section
          title="Workspace-wide grants"
          description="Workspace-wide grants apply to every project in this workspace. Effective access is the highest of workspace-wide and project-specific grants; project grants cannot lower a workspace-wide grant. Team grants are for AI agents and never give human users dashboard access."
          action={
            teams.length > 0 ? (
              <ActionDialog
                trigger={{
                  label: "Add grant",
                  variant: "outline",
                  size: "sm",
                  icon: <Plus aria-hidden="true" />,
                }}
                title="Add workspace grant"
                description="Grant a team access to every project in this workspace."
                action={setTeamGrantAction}
                hiddenFields={{
                  scopeType: "workspace",
                  scopeId: workspace.id,
                }}
                fields={[
                  {
                    name: "teamId",
                    label: "Team",
                    type: "select",
                    options: teams.map((team) => ({
                      value: team.id,
                      label: team.name,
                    })),
                  },
                  {
                    name: "role",
                    label: "Role",
                    type: "select",
                    defaultValue: "viewer",
                    options: [
                      { value: "viewer", label: "Viewer" },
                      { value: "editor", label: "Editor" },
                    ],
                  },
                ]}
                submitLabel="Save workspace grant"
                pendingLabel="Saving…"
              />
            ) : null
          }
        >
          {grants.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No workspace-wide grants on this workspace.
              {teams.length === 0 ? (
                <>
                  {" "}
                  <Link
                    href="/dashboard/teams"
                    className="font-medium text-foreground underline underline-offset-4"
                  >
                    Create a team
                  </Link>{" "}
                  before granting access.
                </>
              ) : null}
            </p>
          ) : (
            <ul>
              {grants.map((grant) => (
                <li
                  key={grant.id}
                  className="flex items-center gap-3 border-b border-border px-1 py-4 hover:bg-muted/70"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {grant.teamName}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Workspace-wide grant
                    </p>
                  </div>
                  <RoleBadge role={grant.role} />
                  <RowActionMenu
                    label={`Actions for ${grant.teamName} grant`}
                    actions={[
                      {
                        kind: "dialog",
                        label: "Revoke grant",
                        icon: "revoke",
                        variant: "destructive",
                        title: `Revoke ${grant.teamName} grant?`,
                        description: `This removes the ${grant.role} workspace-wide grant from ${grant.teamName}.`,
                        action: revokeGrantAction,
                        hiddenFields: { grantId: grant.id },
                        submitLabel: "Revoke grant",
                        pendingLabel: "Revoking…",
                        destructive: true,
                      },
                    ]}
                  />
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section
          title="Projects"
          description="Projects inherit workspace-wide grants and can add higher project-specific access."
          action={
            <ActionDialog
              trigger={{
                label: "New project",
                size: "sm",
                icon: <Plus aria-hidden="true" />,
              }}
              title="Create project"
              description="Projects organize pipelines, runs, models, datasets, and deployments."
              action={createProjectAction}
              hiddenFields={{ workspaceId: workspace.id }}
              fields={[
                {
                  name: "name",
                  label: "Project name",
                  placeholder: "Project name",
                  required: true,
                  maxLength: 80,
                },
              ]}
              submitLabel="Create project"
              pendingLabel="Creating…"
            />
          }
        >
          {projects.length === 0 ? (
            <p className="text-sm text-muted-foreground">No projects yet.</p>
          ) : (
            <ul>
              {projects.map((entry) => (
                <li
                  key={entry.project.id}
                  className="flex items-center gap-3 border-b border-border px-1 py-4 hover:bg-muted/70"
                >
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/dashboard/projects/${entry.project.id}`}
                      className="truncate text-sm font-medium underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                    >
                      {entry.project.name}
                    </Link>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      <span className="font-mono">{entry.project.slug}</span> ·{" "}
                      {formatCount(entry.grants.length, "project grant")}
                    </p>
                  </div>
                  <RowActionMenu
                    label={`Actions for ${entry.project.name}`}
                    actions={[
                      {
                        kind: "link",
                        label: "Open project",
                        href: `/dashboard/projects/${entry.project.id}`,
                        icon: "open",
                      },
                      {
                        kind: "dialog",
                        label: "Rename",
                        icon: "edit",
                        title: "Rename project",
                        description:
                          "Renaming does not change the immutable project slug.",
                        action: renameProjectAction,
                        hiddenFields: { projectId: entry.project.id },
                        fields: [
                          {
                            name: "name",
                            label: "Project name",
                            defaultValue: entry.project.name,
                            required: true,
                            maxLength: 80,
                          },
                        ],
                        submitLabel: "Rename project",
                        pendingLabel: "Saving…",
                      },
                      {
                        kind: "dialog",
                        label: "Delete",
                        icon: "trash",
                        variant: "destructive",
                        title: `Delete “${entry.project.name}”?`,
                        description:
                          "This removes the project and its project-specific grants. This cannot be undone.",
                        action: deleteProjectAction,
                        hiddenFields: { projectId: entry.project.id },
                        submitLabel: "Delete project",
                        pendingLabel: "Deleting…",
                        destructive: true,
                      },
                    ]}
                  />
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </div>
  );
}
