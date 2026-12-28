import Link from "next/link";

import { AppHeader } from "@/components/app-header";
import { BrandMark } from "@/components/brand-mark";
import type {
  DashboardProjectEntry,
  DashboardWorkspaceEntry,
} from "@/lib/auth/dashboard";
import type {
  OrganizationSettingsData,
  ProjectDetailData,
  WorkspaceDetailData,
} from "@/lib/auth/detail-views";

import {
  IncomingOwnershipTransfers,
  OrganizationManagement,
  ProjectItem,
  RoleBadge,
  TeamRegistry,
  WorkspaceCard,
  type TeamRegistryContext,
  type WorkspaceCardContext,
} from "./dashboard-view";

type UserSummary = { name: string; email: string };

function Breadcrumbs({
  items,
}: {
  items: Array<{ label: string; href?: string }>;
}) {
  return (
    <nav
      aria-label="Breadcrumb"
      className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500"
    >
      {items.map((item, index) => (
        <span
          key={`${item.label}-${index}`}
          className="flex items-center gap-1.5"
        >
          {index > 0 ? <span aria-hidden="true">/</span> : null}
          {item.href ? (
            <Link
              href={item.href}
              className="font-medium text-slate-700 underline-offset-2 hover:text-slate-950 hover:underline"
            >
              {item.label}
            </Link>
          ) : (
            <span className="text-slate-500">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

export function DetailPageSkeleton() {
  return (
    <div className="flex min-h-screen flex-col" aria-hidden="true">
      <header className="border-b border-slate-200 bg-white/90">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
          <BrandMark href="/dashboard" />
          <div className="h-8 w-24 animate-pulse rounded-full bg-slate-200" />
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <div className="h-3 w-32 animate-pulse rounded bg-slate-200" />
        <div className="mt-3 h-8 w-64 animate-pulse rounded bg-slate-200" />
        <div className="mt-8 space-y-4">
          <div className="h-40 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        </div>
      </main>
    </div>
  );
}

export function OrganizationSettingsView({
  user,
  data,
  currentUserId,
}: {
  user: UserSummary;
  data: OrganizationSettingsData;
  currentUserId: string;
}) {
  return (
    <div className="flex min-h-screen flex-col">
      <AppHeader user={user} current="dashboard" />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <Breadcrumbs
          items={[
            { label: "Dashboard", href: "/dashboard" },
            { label: data.organization.name },
            { label: "Organization settings" },
          ]}
        />
        <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
              Organization settings
            </h1>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Manage members, organization roles, invitations, ownership
              transfers, and organization lifecycle.
            </p>
          </div>
          <span className="inline-flex items-center gap-2">
            <RoleBadge role={data.role} />
          </span>
        </div>

        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
          <dl className="grid gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Organization
              </dt>
              <dd className="mt-0.5 font-medium text-slate-900">
                {data.organization.name}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Slug
              </dt>
              <dd className="mt-0.5 font-mono text-xs text-slate-700">
                {data.organization.slug}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Organization ID
              </dt>
              <dd className="mt-0.5 break-all font-mono text-xs text-slate-700">
                {data.organization.id}
              </dd>
            </div>
          </dl>
        </section>

        <div className="mt-6">
          <IncomingOwnershipTransfers transfers={data.incomingTransfers} />
        </div>

        <div className="mt-6">
          <OrganizationManagement active={data} currentUserId={currentUserId} />
        </div>
      </main>
    </div>
  );
}

export function WorkspaceDetailView({
  user,
  data,
  currentUserId,
}: {
  user: UserSummary;
  data: WorkspaceDetailData;
  currentUserId: string;
}) {
  const entry: DashboardWorkspaceEntry = {
    workspace: data.workspace,
    isWorkspaceAdmin: data.isWorkspaceAdmin,
    workspaceAdmins: data.workspaceAdmins,
    projects: data.projects,
    grants: data.grants,
  };
  const organizationContext: WorkspaceCardContext & TeamRegistryContext = {
    organization: data.organization,
    canManageOrganization: data.canManageOrganization,
    canManageTeams: data.canManageTeams,
    isOrganizationOwner: data.isOrganizationOwner,
    members: data.members,
    teams: data.teams,
  };

  return (
    <div className="flex min-h-screen flex-col">
      <AppHeader user={user} current="dashboard" />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <Breadcrumbs
          items={[
            { label: "Dashboard", href: "/dashboard" },
            { label: data.organization.name },
            { label: data.workspace.name },
            { label: "Workspace detail" },
          ]}
        />
        <div className="mt-4">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
            Workspace detail
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Manage {data.workspace.name} in {data.organization.name}: workspace
            settings, workspace admins, workspace-wide grants, and projects.
          </p>
        </div>

        <div className="mt-6 space-y-6">
          <WorkspaceCard
            entry={entry}
            active={organizationContext}
            currentUserId={currentUserId}
            showOpenLink={false}
          />
          <TeamRegistry active={organizationContext} />
        </div>
      </main>
    </div>
  );
}

export function ProjectDetailView({
  user,
  data,
}: {
  user: UserSummary;
  data: ProjectDetailData;
}) {
  const entry: DashboardProjectEntry = {
    project: data.project,
    grants: data.projectGrants,
  };
  return (
    <div className="flex min-h-screen flex-col">
      <AppHeader user={user} current="dashboard" />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <Breadcrumbs
          items={[
            { label: "Dashboard", href: "/dashboard" },
            { label: data.organization.name },
            {
              label: data.workspace.name,
              href: `/dashboard/workspaces/${data.workspace.id}`,
            },
            { label: data.project.name },
            { label: "Project detail" },
          ]}
        />
        <div className="mt-4">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
            Project detail
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Manage {data.project.name} in {data.workspace.name}: effective
            access, inherited workspace-wide grants, and project-specific
            grants.
          </p>
        </div>

        <div className="mt-6">
          <ProjectItem
            entry={entry}
            teams={data.teams}
            workspaceGrants={data.workspaceGrants}
            showOpenLink={false}
          />
        </div>
      </main>
    </div>
  );
}
