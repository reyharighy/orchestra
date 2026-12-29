import { Suspense, type ReactNode } from "react";

import { AppShellFrame, AppShellSkeleton } from "@/components/app-shell-frame";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<AppShellSkeleton />}>
      <AppShellFrame>{children}</AppShellFrame>
    </Suspense>
  );
}
