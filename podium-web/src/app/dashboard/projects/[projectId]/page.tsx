import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { getProjectDetailData } from "@/lib/auth/detail-views";
import { requireSession } from "@/lib/auth/session";

import { DetailPageSkeleton, ProjectDetailView } from "../../detail-views";

type ProjectDetailPageProps = {
  params: Promise<{ projectId: string }>;
};

async function ProjectDetailContent({ params }: ProjectDetailPageProps) {
  await io();
  const session = await requireSession();
  const { projectId } = await params;
  const data = await getProjectDetailData(session.user.id, projectId);
  if (!data) notFound();

  return (
    <ProjectDetailView
      user={{ name: session.user.name, email: session.user.email }}
      data={data}
    />
  );
}

export default function ProjectDetailPage(props: ProjectDetailPageProps) {
  return (
    <div className="min-h-screen bg-slate-50">
      <Suspense fallback={<DetailPageSkeleton />}>
        <ProjectDetailContent params={props.params} />
      </Suspense>
    </div>
  );
}
