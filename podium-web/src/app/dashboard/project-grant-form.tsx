"use client";

import Link from "next/link";
import { Plus } from "lucide-react";
import { useId, useState } from "react";

import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { selectFieldClass } from "@/components/ui/type";
import type { GrantRole } from "@/lib/auth/permissions";

import { setTeamGrantAction } from "./actions";
import { useActionRunner } from "./action-form";

export type ProjectGrantTeamOption = {
  id: string;
  name: string;
};

export type ProjectGrantWorkspaceGrant = {
  teamId: string;
  teamName: string;
  role: GrantRole;
};

function orderedRoles(workspaceRole: GrantRole | null): GrantRole[] {
  if (workspaceRole === "editor") return [];
  if (workspaceRole === "viewer") return ["editor"];
  return ["viewer", "editor"];
}

export function ProjectGrantForm({
  scopeId,
  teams,
  workspaceGrants,
  onSuccess,
  onCancel,
}: {
  scopeId: string;
  teams: ProjectGrantTeamOption[];
  workspaceGrants: ProjectGrantWorkspaceGrant[];
  onSuccess?: () => void;
  onCancel?: () => void;
}) {
  const baseId = useId();
  const { formAction, isPending } = useActionRunner(
    setTeamGrantAction,
    onSuccess,
  );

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

  if (teams.length === 0) {
    return (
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
    );
  }

  function handleTeamChange(nextTeamId: string) {
    setTeamId(nextTeamId);
    setRole(orderedRoles(workspaceRoleFor(nextTeamId))[0] ?? "viewer");
  }

  const canSubmit = availableRoles.length > 0;

  return (
    <div className="grid gap-4">
      <div>
        <p className="text-sm font-medium">
          Add or raise access for {selectedTeamName} on this project
        </p>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          Project-specific grants only add access or raise the role for this
          project. They never lower a workspace-wide grant.
        </p>
      </div>

      <form action={formAction} className="grid gap-4">
        <input type="hidden" name="scopeType" value="project" />
        <input type="hidden" name="scopeId" value={scopeId} />
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid min-w-0 gap-1.5">
            <label
              htmlFor={`${baseId}-team`}
              className="text-sm text-foreground"
            >
              Team
            </label>
            <select
              id={`${baseId}-team`}
              name="teamId"
              value={teamId}
              disabled={isPending}
              onChange={(event) => handleTeamChange(event.target.value)}
              className={selectFieldClass}
            >
              {teams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid min-w-0 gap-1.5">
            <label
              htmlFor={`${baseId}-role`}
              className="text-sm text-foreground"
            >
              Project-specific role
            </label>
            <select
              id={`${baseId}-role`}
              name="role"
              value={effectiveRole ?? ""}
              disabled={isPending || !canSubmit}
              onChange={(event) => setRole(event.target.value as GrantRole)}
              className={selectFieldClass}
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
            className="border border-border bg-muted/40 px-3 py-2 text-xs leading-5 text-muted-foreground"
          >
            {selectedTeamName} already has editor access through the
            workspace-wide grant. Choose another team or manage it under
            Workspace-wide grants.
          </p>
        ) : workspaceRole === "viewer" ? (
          <p className="text-xs leading-5 text-muted-foreground">
            The workspace-wide grant gives viewer access. Adding editor here
            raises access for this project only.
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-2">
          {onCancel ? (
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={onCancel}
            >
              Cancel
            </Button>
          ) : null}
          <Button type="submit" disabled={isPending || !canSubmit}>
            {isPending ? "Saving…" : "Save project grant"}
          </Button>
        </div>
      </form>
    </div>
  );
}

export function ProjectGrantDialog({
  scopeId,
  teams,
  workspaceGrants,
}: {
  scopeId: string;
  teams: ProjectGrantTeamOption[];
  workspaceGrants: ProjectGrantWorkspaceGrant[];
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        size="sm"
        onClick={() => setOpen(true)}
        disabled={teams.length === 0}
      >
        <Plus aria-hidden="true" />
        Add project grant
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent className="max-w-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>Add project grant</AlertDialogTitle>
            <AlertDialogDescription>
              Choose a team and the minimum role to add for this project.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {open ? (
            <ProjectGrantForm
              scopeId={scopeId}
              teams={teams}
              workspaceGrants={workspaceGrants}
              onSuccess={() => setOpen(false)}
              onCancel={() => setOpen(false)}
            />
          ) : null}
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
