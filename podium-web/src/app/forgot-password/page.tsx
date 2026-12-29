import { Suspense } from "react";
import { connection } from "next/server";

import { AuthPageShell } from "@/components/auth-shell";
import { eyebrowClass, titleClass } from "@/components/ui/type";
import { getConfiguredSocialProviders } from "@/lib/auth/providers/config";

import { ForgotPasswordForm } from "./forgot-password-form";

async function ForgotPasswordFormSection() {
  await connection();
  const configuredProviders = getConfiguredSocialProviders();

  return <ForgotPasswordForm configuredProviders={configuredProviders} />;
}

export default function ForgotPasswordPage() {
  return (
    <AuthPageShell backHref="/sign-in-or-create" backLabel="Back to sign in">
      <p className={eyebrowClass}>Account recovery</p>
      <h1 className={`mt-3 ${titleClass}`}>Forgot your password?</h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        Enter your email and we&apos;ll send you a reset link if that account
        has a password.
      </p>
      <div className="mt-6 border-t border-border pt-6">
        <Suspense
          fallback={
            <div aria-hidden="true" className="grid gap-3">
              <div className="workspace-skeleton h-11 w-full" />
              <div className="workspace-skeleton h-11 w-full" />
            </div>
          }
        >
          <ForgotPasswordFormSection />
        </Suspense>
      </div>
    </AuthPageShell>
  );
}
