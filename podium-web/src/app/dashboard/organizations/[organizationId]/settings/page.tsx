import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { getOrganizationSettingsData } from "@/lib/auth/detail-views";
import { requireSession } from "@/lib/auth/session";

import {
  DetailPageSkeleton,
  OrganizationSettingsView,
} from "../../../detail-views";

type OrganizationSettingsPageProps = {
  params: Promise<{ organizationId: string }>;
};

async function OrganizationSettingsContent({
  params,
}: OrganizationSettingsPageProps) {
  await io();
  const session = await requireSession();
  const { organizationId } = await params;
  const data = await getOrganizationSettingsData(
    session.user.id,
    organizationId,
  );
  if (!data) notFound();

  return (
    <OrganizationSettingsView
      user={{ name: session.user.name, email: session.user.email }}
      data={data}
      currentUserId={session.user.id}
    />
  );
}

export default function OrganizationSettingsPage(
  props: OrganizationSettingsPageProps,
) {
  return (
    <div className="min-h-screen bg-slate-50">
      <Suspense fallback={<DetailPageSkeleton />}>
        <OrganizationSettingsContent params={props.params} />
      </Suspense>
    </div>
  );
}
