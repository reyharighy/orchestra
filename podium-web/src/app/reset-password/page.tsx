import Link from "next/link";
import { Suspense } from "react";

import { BrandMark } from "@/components/brand-mark";
import { PageToast } from "@/components/page-toast";
import { validatePasswordResetToken } from "@/lib/auth/password-reset-tokens";

import { ResetPasswordForm } from "./reset-password-form";

type ResetPasswordSearchParams = Promise<{
  token?: string | string[];
}>;

async function ResetPasswordContent({
  searchParams,
}: {
  searchParams: ResetPasswordSearchParams;
}) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : "";

  if (!token) {
    return (
      <div className="space-y-4">
        <PageToast
          kind="error"
          message="This password reset link is invalid or incomplete. Request a new one."
        />
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
            Reset link missing
          </h1>
        </div>
        <Link
          href="/forgot-password"
          className="text-sm font-medium text-slate-950 underline-offset-2 hover:underline"
        >
          Request a new reset link
        </Link>
      </div>
    );
  }

  const tokenStatus = await validatePasswordResetToken(token);
  if (tokenStatus !== "valid") {
    const expired = tokenStatus === "expired";
    return (
      <div className="space-y-4">
        <PageToast
          kind="error"
          message={
            expired
              ? "This reset link has expired. Request a new one."
              : "This reset link is invalid. Use the newest reset link from your email, or request a new one."
          }
        />
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
            {expired ? "Reset link expired" : "Reset link invalid"}
          </h1>
        </div>
        <Link
          href="/forgot-password"
          className="text-sm font-medium text-slate-950 underline-offset-2 hover:underline"
        >
          Request a new reset link
        </Link>
      </div>
    );
  }

  return (
    <>
      <div className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Password reset
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
          Choose a new password
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          This link expires 15 minutes after it was requested. Resetting your
          password signs out other active sessions.
        </p>
      </div>
      <ResetPasswordForm token={token} />
    </>
  );
}

export default function ResetPasswordPage({
  searchParams,
}: {
  searchParams: ResetPasswordSearchParams;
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
              <div
                aria-hidden="true"
                className="h-64 animate-pulse rounded-xl bg-slate-100"
              />
            }
          >
            <ResetPasswordContent searchParams={searchParams} />
          </Suspense>
        </div>
      </div>
    </main>
  );
}
