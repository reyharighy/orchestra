import Link from "next/link";
import { Suspense } from "react";

import { BrandMark } from "@/components/brand-mark";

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
    <main className="flex min-h-screen flex-col bg-slate-50">
      <header className="mx-auto flex min-h-[76px] w-full max-w-5xl items-center justify-between px-4 py-5 sm:px-6 lg:px-8">
        <BrandMark />
        <Link
          href="/"
          className="text-sm font-medium text-slate-600 transition hover:text-slate-950"
        >
          Back home
        </Link>
      </header>

      <div className="flex flex-1 items-center justify-center px-4 pb-16 pt-4 sm:px-6">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <Suspense
            fallback={
              <div className="space-y-3" aria-hidden="true">
                <div className="h-3 w-24 animate-pulse rounded bg-slate-200" />
                <div className="h-8 w-52 animate-pulse rounded bg-slate-200" />
                <div className="h-4 w-full animate-pulse rounded bg-slate-200" />
                <div className="mt-6 h-32 animate-pulse rounded-xl bg-slate-100" />
              </div>
            }
          >
            <InvitationPageContent params={props.params} />
          </Suspense>
        </div>
      </div>
    </main>
  );
}
