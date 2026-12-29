import { Suspense } from "react";

import { DashboardView } from "./dashboard-view";

function DashboardSkeleton() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8" aria-hidden="true">
      <div className="workspace-skeleton h-3 w-24" />
      <div className="workspace-skeleton mt-4 h-10 w-16" />
      <div className="workspace-skeleton mt-6 h-8 w-56" />
      <div className="workspace-skeleton mt-4 h-4 w-full max-w-md" />
      <div className="workspace-skeleton mt-6 h-px w-full" />
      <div className="mt-4 space-y-4">
        <div className="workspace-skeleton h-10 w-full" />
        <div className="workspace-skeleton h-10 w-full" />
      </div>
    </div>
  );
}

export default function AppPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardView />
    </Suspense>
  );
}
