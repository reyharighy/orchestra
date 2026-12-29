import Link from "next/link";

import { RoleBadge } from "@/components/role-badge";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/section";
import type { DashboardGrantEntry } from "@/lib/auth/dashboard";
import type { ProjectDetailData } from "@/lib/auth/detail-views";
import {
  getProjectGrantAccessSummary,
  type GrantRole,
  type ProjectGrantAccessSummary,
} from "@/lib/auth/permissions";

import {
  deleteProjectAction,
  renameProjectAction,
  revokeGrantAction,
} from "./actions";
import {
  ProjectGrantDialog,
  type ProjectGrantWorkspaceGrant,
} from "./project-grant-form";
import { RowActionMenu } from "./row-action-menu";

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
      <p className="text-sm text-muted-foreground">
        No effective team access on this project yet.
      </p>
    );
  }

  return (
    <ul>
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
            className="flex items-center gap-3 border-b border-border px-1 py-4"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{row.teamName}</p>
              <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
                {description}
              </p>
            </div>
            <RoleBadge role={summary.role} />
          </li>
        );
      })}
    </ul>
  );
}

function InheritedGrantList({ grants }: { grants: DashboardGrantEntry[] }) {
  if (grants.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No inherited workspace-wide grants.
      </p>
    );
  }

  return (
    <ul>
      {grants.map((grant) => (
        <li
          key={grant.id}
          className="flex items-center gap-3 border-b border-border px-1 py-4"
        >
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{grant.teamName}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Inherited from workspace-wide grant
            </p>
          </div>
          <RoleBadge role={grant.role} />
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
      <p className="text-sm text-muted-foreground">
        No project-specific grants.
      </p>
    );
  }

  return (
    <ul>
      {grants.map((grant) => {
        const workspaceRole =
          workspaceGrants.find((entry) => entry.teamId === grant.teamId)
            ?.role ?? null;
        const summary = getProjectGrantAccessSummary(workspaceRole, grant.role);
        const noEffect = summary?.projectGrantHasNoEffect ?? false;

        return (
          <li
            key={grant.id}
            className="flex items-center gap-3 border-b border-border px-1 py-4"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{grant.teamName}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Project-specific grant
              </p>
              {noEffect ? (
                <p className="mt-1 text-xs leading-5 text-amber-700 dark:text-amber-400">
                  No effect: workspace-wide grant already gives {workspaceRole}.
                </p>
              ) : null}
            </div>
            <RoleBadge role={grant.role} />
            <RowActionMenu
              label={`Actions for ${grant.teamName} project grant`}
              actions={[
                {
                  kind: "dialog",
                  label: "Revoke grant",
                  icon: "revoke",
                  variant: "destructive",
                  title: `Revoke ${grant.teamName} grant?`,
                  description: `This removes the ${grant.role} project-specific grant from ${grant.teamName}.`,
                  action: revokeGrantAction,
                  hiddenFields: { grantId: grant.id },
                  submitLabel: "Revoke grant",
                  pendingLabel: "Revoking…",
                  destructive: true,
                },
              ]}
            />
          </li>
        );
      })}
    </ul>
  );
}

export function ProjectDetailView({ data }: { data: ProjectDetailData }) {
  const workspaceGrants: ProjectGrantWorkspaceGrant[] =
    data.workspaceGrants.map((grant) => ({
      teamId: grant.teamId,
      teamName: grant.teamName,
      role: grant.role,
    }));

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8">
      <PageHeader
        back={{
          href: `/dashboard/workspaces/${data.workspace.id}`,
          label: data.workspace.name,
        }}
        eyebrow={data.organization.name}
        title={data.project.name}
        description={`Manage effective access and grants for ${data.project.name} in ${data.workspace.name}.`}
        meta={
          <p className="text-xs text-muted-foreground">
            Slug{" "}
            <span className="font-mono text-foreground">
              {data.project.slug}
            </span>
          </p>
        }
        action={
          <RowActionMenu
            label={`Actions for ${data.project.name}`}
            actions={[
              {
                kind: "dialog",
                label: "Rename",
                icon: "edit",
                title: "Rename project",
                description:
                  "Renaming does not change the immutable project slug.",
                action: renameProjectAction,
                hiddenFields: { projectId: data.project.id },
                fields: [
                  {
                    name: "name",
                    label: "Project name",
                    defaultValue: data.project.name,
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
                title: `Delete “${data.project.name}”?`,
                description:
                  "This removes the project and its project-specific grants. This cannot be undone.",
                action: deleteProjectAction,
                hiddenFields: { projectId: data.project.id },
                submitLabel: "Delete project",
                pendingLabel: "Deleting…",
                destructive: true,
                afterSuccessHref: `/dashboard/workspaces/${data.workspace.id}`,
              },
            ]}
          />
        }
      />

      <div className="mt-8 grid gap-10">
        <Section
          title="Effective access"
          description="The highest applicable role per team from workspace-wide and project-specific grants."
        >
          <EffectiveAccessList
            workspaceGrants={data.workspaceGrants}
            projectGrants={data.projectGrants}
          />
        </Section>

        <Section
          title="Inherited from workspace"
          description="Workspace-wide grants apply automatically to every project in this workspace."
        >
          <InheritedGrantList grants={data.workspaceGrants} />
        </Section>

        <Section
          title="Project-specific grants"
          description="Add access for this project only or raise the role. Project-specific grants cannot lower a workspace-wide grant."
          action={
            <ProjectGrantDialog
              scopeId={data.project.id}
              teams={data.teams.map((team) => ({
                id: team.id,
                name: team.name,
              }))}
              workspaceGrants={workspaceGrants}
            />
          }
        >
          <div className="grid gap-4">
            {data.teams.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Create a team in the{" "}
                <Link
                  href="/dashboard/teams"
                  className="font-medium text-foreground underline underline-offset-4"
                >
                  team registry
                </Link>{" "}
                before granting access.
              </p>
            ) : null}
            <ProjectGrantList
              grants={data.projectGrants}
              workspaceGrants={data.workspaceGrants}
            />
          </div>
        </Section>
      </div>
    </div>
  );
}
