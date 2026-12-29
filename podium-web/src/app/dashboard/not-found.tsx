import Link from "next/link";

import { Button } from "@/components/ui/button";
import { titleClass } from "@/components/ui/type";

export default function DashboardNotFound() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8">
      <h1 className={titleClass}>Page not found</h1>
      <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">
        This page is not available for your account, or the address may be
        wrong.
      </p>
      <Button asChild variant="outline" className="mt-6">
        <Link href="/dashboard">Back to workspaces</Link>
      </Button>
    </div>
  );
}
