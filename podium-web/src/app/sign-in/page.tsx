import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";

import { BrandMark } from "@/components/brand-mark";
import { getConfiguredSocialProviders } from "@/lib/auth/providers";

import { SignInButtons } from "./sign-in-buttons";

async function ProviderButtons() {
  await connection();

  return <SignInButtons configured={getConfiguredSocialProviders()} />;
}

export default function SignInPage() {
  return (
    <main className="flex min-h-screen flex-col bg-slate-50">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-5 sm:px-6 lg:px-8">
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
          <div className="mb-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Welcome back
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
              Sign in to Podium
            </h1>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Use your Google or GitHub account to continue. Accounts with the
              same verified email are linked automatically.
            </p>
          </div>

          <Suspense
            fallback={
              <div
                aria-hidden="true"
                className="h-28 animate-pulse rounded-xl bg-slate-100"
              />
            }
          >
            <ProviderButtons />
          </Suspense>
        </div>
      </div>
    </main>
  );
}
