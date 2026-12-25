"use client";

import { useState } from "react";

import { GitHubIcon, GoogleIcon } from "@/components/provider-icons";
import { authClient } from "@/lib/auth-client";
import type { SocialProviderId } from "@/lib/auth/providers";

const providerOrder: SocialProviderId[] = ["google", "github"];

const providerCopy: Record<SocialProviderId, string> = {
  google: "Continue with Google",
  github: "Continue with GitHub",
};

type SignInButtonsProps = {
  configured: Record<SocialProviderId, boolean>;
};

export function SignInButtons({ configured }: SignInButtonsProps) {
  const [pendingProvider, setPendingProvider] =
    useState<SocialProviderId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const anyConfigured = providerOrder.some((provider) => configured[provider]);

  async function handleSignIn(provider: SocialProviderId) {
    if (!configured[provider]) return;

    setError(null);
    setPendingProvider(provider);

    try {
      const { error: signInError } = await authClient.signIn.social({
        provider,
        callbackURL: "/dashboard",
      });

      if (signInError) {
        setError(
          signInError.message ?? "Unable to start sign-in. Please try again.",
        );
        setPendingProvider(null);
      }
    } catch {
      setError("Unable to start sign-in. Please try again.");
      setPendingProvider(null);
    }
  }

  return (
    <div className="space-y-3">
      {providerOrder.map((provider) => {
        const enabled = configured[provider];
        const pending = pendingProvider === provider;

        return (
          <button
            key={provider}
            type="button"
            onClick={() => handleSignIn(provider)}
            disabled={!enabled || pendingProvider !== null}
            className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-left text-sm font-medium text-slate-900 transition hover:border-slate-300 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-400"
          >
            <span className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white"
              >
                {provider === "google" ? (
                  <GoogleIcon className="size-[18px]" />
                ) : (
                  <GitHubIcon className="size-5 text-slate-900" />
                )}
              </span>
              {providerCopy[provider]}
            </span>
            {pending ? (
              <span className="text-xs text-slate-500">Redirecting…</span>
            ) : !enabled ? (
              <span className="text-xs text-slate-400">Not configured</span>
            ) : null}
          </button>
        );
      })}

      {error ? (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          {error}
        </p>
      ) : null}

      {!anyConfigured ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800">
          OAuth is not configured yet. Add the Google or GitHub client ID and
          secret to your environment file, then restart the app.
        </p>
      ) : null}
    </div>
  );
}
