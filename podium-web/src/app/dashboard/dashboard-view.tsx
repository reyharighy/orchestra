import { io } from "next/cache";
import Link from "next/link";

import { AppHeader } from "@/components/app-header";
import {
  type ActiveOrganizationDashboard,
  type DashboardGrantEntry,
  type DashboardProjectEntry,
  type DashboardWorkspaceEntry,
  type DashboardData,
  getDashboardData,
} from "@/lib/auth/dashboard";
import {
  getProjectGrantAccessSummary,
  type GrantRole,
  type ProjectGrantAccessSummary,
} from "@/lib/auth/permissions";
import { requireSession } from "@/lib/auth/session";
import { formatCount } from "@/lib/pluralize";

import {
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
} from "./actions";
import { ActionForm } from "./action-form";
import { OrganizationSwitcher } from "./organization-switcher";
import { ProjectGrantForm } from "./project-grant-form";

export type WorkspaceCardContext = Pick<
  ActiveOrganizationDashboard,
  "canManageOrganization" | "isOrganizationOwner" | "members" | "teams"
>;

export type TeamRegistryContext = Pick<
  ActiveOrganizationDashboard,
  "organization" | "canManageOrganization" | "canManageTeams" | "teams"
>;

export type OrganizationManagementContext = Pick<
  ActiveOrganizationDashboard,
  | "organization"
  | "role"
  | "canManageOrganization"
  | "canDeleteOrganization"
  | "isOrganizationOwner"
  | "members"
  | "invitations"
  | "organizationTransfers"
>;

export function RoleBadge({ role }: { role: string }) {
  const label =
    role === "owner"
      ? "Owner"
      : role === "admin"
        ? "Organization admin"
        : role === "workspace_admin"
          ? "Workspace admin"
          : role === "member"
            ? "Member"
            : role;
  const prominent =
    role === "owner" || role === "admin" || role === "workspace_admin";
  return (
    <span
      className={
        prominent
          ? "inline-flex items-center rounded-full bg-slate-900 px-2 py-0.5 text-[11px] font-semibold text-white"
          : "inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700"
      }
    >
      {label}
    </span>
  );
}

function Panel({
  title,
  description,
  children,
  id,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  id?: string;
}) {
  return (
    <section
      id={id}
      className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5"
    >
      <div>
        <h3 className="text-sm font-semibold text-slate-950">{title}</h3>
        {description ? (
          <p className="mt-1 text-xs leading-5 text-slate-500">{description}</p>
        ) : null}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function GrantList({
  grants,
  emptyLabel,
}: {
  grants: DashboardGrantEntry[];
  emptyLabel: string;
}) {
  if (grants.length === 0) {
    return <p className="text-sm text-slate-500">{emptyLabel}</p>;
  }

  return (
    <ul className="divide-y divide-slate-100 rounded-lg border border-slate-100">
      {grants.map((grant) => (
        <li
          key={grant.id}
          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
        >
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-slate-800">
              {grant.teamName}
            </p>
            <p className="text-xs text-slate-500">Role: {grant.role}</p>
          </div>
          <ActionForm
            action={revokeGrantAction}
            hiddenFields={{ grantId: grant.id }}
            fields={[]}
            submitLabel="Revoke grant"
            pendingLabel="Revoking…"
          />
        </li>
      ))}
    </ul>
  );
}

function GrantForm({
  teams,
  scopeId,
  label,
}: {
  teams: Array<{ id: string; name: string }>;
  scopeId: string;
  label: string;
}) {
  if (teams.length === 0) {
    return (
      <p className="text-xs text-slate-500">
        Create a team in the team registry before granting access.
      </p>
    );
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
      <p className="text-xs font-medium text-slate-700">{label}</p>
      <div className="mt-2">
        <ActionForm
          action={setTeamGrantAction}
          hiddenFields={{ scopeType: "workspace", scopeId }}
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
              label: "Workspace-wide role",
              type: "select",
              defaultValue: "viewer",
              options: [
                { value: "viewer", label: "viewer" },
                { value: "editor", label: "editor" },
              ],
            },
          ]}
          submitLabel="Save workspace grant"
          pendingLabel="Saving…"
          resetOnSuccess={false}
          layout="inline"
        />
      </div>
    </div>
  );
}

