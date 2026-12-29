import Link from "next/link";
import { Suspense } from "react";

import { AuthPageShell } from "@/components/auth-shell";
import { PageToast } from "@/components/page-toast";
import { eyebrowClass, titleClass } from "@/components/ui/type";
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
        <p className={eyebrowClass}>Password setup</p>
        <h1 className={`mt-3 ${titleClass}`}>Set your password</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Choose a password for{" "}
          <span className="font-medium text-foreground">
            {session.user.email}
          </span>
          . You can then sign in with it.
        </p>
        <div className="mt-6 border-t border-border pt-6">
          <ProfileSetPasswordForm token={token} />
        </div>
      </>
    );
  }

  return (
    <div className="space-y-4">
      <PageToast
        kind="error"
        message="This confirmation link is invalid or has expired. Request a new one from your profile."
      />
      <p className={eyebrowClass}>Password setup</p>
      <h1 className={titleClass}>Confirmation link invalid or expired</h1>
      <p className="text-sm leading-6 text-muted-foreground">
        This confirmation link is invalid or has expired. Request a new one from
        your profile.
      </p>
      <Link
        href="/profile"
        className="inline-block text-sm font-medium text-foreground underline underline-offset-4"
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
    <AuthPageShell backHref="/profile" backLabel="Back to profile">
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
        <ProfileSetPasswordContent searchParams={searchParams} />
      </Suspense>
    </AuthPageShell>
  );
}
