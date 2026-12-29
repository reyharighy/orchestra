import { redirect } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";

import { AuthPageShell } from "@/components/auth-shell";
import { titleClass } from "@/components/ui/type";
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
      <p className="mb-6 text-sm leading-6 text-muted-foreground">
        {hasConfiguredProvider
          ? `Continue with ${configuredProviderList}, or use your email to sign in or create an account.`
          : "Use your email to sign in or create an account."}
      </p>

      <ResetPasswordFeedback reset={params.reset} />

      <SignInButtons configured={providers} callbackURL={callbackURL} />

      {hasConfiguredProvider ? (
        <div className="my-6 flex items-center gap-3">
          <span className="h-px flex-1 bg-border" />
          <span className="text-[10px] font-medium tracking-[0.16em] text-muted-foreground uppercase">
            or continue with email
          </span>
          <span className="h-px flex-1 bg-border" />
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
    <AuthPageShell backHref="/" backLabel="Back home">
      <p className="text-[10px] font-medium tracking-[0.16em] text-muted-foreground uppercase">
        Podium
      </p>
      <h1 className={`mt-3 ${titleClass}`}>Sign in or create account</h1>
      <div className="mt-6 border-t border-border pt-6">
        <Suspense
          fallback={
            <div aria-hidden="true" className="space-y-3">
              <div className="workspace-skeleton h-4 w-full" />
              <div className="workspace-skeleton h-11 w-full" />
              <div className="workspace-skeleton h-11 w-full" />
              <div className="workspace-skeleton h-11 w-full" />
            </div>
          }
        >
          <SignInOrCreatePanel searchParams={searchParams} />
        </Suspense>
      </div>
    </AuthPageShell>
  );
}
