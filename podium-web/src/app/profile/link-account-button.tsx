"use client";

import { useState } from "react";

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
        toast.error(
          linkError.message ??
            `Unable to link ${providerLabel}. Please try again.`,
        );
        setPending(false);
      }
    } catch {
      toast.error(`Unable to link ${providerLabel}. Please try again.`);
      setPending(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleLink}
      disabled={pending}
      aria-label={`Link ${providerLabel}`}
      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 transition hover:border-slate-400 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:text-slate-400"
    >
      {pending ? "Redirecting…" : "Link"}
    </button>
  );
}
