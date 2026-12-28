import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { getWorkspaceDetailData } from "@/lib/auth/detail-views";
import { requireSession } from "@/lib/auth/session";

import { DetailPageSkeleton, WorkspaceDetailView } from "../../detail-views";

type WorkspaceDetailPageProps = {
  params: Promise<{ workspaceId: string }>;
};

async function WorkspaceDetailContent({ params }: WorkspaceDetailPageProps) {
  await io();
  const session = await requireSession();
  const { workspaceId } = await params;
  const data = await getWorkspaceDetailData(session.user.id, workspaceId);
  if (!data) notFound();

  return (
    <WorkspaceDetailView
      user={{ name: session.user.name, email: session.user.email }}
      data={data}
      currentUserId={session.user.id}
    />
  );
}

export default function WorkspaceDetailPage(props: WorkspaceDetailPageProps) {
  return (
    <div className="min-h-screen bg-slate-50">
      <Suspense fallback={<DetailPageSkeleton />}>
        <WorkspaceDetailContent params={props.params} />
      </Suspense>
    </div>
  );
}
