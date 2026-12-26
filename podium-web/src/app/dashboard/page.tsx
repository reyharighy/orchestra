import { Suspense } from "react";

import { BrandMark } from "@/components/brand-mark";

import { DashboardView } from "./dashboard-view";

function DashboardSkeleton() {
  return (
    <div className="flex min-h-screen flex-col" aria-hidden="true">
      <header className="border-b border-slate-200 bg-white/90">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
          <BrandMark href="/dashboard" />
          <div className="h-8 w-24 animate-pulse rounded-full bg-slate-200" />
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <div className="h-3 w-24 animate-pulse rounded bg-slate-200" />
        <div className="mt-3 h-8 w-64 animate-pulse rounded bg-slate-200" />
        <div className="mt-3 h-4 w-full max-w-xl animate-pulse rounded bg-slate-200" />
        <div className="mt-8 space-y-4">
          <div className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          <div className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        </div>
      </main>
    </div>
  );
}

export default function AppPage() {
  return (
    <div className="min-h-screen bg-slate-50">
      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardView />
      </Suspense>
    </div>
  );
}
