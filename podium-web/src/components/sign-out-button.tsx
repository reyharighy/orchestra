"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast-provider";
import { authClient } from "@/lib/auth-client";

export function SignOutButton({
  iconOnly = false,
  className,
}: {
  iconOnly?: boolean;
  className?: string;
}) {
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

  if (iconOnly) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={handleSignOut}
        disabled={isPending}
        aria-label="Sign out"
        title="Sign out"
        className={className}
      >
        <LogOut />
      </Button>
    );
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={handleSignOut}
      disabled={isPending}
      className={className}
    >
      {isPending ? "Signing out…" : "Sign out"}
    </Button>
  );
}
