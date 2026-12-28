import Link from "next/link";
import { Suspense } from "react";

import { BrandMark } from "@/components/brand-mark";
import { PageToast } from "@/components/page-toast";
import { normalizeEmail } from "@/lib/auth/credentials";
import { validateSignupVerification } from "@/lib/auth/email-verification";
import { getSafeReturnPath } from "@/lib/safe-redirect";

import { SetPasswordForm } from "./set-password-form";

type VerifyEmailSearchParams = Promise<{
  email?: string | string[];
  token?: string | string[];
  next?: string | string[];
}>;

async function VerifyEmailContent({
  searchParams,
}: {
  searchParams: VerifyEmailSearchParams;
}) {
  const params = await searchParams;
  const rawEmail = typeof params.email === "string" ? params.email : "";
  const rawToken = typeof params.token === "string" ? params.token : "";
  const nextPath = getSafeReturnPath(params.next) ?? "/dashboard";
  const email = normalizeEmail(rawEmail);
  const status = await validateSignupVerification(email, rawToken);

  if (status === "valid") {
    return (
      <>
        <div className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Email verified
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
            Set your password
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Create a password for <span className="font-medium">{email}</span>.
            You&apos;ll be signed in automatically after saving it.
          </p>
        </div>
        <SetPasswordForm
          email={email}
          token={rawToken}
          callbackURL={nextPath}
        />
      </>
    );
  }

  const message =
    status === "already_registered"
      ? "This email is already registered. Sign in instead."
      : "This verification link is invalid or has expired. Request a new one.";

  return (
    <div className="space-y-4">
      <PageToast kind="error" message={message} />
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Verification link
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
          Unable to verify email
        </h1>
      </div>
      <div className="flex flex-col gap-2 text-sm">
        <Link
          href="/sign-in-or-create"
          className="font-medium text-slate-950 underline-offset-2 hover:underline"
        >
          Request a new verification link
        </Link>
        <Link
          href="/sign-in-or-create"
          className="font-medium text-slate-600 underline-offset-2 hover:text-slate-950 hover:underline"
        >
          Go to sign in
        </Link>
      </div>
    </div>
  );
}

export default function VerifyEmailPage({
  searchParams,
}: {
  searchParams: VerifyEmailSearchParams;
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
            <VerifyEmailContent searchParams={searchParams} />
          </Suspense>
        </div>
      </div>
    </main>
  );
}
