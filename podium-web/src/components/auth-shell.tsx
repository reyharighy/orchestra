import type { ReactNode } from "react";
import Link from "next/link";

import { AppLogo } from "@/components/app-logo";
import { Button } from "@/components/ui/button";
import { ModeToggle } from "@/components/ui/mode-toggle";

type AuthPageShellProps = {
  children: ReactNode;
  backHref?: string;
  backLabel?: string;
};

export function AuthPageShell({
  children,
  backHref = "/",
  backLabel = "Back home",
}: AuthPageShellProps) {
  return (
    <main className="flex min-h-svh flex-col bg-background">
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border px-4 sm:px-6">
        <AppLogo />
        <div className="flex items-center gap-2">
          <ModeToggle />
          <Button asChild variant="ghost" size="sm">
            <Link href={backHref}>{backLabel}</Link>
          </Button>
        </div>
      </header>
      <div className="flex flex-1 items-start justify-center px-4 py-10 sm:items-center sm:px-6 sm:py-14">
        <div className="w-full max-w-md">{children}</div>
      </div>
      <footer className="flex h-12 shrink-0 items-center justify-center border-t border-border text-sm text-muted-foreground">
        <p>Podium</p>
      </footer>
    </main>
  );
}
