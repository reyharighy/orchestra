import { Suspense } from "react";

import { AuthPageShell } from "@/components/auth-shell";

import { InvitationContent } from "./invitation-content";

type InvitationPageProps = {
  params: Promise<{ token: string }>;
};

async function InvitationPageContent({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <InvitationContent token={token} />;
}

export default function InvitationPage(props: InvitationPageProps) {
  return (
    <AuthPageShell backHref="/" backLabel="Back home">
      <Suspense
        fallback={
          <div aria-hidden="true" className="space-y-3">
            <div className="workspace-skeleton h-3 w-24" />
            <div className="workspace-skeleton h-8 w-52" />
            <div className="workspace-skeleton h-4 w-full" />
            <div className="mt-6 space-y-3">
              <div className="workspace-skeleton h-10 w-full" />
              <div className="workspace-skeleton h-10 w-full" />
            </div>
          </div>
        }
      >
        <InvitationPageContent params={props.params} />
      </Suspense>
    </AuthPageShell>
  );
}
