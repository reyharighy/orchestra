import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { requireSession } from "@/lib/auth/session";
import { getTeamsPageData } from "@/lib/auth/teams";

import { TeamsView } from "../teams-view";

function TeamsPageSkeleton() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8" aria-hidden="true">
      <div className="workspace-skeleton h-3 w-24" />
      <div className="workspace-skeleton mt-4 h-10 w-16" />
      <div className="workspace-skeleton mt-6 h-8 w-40" />
      <div className="workspace-skeleton mt-6 h-px w-full" />
      <div className="mt-4 space-y-4">
        <div className="workspace-skeleton h-10 w-full" />
        <div className="workspace-skeleton h-10 w-full" />
      </div>
    </div>
  );
}

async function TeamsContent() {
  await io();
  const session = await requireSession();
  const data = await getTeamsPageData(
    session.user.id,
    session.session.activeOrganizationId ?? null,
  );
  if (!data) notFound();

  return <TeamsView data={data} />;
}

export default function TeamsPage() {
  return (
    <Suspense fallback={<TeamsPageSkeleton />}>
      <TeamsContent />
    </Suspense>
  );
}
