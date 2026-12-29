"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast-provider";
import { authClient } from "@/lib/auth-client";
import { type SocialProviderId } from "@/lib/auth/providers/catalog";

export function LinkAccountButton({
  provider,
  providerLabel,
}: {
  provider: SocialProviderId;
  providerLabel: string;
}) {
  const toast = useToast();
  const [pending, setPending] = useState(false);

  async function handleLink() {
    if (pending) return;

    setPending(true);

    try {
      const { error: linkError } = await authClient.linkSocial({
        provider,
        callbackURL: `/profile?linked=${provider}`,
        errorCallbackURL: "/profile",
      });

      if (linkError) {
        toast.error(`We couldn't link ${providerLabel}. Please try again.`);
        setPending(false);
      }
    } catch {
      toast.error(`We couldn't link ${providerLabel}. Please try again.`);
      setPending(false);
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="xs"
      onClick={handleLink}
      disabled={pending}
      aria-label={`Link ${providerLabel}`}
    >
      {pending ? "Redirecting…" : "Link"}
    </Button>
  );
}
