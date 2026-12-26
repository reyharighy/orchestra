import Link from "next/link";
import { Suspense } from "react";

import { BrandMark } from "@/components/brand-mark";
import { PageToast } from "@/components/page-toast";
import { validateProfileSetPasswordToken } from "@/lib/auth/profile";
import { requireSession } from "@/lib/auth/session";

import { ProfileSetPasswordForm } from "./profile-set-password-form";

type ProfileSetPasswordSearchParams = Promise<{
  token?: string | string[];
}>;

async function ProfileSetPasswordContent({
  searchParams,
}: {
  searchParams: ProfileSetPasswordSearchParams;
}) {
  const session = await requireSession();
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : "";
  const status = await validateProfileSetPasswordToken(session.user.id, token);

  if (status === "valid") {
    return (
      <>
        <div className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Password setup
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
            Set your password
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Choose a password for{" "}
            <span className="font-medium">{session.user.email}</span>. You can
            then sign in with it.
          </p>
        </div>
        <ProfileSetPasswordForm token={token} />
      </>
    );
  }

  const message =
    status === "expired"
      ? "This confirmation link has expired. Request a new one from your profile."
      : "This confirmation link is invalid.";

  return (
    <div className="space-y-4">
      <PageToast kind="error" message={message} />
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
          {status === "expired"
            ? "Confirmation link expired"
            : "Confirmation link invalid"}
        </h1>
      </div>
      <Link
        href="/profile"
        className="text-sm font-medium text-slate-950 underline-offset-2 hover:underline"
      >
        Back to profile
      </Link>
    </div>
  );
}

export default function ProfileSetPasswordPage({
  searchParams,
}: {
  searchParams: ProfileSetPasswordSearchParams;
}) {
  return (
    <main className="flex min-h-screen flex-col bg-slate-50">
      <header className="mx-auto flex min-h-[76px] w-full max-w-5xl items-center justify-between px-4 py-5 sm:px-6 lg:px-8">
        <BrandMark href="/dashboard" />
        <Link
          href="/profile"
          className="text-sm font-medium text-slate-600 transition hover:text-slate-950"
        >
          Back to profile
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
            <ProfileSetPasswordContent searchParams={searchParams} />
          </Suspense>
        </div>
      </div>
    </main>
  );
}
