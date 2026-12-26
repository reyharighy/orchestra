"use client";

import { useTransition } from "react";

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
    <div className="space-y-3">
      <p className="text-sm leading-6 text-slate-600">
        This account doesn&apos;t have a password yet. We&apos;ll email you a
        link to confirm before you set one.
      </p>
      <button
        type="button"
        onClick={handleRequest}
        disabled={pending || active}
        className="inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-400"
      >
        {pending
          ? "Sending confirmation link…"
          : active
            ? `Resend in ${secondsRemaining}s`
            : "Set password"}
      </button>
    </div>
  );
}
