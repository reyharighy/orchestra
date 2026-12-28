import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";

import { BrandMark } from "@/components/brand-mark";
import {
  filterConfiguredProviders,
  formatOAuthProviderList,
} from "@/lib/auth/providers/catalog";
import { getConfiguredSocialProviders } from "@/lib/auth/providers/config";
import { getSession } from "@/lib/auth/session";
import { getSafeReturnPath } from "@/lib/safe-redirect";

import { AuthForms } from "./auth-forms";
import { ResetPasswordFeedback } from "./reset-password-feedback";
import { SignInButtons } from "./sign-in-buttons";

type SignInOrCreateSearchParams = Promise<{
  reset?: string | string[];
  email?: string | string[];
  next?: string | string[];
}>;

async function SignInOrCreatePanel({
  searchParams,
}: {
  searchParams: SignInOrCreateSearchParams;
}) {
  await connection();
  const params = await searchParams;
  const nextPath = getSafeReturnPath(params.next);
  const session = await getSession();
  if (session?.user.emailVerified) {
    redirect(nextPath ?? "/dashboard");
  }

  const providers = getConfiguredSocialProviders();
  const configuredProviders = filterConfiguredProviders(providers);
  const configuredProviderList = formatOAuthProviderList(
    configuredProviders.map((provider) => provider.id),
  );
  const hasConfiguredProvider = configuredProviders.length > 0;
  const initialEmail =
    typeof params.email === "string" ? params.email.trim() : "";
  const callbackURL = nextPath ?? "/dashboard";

  return (
    <>
      <p className="mb-6 mt-2 text-sm leading-6 text-slate-600">
        {hasConfiguredProvider
          ? `Continue with ${configuredProviderList}, or use your email to sign in or create an account.`
          : "Use your email to sign in or create an account."}
      </p>

      <ResetPasswordFeedback reset={params.reset} />

      <SignInButtons configured={providers} callbackURL={callbackURL} />

      {hasConfiguredProvider ? (
        <div className="my-6 flex items-center gap-3">
          <span className="h-px flex-1 bg-slate-200" />
          <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
            or continue with email
          </span>
          <span className="h-px flex-1 bg-slate-200" />
        </div>
      ) : null}

      <AuthForms
        initialEmail={initialEmail}
        callbackURL={callbackURL}
        next={nextPath ?? undefined}
      />
    </>
  );
}

export default function SignInOrCreatePage({
  searchParams,
}: {
  searchParams: SignInOrCreateSearchParams;
}) {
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
          <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
            Sign in or create account
          </h1>
          <Suspense
            fallback={
              <div
                aria-hidden="true"
                className="h-96 animate-pulse rounded-xl bg-slate-100"
              />
            }
          >
            <SignInOrCreatePanel searchParams={searchParams} />
          </Suspense>
        </div>
      </div>
    </main>
  );
}
