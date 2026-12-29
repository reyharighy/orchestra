"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast-provider";
import { useEmailSendCooldown } from "@/lib/auth/use-email-send-cooldown";

import { sendPasswordResetLinkAction } from "./actions";

export function PasswordResetDialog({
  email,
  open,
  onClose,
}: {
  email: string;
  open: boolean;
  onClose: () => void;
}) {
  const toast = useToast();
  const { active, secondsRemaining, startCooldown } = useEmailSendCooldown();
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !sending) {
        onClose();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, sending, onClose]);

  if (!open) return null;

  async function handleSend() {
    if (sending || active) return;

    setSending(true);

    try {
      const result = await sendPasswordResetLinkAction();

      if (result.status === "sent") {
        setSent(true);
        startCooldown(result.retryAfterSeconds);
        toast.success(`Reset link sent to ${result.email}. Check your email.`);
        return;
      }

      toast.error(result.message);
      if (result.retryAfterSeconds) {
        startCooldown(result.retryAfterSeconds);
      }
    } catch {
      toast.error("We couldn't send the reset email. Please try again.");
    } finally {
      setSending(false);
    }
  }

  const sendLabel = sending
    ? "Sending…"
    : active
      ? `Resend in ${secondsRemaining}s`
      : sent
        ? "Resend reset link"
        : "Send";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !sending) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="password-reset-dialog-title"
        aria-describedby="password-reset-dialog-description"
        className="w-full max-w-md rounded-lg border border-border bg-background p-5 sm:p-6"
      >
        <h2 id="password-reset-dialog-title" className="text-lg font-semibold">
          Forgot your password?
        </h2>

        <div
          id="password-reset-dialog-description"
          className="mt-3 space-y-3 text-sm leading-6 text-muted-foreground"
        >
          <p>
            We&apos;ll send a password reset link to{" "}
            <span className="font-medium text-foreground">{email}</span>. The
            link expires in 15 minutes.
          </p>
          <p className="border border-border bg-muted/40 px-3 py-2 text-xs leading-5 text-muted-foreground">
            Using the link signs you out on all devices, including this browser.
            You&apos;ll sign in again with your new password.
          </p>
        </div>

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={sending}
            autoFocus
          >
            {sent ? "Close" : "Cancel"}
          </Button>
          <Button
            type="button"
            onClick={handleSend}
            disabled={sending || active}
          >
            {sendLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
