export { OrganizationSettingsView } from "./organization-settings-view";
export { ProjectDetailView } from "./project-detail-view";
export { WorkspaceDetailView } from "./workspace-detail-view";

export function DetailPageSkeleton() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8" aria-hidden="true">
      <div className="workspace-skeleton h-3 w-24" />
      <div className="workspace-skeleton mt-4 h-8 w-64" />
      <div className="workspace-skeleton mt-4 h-4 w-full max-w-xl" />
      <div className="mt-8 space-y-4">
        <div className="workspace-skeleton h-px w-full" />
        <div className="workspace-skeleton h-24 w-full" />
        <div className="workspace-skeleton h-24 w-full" />
      </div>
    </div>
  );
}
