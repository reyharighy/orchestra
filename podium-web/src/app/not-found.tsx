import Link from "next/link";

import { AppLogo } from "@/components/app-logo";
import { Button } from "@/components/ui/button";
import { ModeToggle } from "@/components/ui/mode-toggle";
import { titleClass } from "@/components/ui/type";

export default function NotFound() {
  return (
    <main className="flex min-h-svh flex-col bg-background">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4 sm:px-6">
        <AppLogo />
        <ModeToggle />
      </header>
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-start justify-center px-4 py-12 sm:px-6">
        <h1 className={titleClass}>Page not found</h1>
        <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">
          This page is not available, or the address may be wrong.
        </p>
        <Button asChild variant="outline" className="mt-6">
          <Link href="/">Back home</Link>
        </Button>
      </div>
    </main>
  );
}
