import { redirect } from "next/navigation";

import { BrandMark } from "@/components/brand-mark";
import {
  ensurePersonalOrganization,
  getDashboardOrganizations,
  type DashboardOrganization,
  type DashboardWorkspace,
} from "@/lib/auth/authorization";
import { getPrimaryOrgRole } from "@/lib/auth/permissions";
import { getSession } from "@/lib/auth/session";

import { createProjectAction, createWorkspaceAction } from "./actions";
import { CreateEntityForm } from "./create-entity-form";
import { SignOutButton } from "./sign-out-button";

function getInitials(name: string, email: string): string {
  const source = name.trim() || email;
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length > 1) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function RoleBadge({ role }: { role: string }) {
  const prominent = role === "owner" || role === "admin";
  return (
    <span
      className={
        prominent
          ? "inline-flex items-center rounded-full bg-slate-900 px-2 py-0.5 text-[11px] font-semibold capitalize text-white"
          : "inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold capitalize text-slate-700"
      }
    >
      {role}
    </span>
  );
}

function WorkspaceCard({ entry }: { entry: DashboardWorkspace }) {
  const { workspace, role, projects } = entry;

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-base font-semibold text-slate-950">
              {workspace.name}
            </h3>
            {role ? (
              <RoleBadge role={role} />
            ) : (
              <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                Granted
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Workspace · /{workspace.slug}
          </p>
        </div>
        <span className="text-xs text-slate-500">
          {projects.length} {projects.length === 1 ? "project" : "projects"}
        </span>
      </div>

      {projects.length === 0 ? (
        <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-500">
          No projects yet.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-slate-100 rounded-lg border border-slate-100">
          {projects.map(({ project, role: projectRole }) => (
            <li
              key={project.id}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-slate-800">
                  {project.name}
                </p>
                <p className="truncate text-xs text-slate-500">
                  /{project.slug}
                </p>
              </div>
              {projectRole ? <RoleBadge role={projectRole} /> : null}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 border-t border-slate-100 pt-4">
        <CreateEntityForm
          action={createProjectAction}
          hiddenField="workspaceId"
          hiddenValue={workspace.id}
          label={`Project name in ${workspace.name}`}
          placeholder="Add a project…"
          submitLabel="Create project"
          pendingLabel="Creating…"
        />
      </div>
    </article>
  );
}

function OrganizationSection({ entry }: { entry: DashboardOrganization }) {
  const { organization, role, workspaces } = entry;
  const primaryRole = getPrimaryOrgRole(role) ?? role;

  return (
    <section
      aria-labelledby={`organization-${organization.id}`}
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2
              id={`organization-${organization.id}`}
              className="truncate text-lg font-semibold text-slate-950"
            >
              {organization.name}
            </h2>
            <RoleBadge role={primaryRole} />
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Organization · /{organization.slug}
          </p>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
          {workspaces.length}{" "}
          {workspaces.length === 1 ? "workspace" : "workspaces"}
        </span>
      </div>

      {workspaces.length === 0 ? (
        <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 sm:p-5">
          <h3 className="text-sm font-medium text-slate-900">
            Create your first workspace
          </h3>
          <p className="mt-1 text-sm text-slate-600">
            Workspaces group projects for a team, environment, or area of work.
          </p>
          <div className="mt-4">
            <CreateEntityForm
              action={createWorkspaceAction}
              hiddenField="organizationId"
              hiddenValue={organization.id}
              label={`Workspace name in ${organization.name}`}
              placeholder="e.g. Research"
              submitLabel="Create workspace"
              pendingLabel="Creating…"
            />
          </div>
        </div>
      ) : (
        <>
          <div className="mt-5 grid gap-4">
            {workspaces.map((workspaceEntry) => (
              <WorkspaceCard
                key={workspaceEntry.workspace.id}
                entry={workspaceEntry}
              />
            ))}
          </div>

          <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <h3 className="text-sm font-medium text-slate-900">
              Add a workspace
            </h3>
            <div className="mt-3">
              <CreateEntityForm
                action={createWorkspaceAction}
                hiddenField="organizationId"
                hiddenValue={organization.id}
                label={`Workspace name in ${organization.name}`}
                placeholder="e.g. Production"
                submitLabel="Create workspace"
                pendingLabel="Creating…"
              />
            </div>
          </div>
        </>
      )}
    </section>
  );
}

export async function DashboardView() {
  const session = await getSession();

  if (!session) {
    redirect("/sign-in");
  }

  const user = session.user;
  await ensurePersonalOrganization({
    id: user.id,
    name: user.name,
    email: user.email,
  });
  const organizations = await getDashboardOrganizations(user.id);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <BrandMark href="/dashboard" />
          <div className="flex min-w-0 items-center gap-3">
            <div className="hidden min-w-0 text-right sm:block">
              <p className="truncate text-sm font-medium text-slate-900">
                {user.name}
              </p>
              <p className="truncate text-xs text-slate-500">{user.email}</p>
            </div>
            <span
              aria-hidden="true"
              className="flex size-8 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white"
            >
              {getInitials(user.name, user.email)}
            </span>
            <SignOutButton />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Control plane
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
            Workspaces &amp; projects
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Every account starts with a personal organization. Create workspaces
            to group projects, then add projects inside each workspace.
          </p>
        </div>

        <div className="mt-8 space-y-8">
          {organizations.map((entry) => (
            <OrganizationSection key={entry.organization.id} entry={entry} />
          ))}
        </div>
      </main>
    </div>
  );
}
