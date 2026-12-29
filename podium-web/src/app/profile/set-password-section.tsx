"use client";

import { useTransition } from "react";

import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast-provider";
import { useEmailSendCooldown } from "@/lib/auth/use-email-send-cooldown";

import { requestSetPasswordAction } from "./actions";

export function SetPasswordSection() {
  const toast = useToast();
  const { active, secondsRemaining, startCooldown } = useEmailSendCooldown();
  const [pending, startTransition] = useTransition();

  function handleRequest() {
    if (active) return;
    startTransition(async () => {
      try {
        const result = await requestSetPasswordAction();
        if (result.status === "error") {
          toast.error(result.message);
          if (result.retryAfterSeconds) {
            startCooldown(result.retryAfterSeconds);
          }
          return;
        }
        toast.success(result.message);
        startCooldown(result.retryAfterSeconds);
      } catch {
        toast.error(
          "We couldn't send the confirmation email. Please try again.",
        );
      }
    });
  }

  return (
    <div className="grid max-w-md gap-4">
      <p className="text-sm leading-6 text-muted-foreground">
        This account doesn&apos;t have a password yet. We&apos;ll email you a
        link to confirm before you set one.
      </p>
      <div>
        <Button
          type="button"
          onClick={handleRequest}
          disabled={pending || active}
        >
          {pending
            ? "Sending confirmation link…"
            : active
              ? `Resend in ${secondsRemaining}s`
              : "Set password"}
        </Button>
      </div>
    </div>
  );
}
