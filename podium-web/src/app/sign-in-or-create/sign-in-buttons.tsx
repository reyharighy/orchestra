"use client";

import { useState } from "react";

import { ProviderIcon } from "@/components/provider-icon";
import { useToast } from "@/components/ui/toast-provider";
import { authClient } from "@/lib/auth-client";
import {
  SOCIAL_PROVIDERS,
  filterConfiguredProviders,
  formatOAuthProviderList,
  type SocialProviderId,
} from "@/lib/auth/providers/catalog";

type SignInButtonsProps = {
  configured: Record<SocialProviderId, boolean>;
  callbackURL?: string;
};

export function SignInButtons({
  configured,
  callbackURL = "/dashboard",
}: SignInButtonsProps) {
  const toast = useToast();
  const [pendingProvider, setPendingProvider] =
    useState<SocialProviderId | null>(null);
  const configuredProviders = filterConfiguredProviders(configured);

  async function handleSignIn(provider: SocialProviderId) {
    if (!configured[provider]) return;

    setPendingProvider(provider);

    try {
      const { error: signInError } = await authClient.signIn.social({
        provider,
        callbackURL,
      });

      if (signInError) {
        toast.error("We couldn't start sign-in. Please try again.");
        setPendingProvider(null);
      }
    } catch {
      toast.error("We couldn't start sign-in. Please try again.");
      setPendingProvider(null);
    }
  }

  return (
    <div className="space-y-3">
      {configuredProviders.map((provider) => {
        const pending = pendingProvider === provider.id;

        return (
          <button
            key={provider.id}
            type="button"
            onClick={() => handleSignIn(provider.id)}
            disabled={pendingProvider !== null}
            className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-left text-sm font-medium text-slate-900 transition hover:border-slate-300 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-400"
          >
            <span className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white"
              >
                <ProviderIcon provider={provider.id} />
              </span>
              Continue with {provider.label}
            </span>
            {pending ? (
              <span className="text-xs text-slate-500">Redirecting…</span>
            ) : null}
          </button>
        );
      })}

      {configuredProviders.length === 0 &&
      process.env.NODE_ENV === "development" ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800">
          Social sign-in is not configured yet. Add client IDs and secrets for{" "}
          {formatOAuthProviderList(
            SOCIAL_PROVIDERS.map((provider) => provider.id),
          )}{" "}
          to your environment file, then restart the app.
        </p>
      ) : null}
    </div>
  );
}
