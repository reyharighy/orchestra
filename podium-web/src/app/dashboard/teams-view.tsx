import { Plus } from "lucide-react";

import { CatalogFrame } from "@/components/ui/catalog-frame";
import type { TeamsPageData } from "@/lib/auth/teams";
import { formatDateUtc } from "@/lib/format-date";

import {
  createTeamAction,
  deleteTeamAction,
  renameTeamAction,
} from "./actions";
import { ActionDialog } from "./action-dialog";
import { RowActionMenu } from "./row-action-menu";

export function TeamsView({ data }: { data: TeamsPageData }) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8">
      <CatalogFrame
        eyebrow={data.organization.name}
        count={data.teams.length}
        title="Teams"
        description="Teams are reusable organization-level grant subjects for AI agents. Deleting a team removes its grants."
        action={
          <ActionDialog
            trigger={{
              label: "New team",
              icon: <Plus aria-hidden="true" />,
            }}
            title="Create team"
            description="Teams represent AI agents or groups of agents. They have no human members."
            action={createTeamAction}
            hiddenFields={{ organizationId: data.organization.id }}
            fields={[
              {
                name: "name",
                label: "Team name",
                placeholder: "Team name",
                required: true,
                maxLength: 80,
              },
            ]}
            submitLabel="Create team"
            pendingLabel="Creating…"
          />
        }
      >
        {data.teams.length === 0 ? (
          <p className="py-6 text-sm text-muted-foreground">No teams yet.</p>
        ) : (
          <ul>
            {data.teams.map((team) => (
              <li
                key={team.id}
                className="flex items-center gap-3 border-b border-border px-1 py-4 hover:bg-muted/70"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{team.name}</p>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    Created {formatDateUtc(team.createdAt)}
                  </p>
                </div>
                <RowActionMenu
                  label={`Actions for ${team.name}`}
                  actions={[
                    {
                      kind: "dialog",
                      label: "Rename",
                      icon: "edit",
                      title: "Rename team",
                      description:
                        "Renaming does not change existing grants or scopes.",
                      action: renameTeamAction,
                      hiddenFields: { teamId: team.id },
                      fields: [
                        {
                          name: "name",
                          label: "Team name",
                          defaultValue: team.name,
                          required: true,
                          maxLength: 80,
                        },
                      ],
                      submitLabel: "Rename team",
                      pendingLabel: "Saving…",
                    },
                    {
                      kind: "dialog",
                      label: "Delete",
                      icon: "trash",
                      variant: "destructive",
                      title: `Delete “${team.name}”?`,
                      description:
                        "This removes the team and all of its grants. Workspaces and projects are not deleted. This cannot be undone.",
                      action: deleteTeamAction,
                      hiddenFields: { teamId: team.id },
                      submitLabel: "Delete team",
                      pendingLabel: "Deleting…",
                      destructive: true,
                    },
                  ]}
                />
              </li>
            ))}
          </ul>
        )}
      </CatalogFrame>
    </div>
  );
}
