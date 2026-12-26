"use client";

import { useEffect, useRef, useState } from "react";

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
  const cancelButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) {
      cancelButtonRef.current?.focus();
    }
  }, [open]);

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
        ? "Send again"
        : "Send";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4"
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
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <h2
          id="password-reset-dialog-title"
          className="text-lg font-semibold text-slate-950"
        >
          Forgot current password?
        </h2>

        <div
          id="password-reset-dialog-description"
          className="mt-3 space-y-3 text-sm leading-6 text-slate-600"
        >
          <p>
            We&apos;ll send a password reset link to{" "}
            <span className="font-medium text-slate-900">{email}</span>. The
            link expires in 15 minutes.
          </p>
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800">
            Using the reset link will sign out all active sessions, including
            this browser. You&apos;ll then sign in again with your new password.
          </p>
        </div>

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            ref={cancelButtonRef}
            type="button"
            onClick={onClose}
            disabled={sending}
            className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-400 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:text-slate-400"
          >
            {sent ? "Close" : "Cancel"}
          </button>
          <button
            type="button"
            onClick={handleSend}
            disabled={sending || active}
            className="inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-400"
          >
            {sendLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
