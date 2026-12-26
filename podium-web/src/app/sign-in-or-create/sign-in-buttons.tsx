"use client";

import { useState } from "react";

import { ProviderIcon } from "@/components/provider-icon";
import { useToast } from "@/components/ui/toast-provider";
import { authClient } from "@/lib/auth-client";
import {
  SOCIAL_PROVIDERS,
  type SocialProviderId,
} from "@/lib/auth/providers/catalog";

type SignInButtonsProps = {
  configured: Record<SocialProviderId, boolean>;
};

export function SignInButtons({ configured }: SignInButtonsProps) {
  const toast = useToast();
  const [pendingProvider, setPendingProvider] =
    useState<SocialProviderId | null>(null);
  const anyConfigured = SOCIAL_PROVIDERS.some(
    (provider) => configured[provider.id],
  );

  async function handleSignIn(provider: SocialProviderId) {
    if (!configured[provider]) return;

    setPendingProvider(provider);

    try {
      const { error: signInError } = await authClient.signIn.social({
        provider,
        callbackURL: "/dashboard",
      });

      if (signInError) {
        toast.error(
          signInError.message ?? "Unable to start sign-in. Please try again.",
        );
        setPendingProvider(null);
      }
    } catch {
      toast.error("Unable to start sign-in. Please try again.");
      setPendingProvider(null);
    }
  }

  return (
    <div className="space-y-3">
      {SOCIAL_PROVIDERS.map((provider) => {
        const enabled = configured[provider.id];
        const pending = pendingProvider === provider.id;

        return (
          <button
            key={provider.id}
            type="button"
            onClick={() => handleSignIn(provider.id)}
            disabled={!enabled || pendingProvider !== null}
            className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-left text-sm font-medium text-slate-900 transition hover:border-slate-300 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-400"
          >
            <span className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white"
              >
                <ProviderIcon
                  provider={provider.id}
                  className={
                    provider.id === "google"
                      ? "size-[18px]"
                      : "size-5 text-slate-900"
                  }
                />
              </span>
              Continue with {provider.label}
            </span>
            {pending ? (
              <span className="text-xs text-slate-500">Redirecting…</span>
            ) : !enabled ? (
              <span className="text-xs text-slate-400">Not configured</span>
            ) : null}
          </button>
        );
      })}

      {!anyConfigured ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800">
          OAuth is not configured yet. Add the Google or GitHub client ID and
          secret to your environment file, then restart the app.
        </p>
      ) : null}
    </div>
  );
}
