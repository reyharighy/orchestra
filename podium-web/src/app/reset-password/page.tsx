import Link from "next/link";
import { Suspense } from "react";

import { AuthPageShell } from "@/components/auth-shell";
import { PageToast } from "@/components/page-toast";
import { eyebrowClass, titleClass } from "@/components/ui/type";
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

  const tokenStatus = await validatePasswordResetToken(token);
  if (tokenStatus !== "valid") {
    return (
      <div className="space-y-4">
        <PageToast
          kind="error"
          message="This reset link is invalid or has expired. Request a new one."
        />
        <p className={eyebrowClass}>Password reset</p>
        <h1 className={titleClass}>Reset link invalid or expired</h1>
        <p className="text-sm leading-6 text-muted-foreground">
          This reset link is invalid or has expired. Request a new one.
        </p>
        <Link
          href="/forgot-password"
          className="inline-block text-sm font-medium text-foreground underline underline-offset-4"
        >
          Request a new reset link
        </Link>
      </div>
    );
  }

  return (
    <>
      <p className={eyebrowClass}>Password reset</p>
      <h1 className={`mt-3 ${titleClass}`}>Choose a new password</h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        This link expires 15 minutes after it was requested. Resetting your
        password signs you out on all devices.
      </p>
      <div className="mt-6 border-t border-border pt-6">
        <ResetPasswordForm token={token} />
      </div>
    </>
  );
}

export default function ResetPasswordPage({
  searchParams,
}: {
  searchParams: ResetPasswordSearchParams;
}) {
  return (
    <AuthPageShell backHref="/sign-in-or-create" backLabel="Back to sign in">
      <Suspense
        fallback={
          <div aria-hidden="true" className="grid gap-3">
            <div className="workspace-skeleton h-3 w-24" />
            <div className="workspace-skeleton h-8 w-56" />
            <div className="workspace-skeleton h-4 w-full" />
            <div className="workspace-skeleton h-11 w-full" />
          </div>
        }
      >
        <ResetPasswordContent searchParams={searchParams} />
      </Suspense>
    </AuthPageShell>
  );
}
