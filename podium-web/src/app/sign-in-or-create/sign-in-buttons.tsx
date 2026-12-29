"use client";

import { useState } from "react";

import { ProviderIcon } from "@/components/provider-icon";
import { Button } from "@/components/ui/button";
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
    <div className="grid gap-3">
      {configuredProviders.map((provider) => {
        const pending = pendingProvider === provider.id;

        return (
          <Button
            key={provider.id}
            type="button"
            variant="outline"
            onClick={() => handleSignIn(provider.id)}
            disabled={pendingProvider !== null}
            className="h-11 w-full justify-between px-4"
          >
            <span className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="flex size-7 shrink-0 items-center justify-center border border-border bg-background"
              >
                <ProviderIcon provider={provider.id} />
              </span>
              Continue with {provider.label}
            </span>
            {pending ? (
              <span className="text-xs font-normal text-muted-foreground">
                Redirecting…
              </span>
            ) : null}
          </Button>
        );
      })}

      {configuredProviders.length === 0 &&
      process.env.NODE_ENV === "development" ? (
        <p className="border border-border bg-muted/40 px-3 py-2 text-xs leading-5 text-muted-foreground">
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
