import { io } from "next/cache";
import type { ReactNode } from "react";

import { AppShell } from "@/components/app-shell";
import { requireSession } from "@/lib/auth/session";
import { getShellViewData } from "@/lib/auth/shell";

export function AppShellSkeleton() {
  return (
    <div
      className="flex h-svh overflow-hidden bg-background"
      aria-hidden="true"
    >
      <aside className="hidden w-[280px] shrink-0 border-r border-border/70 bg-card/40 p-3 lg:block">
        <div className="workspace-skeleton h-8 w-32" />
        <div className="workspace-skeleton mt-6 h-11 w-full" />
        <div className="mt-6 space-y-2">
          <div className="workspace-skeleton h-8 w-full" />
          <div className="workspace-skeleton h-8 w-full" />
        </div>
      </aside>
      <div className="min-w-0 flex-1 p-8">
        <div className="workspace-skeleton h-3 w-24" />
        <div className="workspace-skeleton mt-4 h-10 w-20" />
        <div className="workspace-skeleton mt-6 h-8 w-56" />
        <div className="workspace-skeleton mt-8 h-px w-full" />
      </div>
    </div>
  );
}

export async function AppShellFrame({ children }: { children: ReactNode }) {
  await io();
  const session = await requireSession();
  const data = await getShellViewData(session);

  return <AppShell data={data}>{children}</AppShell>;
}