function InheritedGrantList({ grants }: { grants: DashboardGrantEntry[] }) {
  if (grants.length === 0) {
    return (
      <p className="text-sm text-slate-500">
        No inherited workspace-wide grants.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-slate-100 rounded-lg border border-slate-100">
      {grants.map((grant) => (
        <li key={grant.id} className="px-3 py-2">
          <p className="truncate text-sm font-medium text-slate-800">
            {grant.teamName}
          </p>
          <p className="text-xs text-slate-500">
            Role: {grant.role} · inherited from workspace-wide grant
          </p>
        </li>
      ))}
    </ul>
  );
}

function ProjectGrantList({
  grants,
  workspaceGrants,
}: {
  grants: DashboardGrantEntry[];
  workspaceGrants: DashboardGrantEntry[];
}) {
  if (grants.length === 0) {
    return (
      <p className="text-sm text-slate-500">No project-specific grants.</p>
    );
  }

  return (
    <ul className="divide-y divide-slate-100 rounded-lg border border-slate-100">
      {grants.map((grant) => {
        const workspaceRole =
          workspaceGrants.find((entry) => entry.teamId === grant.teamId)
            ?.role ?? null;
        const summary = getProjectGrantAccessSummary(workspaceRole, grant.role);
        const noEffect = summary?.projectGrantHasNoEffect ?? false;

        return (
          <li
            key={grant.id}
            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-slate-800">
                {grant.teamName}
              </p>
              <p className="text-xs text-slate-500">Role: {grant.role}</p>
              {noEffect ? (
                <p className="mt-1 text-[11px] leading-4 text-amber-700">
                  No effect: workspace-wide grant already gives {workspaceRole}.
                </p>
              ) : null}
            </div>
            <ActionForm
              action={revokeGrantAction}
              hiddenFields={{ grantId: grant.id }}
              fields={[]}
              submitLabel="Revoke grant"
              pendingLabel="Revoking…"
            />
          </li>
        );
      })}
    </ul>
  );
}

function EffectiveAccessList({
  workspaceGrants,
  projectGrants,
}: {
  workspaceGrants: DashboardGrantEntry[];
  projectGrants: DashboardGrantEntry[];
}) {
  const entries = new Map<
    string,
    {
      teamName: string;
      workspaceRole: GrantRole | null;
      projectRole: GrantRole | null;
    }
  >();

  for (const grant of workspaceGrants) {
    entries.set(grant.teamId, {
      teamName: grant.teamName,
      workspaceRole: grant.role,
      projectRole: null,
    });
  }
  for (const grant of projectGrants) {
    const existing = entries.get(grant.teamId);
    entries.set(grant.teamId, {
      teamName: existing?.teamName ?? grant.teamName,
      workspaceRole: existing?.workspaceRole ?? null,
      projectRole: grant.role,
    });
  }

  const rows: Array<{
    teamId: string;
    teamName: string;
    workspaceRole: GrantRole | null;
    projectRole: GrantRole | null;
    summary: ProjectGrantAccessSummary;
  }> = [];

  for (const [teamId, value] of entries) {
    const summary = getProjectGrantAccessSummary(
      value.workspaceRole,
      value.projectRole,
    );
    if (summary) rows.push({ teamId, ...value, summary });
  }

  if (rows.length === 0) {
    return (
      <p className="text-sm text-slate-500">
        No effective team access on this project yet.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-slate-100 rounded-lg border border-slate-100">
      {rows.map((row) => {
        const { summary } = row;
        let description: string;
        if (summary.source === "workspace") {
          description = "from workspace-wide grant";
        } else if (summary.source === "project") {
          description = "from project-specific grant";
        } else if (summary.projectGrantHasNoEffect) {
          description = `workspace-wide grant already gives ${row.workspaceRole}; project-specific grant has no effect`;
        } else {
          description = `workspace-wide ${row.workspaceRole} + project-specific ${row.projectRole}; highest role applies`;
        }

        return (
          <li
            key={row.teamId}
            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-slate-800">
                {row.teamName}
              </p>
              <p className="text-xs text-slate-500">{description}</p>
            </div>
            <span className="inline-flex items-center rounded-full bg-slate-900 px-2 py-0.5 text-[11px] font-semibold text-white">
              {summary.role}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function ProjectItem({
  entry,
  teams,
  workspaceGrants,
  showOpenLink = true,
}: {
  entry: DashboardProjectEntry;
  teams: Array<{ id: string; name: string }>;
  workspaceGrants: DashboardGrantEntry[];
  showOpenLink?: boolean;
}) {
  const { project, grants } = entry;
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-900">
            {project.name}
          </p>
          <p className="text-[11px] text-slate-500">Slug: {project.slug}</p>
          {showOpenLink ? (
            <Link
              href={`/dashboard/projects/${project.id}`}
              className="mt-1 inline-block text-xs font-medium text-slate-700 underline-offset-2 hover:text-slate-950 hover:underline"
            >
              Open project
            </Link>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <ActionForm
            action={renameProjectAction}
            hiddenFields={{ projectId: project.id }}
            fields={[
              {
                name: "name",
                ariaLabel: `Rename project ${project.name}`,
                defaultValue: project.name,
                required: true,
                maxLength: 80,
                placeholder: "Project name",
              },
            ]}
            submitLabel="Rename project"
            pendingLabel="Saving…"
            resetOnSuccess={false}
            layout="inline"
          />
          <ActionForm
            action={deleteProjectAction}
            hiddenFields={{ projectId: project.id }}
            fields={[]}
            submitLabel="Delete project"
            pendingLabel="Deleting…"
            confirmMessage={`Delete project "${project.name}" and its grants?`}
          />
        </div>
      </div>

      <div className="mt-4 space-y-4">
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
            Effective access
          </p>
          <EffectiveAccessList
            workspaceGrants={workspaceGrants}
            projectGrants={grants}
          />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
            Inherited from workspace
          </p>
          <InheritedGrantList grants={workspaceGrants} />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
            Project-specific grants
          </p>
          <p className="text-[11px] leading-4 text-slate-500">
            Add access for this project only or raise the role. Project-specific
            grants cannot lower a workspace-wide grant.
          </p>
          <ProjectGrantList grants={grants} workspaceGrants={workspaceGrants} />
          <ProjectGrantForm
            scopeId={project.id}
            teams={teams}
            workspaceGrants={workspaceGrants}
          />
        </div>
      </div>
    </div>
  );
}

export function WorkspaceCard({
  entry,
  active,
  currentUserId,
  showOpenLink = true,
}: {
  entry: DashboardWorkspaceEntry;
  active: WorkspaceCardContext;
  currentUserId: string;
  showOpenLink?: boolean;
}) {
  const { workspace, grants, projects, workspaceAdmins, isWorkspaceAdmin } =
    entry;
  const assignableMembers = active.members.filter((memberRecord) => {
    if (memberRecord.role === "owner") return false;
    if (memberRecord.role === "admin" && !active.isOrganizationOwner) {
      return false;
    }
    return true;
  });

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-base font-semibold text-slate-950">
              {workspace.name}
            </h3>
            {isWorkspaceAdmin ? <RoleBadge role="workspace_admin" /> : null}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            Slug: {workspace.slug}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className="text-xs text-slate-500">
            {formatCount(projects.length, "project")}
          </span>
          {showOpenLink ? (
            <Link
              href={`/dashboard/workspaces/${workspace.id}`}
              className="text-xs font-medium text-slate-700 underline-offset-2 hover:text-slate-950 hover:underline"
            >
              Open workspace
            </Link>
          ) : null}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-end gap-3">
        <ActionForm
          action={renameWorkspaceAction}
          hiddenFields={{ workspaceId: workspace.id }}
          fields={[
            {
              name: "name",
              ariaLabel: `Rename workspace ${workspace.name}`,
              defaultValue: workspace.name,
              required: true,
              maxLength: 80,
              placeholder: "Workspace name",
            },
          ]}
          submitLabel="Rename workspace"
          pendingLabel="Saving…"
          resetOnSuccess={false}
          layout="inline"
        />
        <ActionForm
          action={deleteWorkspaceAction}
          hiddenFields={{ workspaceId: workspace.id }}
          fields={[]}
          submitLabel="Delete workspace"
          pendingLabel="Deleting…"
          confirmMessage={`Delete workspace "${workspace.name}", its projects, and related grants and assignments?`}
        />
      </div>

      <div className="mt-5 space-y-4">
        <Panel
          title="Workspace admins"
          description={
            active.canManageOrganization
              ? "Workspace admins administer this workspace and all its projects. They cannot manage other users' workspace-admin assignments."
              : "Organization owners and admins manage workspace-admin assignments. You can remove your own assignment."
          }
        >
          {workspaceAdmins.length === 0 ? (
            <p className="text-sm text-slate-500">
              No workspace admins assigned.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-100">
              {workspaceAdmins.map((admin) => {
                const isSelf = admin.userId === currentUserId;
                const canRemove = active.canManageOrganization || isSelf;
                return (
                  <li
                    key={admin.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-800">
                        {admin.name}
                        {isSelf ? " (you)" : ""}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {admin.email}
                      </p>
                    </div>
                    {canRemove ? (
                      <ActionForm
                        action={removeWorkspaceAdminAction}
                        hiddenFields={{
                          workspaceId: workspace.id,
                          userId: admin.userId,
                        }}
                        fields={[]}
                        submitLabel={
                          isSelf
                            ? "Remove my workspace admin assignment"
                            : "Remove workspace admin"
                        }
                        pendingLabel="Removing…"
                        confirmMessage={
                          isSelf
                            ? "Remove your workspace admin assignment for this workspace?"
                            : undefined
                        }
                      />
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}

          {active.canManageOrganization ? (
            <div className="mt-4">
              {assignableMembers.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Invite members before assigning workspace admins.
                </p>
              ) : (
                <ActionForm
                  action={assignWorkspaceAdminAction}
                  hiddenFields={{ workspaceId: workspace.id }}
                  fields={[
                    {
                      name: "userId",
                      label: `Assign workspace admin for ${workspace.name}`,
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
                  layout="inline"
                />
              )}
            </div>
          ) : null}
        </Panel>

        <Panel
          title="Workspace-wide grants"
          description="Workspace-wide grants apply to every project in this workspace. Effective access is the highest of workspace-wide and project-specific grants: project-specific grants can add access or raise the role for one project, but cannot lower a workspace-wide grant. Team grants are for AI-agent execution access and never give human users dashboard access."
        >
          <div className="space-y-3">
            <GrantList
              grants={grants}
              emptyLabel="No workspace-wide grants on this workspace."
            />
            <GrantForm
              teams={active.teams}
              scopeId={workspace.id}
              label={`Add a workspace-wide grant for ${workspace.name}`}
            />
          </div>
        </Panel>

        <Panel title="Projects">
          {projects.length === 0 ? (
            <p className="text-sm text-slate-500">No projects yet.</p>
          ) : (
            <div className="space-y-3">
              {projects.map((projectEntry) => (
                <ProjectItem
                  key={projectEntry.project.id}
                  entry={projectEntry}
                  teams={active.teams}
                  workspaceGrants={grants}
                />
              ))}
            </div>
          )}

          <div className="mt-4 border-t border-slate-100 pt-4">
            <ActionForm
              action={createProjectAction}
              hiddenFields={{ workspaceId: workspace.id }}
              fields={[
                {
                  name: "name",
                  label: "New project name",
                  placeholder: "Project name",
                  required: true,
                  maxLength: 80,
                },
              ]}
              submitLabel="Create project"
              pendingLabel="Creating…"
              layout="inline"
            />
          </div>
        </Panel>
      </div>
    </article>
  );
}

export function TeamRegistry({ active }: { active: TeamRegistryContext }) {
  if (!active.canManageTeams) return null;

  return (
    <Panel
      title="Team registry"
      description={
        active.canManageOrganization
          ? "Teams represent AI agents or groups of agents. They are reusable organization-level grant subjects with no human members; deleting a team removes all of its grants."
          : "Teams are shared across the organization. As a workspace admin you can create, rename, or delete teams for the whole organization; deleting a team removes all of its grants."
      }
    >
      <div className="space-y-4">
        <ActionForm
          action={createTeamAction}
          hiddenFields={{ organizationId: active.organization.id }}
          fields={[
            {
              name: "name",
              label: "New team name",
              placeholder: "Team name",
              required: true,
              maxLength: 80,
            },
          ]}
          submitLabel="Create team"
          pendingLabel="Creating…"
          layout="inline"
        />

        {active.teams.length === 0 ? (
          <p className="text-sm text-slate-500">No teams yet.</p>
        ) : (
          <ul className="space-y-3">
            {active.teams.map((team) => (
              <li
                key={team.id}
                className="rounded-lg border border-slate-200 bg-slate-50 p-3"
              >
                <div className="flex flex-wrap items-end gap-3">
                  <ActionForm
                    action={renameTeamAction}
                    hiddenFields={{ teamId: team.id }}
                    fields={[
                      {
                        name: "name",
                        ariaLabel: `Rename team ${team.name}`,
                        defaultValue: team.name,
                        required: true,
                        maxLength: 80,
                        placeholder: "Team name",
                      },
                    ]}
                    submitLabel="Rename team"
                    pendingLabel="Saving…"
                    resetOnSuccess={false}
                    layout="inline"
                  />
                  <ActionForm
                    action={deleteTeamAction}
                    hiddenFields={{ teamId: team.id }}
                    fields={[]}
                    submitLabel="Delete team"
                    pendingLabel="Deleting…"
                    confirmMessage={`Delete team "${team.name}" and all of its grants?`}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Panel>
  );
}

export function OrganizationManagement({
  active,
  currentUserId,
}: {
  active: OrganizationManagementContext;
  currentUserId: string;
}) {
  if (!active.canManageOrganization) return null;

  const ownerMemberIds = new Set(
    active.members.filter((m) => m.role === "owner").map((m) => m.userId),
  );
  const pendingTransferTargets = new Set(
    active.organizationTransfers.map((transfer) => transfer.toUserId),
  );

  return (
    <div className="space-y-4">
      <Panel
        title="Organization members"
        description="All users enter as members through invitation acceptance. Owners manage organization admins; owners and admins manage workspace-admin assignments inside each workspace."
      >
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-100">
          {active.members.map((memberRecord) => {
            const isSelf = memberRecord.userId === currentUserId;
            const canOwnerManageRole = active.isOrganizationOwner && !isSelf;
            const canKick =
              !isSelf &&
              memberRecord.role === "member" &&
              (active.isOrganizationOwner || active.role === "admin");
            const canRequestTransfer =
              active.isOrganizationOwner &&
              !isSelf &&
              !ownerMemberIds.has(memberRecord.userId) &&
              !pendingTransferTargets.has(memberRecord.userId);

            return (
              <li key={memberRecord.id} className="space-y-2 px-3 py-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-800">
                      {memberRecord.name}
                      {isSelf ? " (you)" : ""}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {memberRecord.email}
                    </p>
                  </div>
                  <RoleBadge role={memberRecord.role} />
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  {canOwnerManageRole && memberRecord.role === "member" ? (
                    <ActionForm
                      action={promoteOrganizationAdminAction}
                      hiddenFields={{
                        organizationId: active.organization.id,
                        userId: memberRecord.userId,
                      }}
                      fields={[]}
                      submitLabel="Make organization admin"
                      pendingLabel="Saving…"
                    />
                  ) : null}
                  {canOwnerManageRole && memberRecord.role === "admin" ? (
                    <ActionForm
                      action={demoteOrganizationAdminAction}
                      hiddenFields={{
                        organizationId: active.organization.id,
                        userId: memberRecord.userId,
                      }}
                      fields={[]}
                      submitLabel="Remove organization admin"
                      pendingLabel="Saving…"
                    />
                  ) : null}
                  {canRequestTransfer ? (
                    <ActionForm
                      action={requestOwnershipTransferAction}
                      hiddenFields={{
                        organizationId: active.organization.id,
                        userId: memberRecord.userId,
                      }}
                      fields={[]}
                      submitLabel="Transfer ownership"
                      pendingLabel="Requesting…"
                      confirmMessage={`Ask ${memberRecord.name} to become an owner of this organization?`}
                    />
                  ) : null}
                  {canKick ? (
                    <ActionForm
                      action={kickOrganizationMemberAction}
                      hiddenFields={{
                        organizationId: active.organization.id,
                        userId: memberRecord.userId,
                      }}
                      fields={[]}
                      submitLabel="Remove member"
                      pendingLabel="Removing…"
                      confirmMessage={`Remove ${memberRecord.email} from the organization?`}
                    />
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>

        {active.organizationTransfers.length > 0 ? (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">
              Pending ownership transfers
            </p>
            <ul className="mt-2 space-y-2">
              {active.organizationTransfers.map((transfer) => (
                <li
                  key={transfer.id}
                  className="flex flex-wrap items-center justify-between gap-2 text-sm text-amber-900"
                >
                  <span>
                    {transfer.fromName} → {transfer.toName} ({transfer.toEmail})
                    · {transfer.status}
                  </span>
                  <ActionForm
                    action={cancelOwnershipTransferAction}
                    hiddenFields={{ transferId: transfer.id }}
                    fields={[]}
                    submitLabel="Cancel transfer"
                    pendingLabel="Cancelling…"
                  />
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </Panel>

      <Panel
        title="Organization invitations"
        description="Email invitations are organization-only, expire after 24 hours, and always grant the member role. Accepting an invitation gives no workspace, project, or team access by itself."
      >
        <ActionForm
          action={createInvitationAction}
          hiddenFields={{ organizationId: active.organization.id }}
          fields={[
            {
              name: "email",
              label: "Invite by email",
              type: "email",
              placeholder: "person@example.com",
              required: true,
              maxLength: 254,
            },
          ]}
          submitLabel="Send invitation"
          pendingLabel="Sending…"
          layout="inline"
        />

        <div className="mt-4">
          {active.invitations.length === 0 ? (
            <p className="text-sm text-slate-500">No pending invitations.</p>
          ) : (
            <ul className="space-y-3">
              {active.invitations.map((invite) => (
                <li
                  key={invite.id}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-3"
                >
                  <p className="text-sm font-medium text-slate-800">
                    {invite.email}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Invited by {invite.inviterName} ({invite.inviterEmail}) ·
                    Role: {invite.role} · Expires{" "}
                    {invite.expiresAt
                      .toISOString()
                      .slice(0, 16)
                      .replace("T", " ")}{" "}
                    UTC
                  </p>
                  <div className="mt-2 flex flex-wrap items-end gap-2">
                    <ActionForm
                      action={resendInvitationAction}
                      hiddenFields={{ invitationId: invite.id }}
                      fields={[]}
                      submitLabel="Resend invitation"
                      pendingLabel="Sending…"
                      successCooldownSeconds={60}
                    />
                    <ActionForm
                      action={revokeInvitationAction}
                      hiddenFields={{ invitationId: invite.id }}
                      fields={[]}
                      submitLabel="Revoke invitation"
                      pendingLabel="Revoking…"
                      confirmMessage={`Revoke the invitation for ${invite.email}?`}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Panel>

      <Panel
        title="Your membership"
        description="Self-demotion releases your own role and ends at organization member without requiring another user."
      >
        <div className="flex flex-wrap items-end gap-3">
          {active.role === "owner" ? (
            <ActionForm
              action={selfDemoteOrganizationRoleAction}
              hiddenFields={{ organizationId: active.organization.id }}
              fields={[]}
              submitLabel="Step down to member"
              pendingLabel="Saving…"
              confirmMessage="Step down from organization owner to member? You need another owner remaining."
            />
          ) : null}
          {active.role === "admin" ? (
            <ActionForm
              action={selfDemoteOrganizationRoleAction}
              hiddenFields={{ organizationId: active.organization.id }}
              fields={[]}
              submitLabel="Step down to member"
              pendingLabel="Saving…"
            />
          ) : null}
        </div>
        {active.canDeleteOrganization ? (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-red-800">
              Delete organization
            </p>
            <p className="mt-1 text-xs leading-5 text-red-700">
              Deletes the organization and cascades its memberships, workspace
              admins, workspaces, projects, teams, grants, invitations, and
              ownership transfers. This cannot be undone.
            </p>
            <div className="mt-3">
              <ActionForm
                action={deleteOrganizationAction}
                hiddenFields={{ organizationId: active.organization.id }}
                fields={[
                  {
                    name: "confirmationName",
                    label: `Type "${active.organization.name}" to confirm deletion`,
                    required: true,
                    maxLength: 80,
                  },
                ]}
                submitLabel="Delete organization"
                pendingLabel="Deleting…"
                confirmMessage={`Permanently delete organization "${active.organization.name}" and all of its resources?`}
                layout="inline"
              />
            </div>
          </div>
        ) : null}
      </Panel>
    </div>
  );
}

export function IncomingOwnershipTransfers({
  transfers,
}: {
  transfers: ActiveOrganizationDashboard["incomingTransfers"];
}) {
  if (transfers.length === 0) return null;

  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
      <h3 className="text-sm font-semibold text-amber-900">
        Ownership transfer request
      </h3>
      {transfers.map((transfer) => (
        <div key={transfer.id} className="mt-2 space-y-2">
          <p className="text-sm text-amber-900">
            {transfer.fromName} ({transfer.fromEmail}) invited you to become a
            co-owner of {transfer.organizationName}. Existing owners remain
            owners.
          </p>
          <div className="flex flex-wrap items-end gap-2">
            <ActionForm
              action={acceptOwnershipTransferAction}
              hiddenFields={{ transferId: transfer.id }}
              fields={[]}
              submitLabel="Accept ownership"
              pendingLabel="Accepting…"
            />
            <ActionForm
              action={declineOwnershipTransferAction}
              hiddenFields={{ transferId: transfer.id }}
              fields={[]}
              submitLabel="Decline ownership"
              pendingLabel="Declining…"
            />
          </div>
        </div>
      ))}
    </div>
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
    <Panel
      title="Your membership"
      description="Self-demotion releases your own role or workspace-admin assignment without requiring another user."
    >
      <div className="flex flex-wrap items-end gap-3">
        {active.role === "owner" ? (
          <ActionForm
            action={selfDemoteOrganizationRoleAction}
            hiddenFields={{ organizationId: active.organization.id }}
            fields={[]}
            submitLabel="Step down to member"
            pendingLabel="Saving…"
            confirmMessage="Step down from organization owner to member? You need another owner remaining."
          />
        ) : null}
        {active.role === "admin" ? (
          <ActionForm
            action={selfDemoteOrganizationRoleAction}
            hiddenFields={{ organizationId: active.organization.id }}
            fields={[]}
            submitLabel="Step down to member"
            pendingLabel="Saving…"
          />
        ) : null}
        {active.role === "member" && ownWorkspaceAssignments === 0 ? (
          <ActionForm
            action={leaveOrganizationAction}
            hiddenFields={{ organizationId: active.organization.id }}
            fields={[]}
            submitLabel="Leave organization"
            pendingLabel="Leaving…"
            confirmMessage={`Leave ${active.organization.name}?`}
          />
        ) : null}
      </div>
      {active.role === "member" && ownWorkspaceAssignments > 0 ? (
        <p className="mt-2 text-xs leading-5 text-slate-500">
          Remove your workspace-admin assignments below before leaving the
          organization.
        </p>
      ) : null}
    </Panel>
  );
}

function Notifications({
  notifications,
}: {
  notifications: DashboardData["notifications"];
}) {
  if (notifications.length === 0) return null;
  return (
    <div className="space-y-2">
      {notifications.map((notification) => (
        <div
          key={notification.id}
          role="status"
          className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900"
        >
          <p>{notification.message}</p>
          <ActionForm
            action={dismissNotificationAction}
            hiddenFields={{ notificationId: notification.id }}
            fields={[]}
            submitLabel="Dismiss"
            pendingLabel="Dismissing…"
          />
        </div>
      ))}
    </div>
  );
}

function ZeroOrganizationView({ data }: { data: DashboardData }) {
  return (
    <div className="mt-8 space-y-6">
      <Notifications notifications={data.notifications} />
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-semibold text-slate-950">
          Create or join an organization
        </h2>
        <p className="mt-1.5 text-sm leading-6 text-slate-600">
          You don&apos;t belong to any organization yet. Create one below, or
          open an invitation link from an organization owner or admin to join an
          existing organization.
        </p>
        <div className="mt-4 max-w-xl">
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
      </section>
    </div>
  );
}

function ActiveOrganizationView({
  data,
  active,
  currentUserId,
}: {
  data: DashboardData;
  active: ActiveOrganizationDashboard;
  currentUserId: string;
}) {
  const plainMemberWithNoAccess =
    active.role === "member" && !active.canManageTeams;

  return (
    <div className="mt-8 space-y-8">
      <Notifications notifications={data.notifications} />

      <IncomingOwnershipTransfers transfers={active.incomingTransfers} />

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-lg font-semibold text-slate-950">
                {active.organization.name}
              </h2>
              <RoleBadge role={active.role} />
            </div>
            <p className="mt-1 text-xs text-slate-500">
              You are working in the active organization selected in your
              session.
            </p>
            {active.canManageOrganization ? (
              <Link
                href={`/dashboard/organizations/${active.organization.id}/settings`}
                className="mt-2 inline-block text-xs font-medium text-slate-700 underline-offset-2 hover:text-slate-950 hover:underline"
              >
                Organization settings
              </Link>
            ) : null}
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
            {formatCount(active.workspaces.length, "workspace")} ·{" "}
            {formatCount(active.teams.length, "team")}
          </span>
        </div>
      </section>

      {active.role === "member" ? (
        <SelfServiceMembership active={active} currentUserId={currentUserId} />
      ) : null}

      <OrganizationManagement active={active} currentUserId={currentUserId} />

      {plainMemberWithNoAccess ? (
        <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-5 sm:p-6">
          <h2 className="text-base font-semibold text-slate-950">
            No resource access yet
          </h2>
          <p className="mt-1.5 text-sm leading-6 text-slate-600">
            You are an organization member without a workspace-admin assignment,
            so you don&apos;t have workspace, project, or team management
            access. An organization owner or admin can assign you as a workspace
            admin.
          </p>
        </section>
      ) : null}

      {active.workspaces.length > 0 || active.canManageOrganization ? (
        <section
          aria-labelledby={`workspaces-${active.organization.id}`}
          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2
                id={`workspaces-${active.organization.id}`}
                className="text-lg font-semibold text-slate-950"
              >
                Workspaces &amp; projects
              </h2>
              <p className="mt-1 text-xs leading-5 text-slate-500">
                Slugs are random immutable identifiers; renaming a workspace or
                project never changes its slug. Deletion is permanent.
              </p>
            </div>
            <span className="text-xs text-slate-500">
              {formatCount(active.workspaces.length, "workspace")}
            </span>
          </div>

          {active.workspaces.length === 0 ? (
            <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 sm:p-5">
              <h3 className="text-sm font-medium text-slate-900">
                Create your first workspace
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                Workspaces group related projects. Only organization owners and
                admins can create workspaces.
              </p>
              <div className="mt-4">
                <ActionForm
                  action={createWorkspaceAction}
                  hiddenFields={{ organizationId: active.organization.id }}
                  fields={[
                    {
                      name: "name",
                      label: "New workspace name",
                      placeholder: "Workspace name",
                      required: true,
                      maxLength: 80,
                    },
                  ]}
                  submitLabel="Create workspace"
                  pendingLabel="Creating…"
                  layout="inline"
                />
              </div>
            </div>
          ) : (
            <>
              <div className="mt-5 grid gap-4">
                {active.workspaces.map((workspaceEntry) => (
                  <WorkspaceCard
                    key={workspaceEntry.workspace.id}
                    entry={workspaceEntry}
                    active={active}
                    currentUserId={currentUserId}
                  />
                ))}
              </div>

              {active.canManageOrganization ? (
                <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <h3 className="text-sm font-medium text-slate-900">
                    Add a workspace
                  </h3>
                  <div className="mt-3">
                    <ActionForm
                      action={createWorkspaceAction}
                      hiddenFields={{
                        organizationId: active.organization.id,
                      }}
                      fields={[
                        {
                          name: "name",
                          label: "New workspace name",
                          placeholder: "Workspace name",
                          required: true,
                          maxLength: 80,
                        },
                      ]}
                      submitLabel="Create workspace"
                      pendingLabel="Creating…"
                      layout="inline"
                    />
                  </div>
                </div>
              ) : null}
            </>
          )}
        </section>
      ) : null}

      <TeamRegistry active={active} />

      {!plainMemberWithNoAccess && active.role === "member" ? (
        <p className="text-xs leading-5 text-slate-500">
          As a workspace admin you can manage your assigned workspace(s),
          projects inside them, the organization team registry, and team grants
          targeting your workspace scope. Team membership has no human users;
          workspace admin is the only delegated human admin role.
        </p>
      ) : null}

      {active.canManageOrganization ? (
        <p className="text-xs leading-5 text-slate-500">
          Organization ID:{" "}
          <span className="font-mono">{active.organization.id}</span>
        </p>
      ) : null}
    </div>
  );
}

export async function DashboardView() {
  await io();
  const session = await requireSession();
  const user = session.user;
  const data = await getDashboardData({
    userId: user.id,
    activeOrganizationIdFromSession:
      session.session.activeOrganizationId ?? null,
  });
  const active = data.active;

  return (
    <div className="flex min-h-screen flex-col">
      <AppHeader
        user={{ name: user.name, email: user.email }}
        current="dashboard"
      />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
              Workspaces &amp; projects
            </h1>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Manage the active organization&apos;s members, invitations, teams,
              grants, workspaces, and projects.
            </p>
          </div>
          {data.activeOrganizationId && data.organizations.length > 0 ? (
            <OrganizationSwitcher
              organizations={data.organizations.map((entry) => ({
                id: entry.organization.id,
                name: entry.organization.name,
                role: entry.role,
              }))}
              activeOrganizationId={data.activeOrganizationId}
            />
          ) : null}
        </div>

        {!active ? (
          <ZeroOrganizationView data={data} />
        ) : (
          <ActiveOrganizationView
            data={data}
            active={active}
            currentUserId={user.id}
          />
        )}
      </main>
    </div>
  );
}
