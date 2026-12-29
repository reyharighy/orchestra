import { CapsuleBadge } from "@/components/ui/capsule-badge";

const ROLE_LABELS: Record<string, string> = {
  owner: "Owner",
  admin: "Organization admin",
  workspace_admin: "Workspace admin",
  member: "Member",
  editor: "Editor",
  viewer: "Viewer",
};

const PROMINENT_ROLES = new Set([
  "owner",
  "admin",
  "workspace_admin",
  "editor",
]);

export function roleLabel(role: string): string {
  return ROLE_LABELS[role] ?? role;
}

export function RoleBadge({ role }: { role: string }) {
  return (
    <CapsuleBadge tone={PROMINENT_ROLES.has(role) ? "default" : "muted"}>
      {roleLabel(role)}
    </CapsuleBadge>
  );
}
