import Link from "next/link";
import { Suspense } from "react";

import { AuthPageShell } from "@/components/auth-shell";
import { PageToast } from "@/components/page-toast";
import { eyebrowClass, titleClass } from "@/components/ui/type";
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
        <p className={eyebrowClass}>Email verified</p>
        <h1 className={`mt-3 ${titleClass}`}>Set your password</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Create a password for{" "}
          <span className="font-medium text-foreground">{email}</span>.
          You&apos;ll be signed in automatically after saving it.
        </p>
        <div className="mt-6 border-t border-border pt-6">
          <SetPasswordForm
            email={email}
            token={rawToken}
            callbackURL={nextPath}
          />
        </div>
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
      <p className={eyebrowClass}>Verification link</p>
      <h1 className={titleClass}>Unable to verify email</h1>
      <p className="text-sm leading-6 text-muted-foreground">{message}</p>
      <div className="flex flex-col gap-2 pt-1 text-sm">
        <Link
          href="/sign-in-or-create"
          className="font-medium text-foreground underline underline-offset-4"
        >
          Request a new verification link
        </Link>
        <Link
          href="/sign-in-or-create"
          className="font-medium text-muted-foreground underline underline-offset-4"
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
    <AuthPageShell backHref="/sign-in-or-create" backLabel="Back to sign in">
      <Suspense
        fallback={
          <div aria-hidden="true" className="grid gap-3">
            <div className="workspace-skeleton h-3 w-24" />
            <div className="workspace-skeleton h-8 w-52" />
            <div className="workspace-skeleton h-4 w-full" />
            <div className="workspace-skeleton h-11 w-full" />
          </div>
        }
      >
        <VerifyEmailContent searchParams={searchParams} />
      </Suspense>
    </AuthPageShell>
  );
}
