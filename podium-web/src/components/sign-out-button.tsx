"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { useToast } from "@/components/ui/toast-provider";
import { authClient } from "@/lib/auth-client";

export function SignOutButton() {
  const router = useRouter();
  const toast = useToast();
  const [isPending, setIsPending] = useState(false);

  async function handleSignOut() {
    setIsPending(true);

    try {
      const { error: signOutError } = await authClient.signOut();

      if (signOutError) {
        toast.error("We couldn't sign you out. Please try again.");
        setIsPending(false);
        return;
      }

      router.push("/sign-in-or-create");
      router.refresh();
    } catch {
      toast.error("We couldn't sign you out. Please try again.");
      setIsPending(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleSignOut}
      disabled={isPending}
      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:text-slate-400"
    >
      {isPending ? "Signing out…" : "Sign out"}
    </button>
  );
}
