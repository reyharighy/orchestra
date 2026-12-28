"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";

import { useToast } from "@/components/ui/toast-provider";
import type { GrantRole } from "@/lib/auth/permissions";

import { setTeamGrantAction, type ActionState } from "./actions";

export type ProjectGrantTeamOption = {
  id: string;
  name: string;
};

export type ProjectGrantWorkspaceGrant = {
  teamId: string;
  teamName: string;
  role: GrantRole;
};

const initialState: ActionState = {
  status: "idle",
  message: "",
  nonce: 0,
};

const selectClass =
  "min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 outline-none transition focus:border-slate-500 focus:ring-2 focus:ring-slate-200 disabled:bg-slate-50 disabled:text-slate-500";

function orderedRoles(workspaceRole: GrantRole | null): GrantRole[] {
  if (workspaceRole === "editor") return [];
  if (workspaceRole === "viewer") return ["editor"];
  return ["viewer", "editor"];
}

export function ProjectGrantForm({
  scopeId,
  teams,
  workspaceGrants,
}: {
  scopeId: string;
  teams: ProjectGrantTeamOption[];
  workspaceGrants: ProjectGrantWorkspaceGrant[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [state, formAction, isPending] = useActionState(
    setTeamGrantAction,
    initialState,
  );
  const shownToastState = useRef<ActionState | null>(null);
  const lastHandledNonce = useRef(0);

  const workspaceRoleFor = (id: string): GrantRole | null =>
    workspaceGrants.find((grant) => grant.teamId === id)?.role ?? null;
  const [teamId, setTeamId] = useState(() => teams[0]?.id ?? "");
  const workspaceRole = workspaceRoleFor(teamId);
  const availableRoles = orderedRoles(workspaceRole);
  const [role, setRole] = useState<GrantRole>(() => {
    const firstTeamId = teams[0]?.id ?? "";
    return orderedRoles(workspaceRoleFor(firstTeamId))[0] ?? "viewer";
  });
  const effectiveRole = availableRoles.includes(role)
    ? role
    : availableRoles[0];
  const selectedTeam = teams.find((team) => team.id === teamId);
  const selectedTeamName = selectedTeam?.name ?? "This team";

  useEffect(() => {
    if (
      state.status === "success" &&
      state.nonce !== lastHandledNonce.current
    ) {
      lastHandledNonce.current = state.nonce;
      router.refresh();
    }
  }, [state, router]);

  useEffect(() => {
    if (state.status === "idle" || shownToastState.current === state) return;
    shownToastState.current = state;
    if (state.status === "error") {
      toast.error(state.message);
    } else {
      toast.success(state.message);
    }
  }, [state, toast]);

  if (teams.length === 0) {
    return (
      <p className="text-xs text-slate-500">
        Create a team in the team registry before granting access.
      </p>
    );
  }

  function handleTeamChange(nextTeamId: string) {
    setTeamId(nextTeamId);
    setRole(orderedRoles(workspaceRoleFor(nextTeamId))[0] ?? "viewer");
  }

  const canSubmit = availableRoles.length > 0;

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
      <p className="text-xs font-medium text-slate-700">
        Add or raise access for {selectedTeamName} on this project
      </p>
      <p className="mt-1 text-[11px] leading-4 text-slate-500">
        Project-specific grants only add access or raise the role for this
        project. They never lower a workspace-wide grant.
      </p>
      <form action={formAction} className="mt-2 space-y-2.5">
        <input type="hidden" name="scopeType" value="project" />
        <input type="hidden" name="scopeId" value={scopeId} />
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1 space-y-1.5">
            <label
              htmlFor={`project-grant-team-${scopeId}`}
              className="block text-xs font-medium text-slate-700"
            >
              Team
            </label>
            <select
              id={`project-grant-team-${scopeId}`}
              name="teamId"
              value={teamId}
              disabled={isPending}
              onChange={(event) => handleTeamChange(event.target.value)}
              className={selectClass}
            >
              {teams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
            </select>
          </div>
          <div className="min-w-0 flex-1 space-y-1.5">
            <label
              htmlFor={`project-grant-role-${scopeId}`}
              className="block text-xs font-medium text-slate-700"
            >
              Project-specific role
            </label>
            <select
              id={`project-grant-role-${scopeId}`}
              name="role"
              value={effectiveRole ?? ""}
              disabled={isPending || !canSubmit}
              onChange={(event) => setRole(event.target.value as GrantRole)}
              className={selectClass}
            >
              {availableRoles.length === 0 ? (
                <option value="">No higher role available</option>
              ) : (
                availableRoles.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        {!canSubmit ? (
          <p
            role="status"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs leading-5 text-slate-600"
          >
            {selectedTeamName} already has editor access through the
            workspace-wide grant. Choose another team or manage it under
            Workspace-wide grants.
          </p>
        ) : workspaceRole === "viewer" ? (
          <p className="text-[11px] leading-4 text-slate-500">
            The workspace-wide grant gives viewer access. Adding editor here
            raises access for this project only.
          </p>
        ) : null}

        <div className="pt-1">
          <button
            type="submit"
            disabled={isPending || !canSubmit}
            className="inline-flex shrink-0 items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-400"
          >
            {isPending ? "Saving…" : "Save project grant"}
          </button>
        </div>
      </form>
    </div>
  );
}
