"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

import { useToast } from "@/components/ui/toast-provider";
import { useEmailSendCooldown } from "@/lib/auth/use-email-send-cooldown";

import { requestForgotPasswordAction } from "./actions";

export function ForgotPasswordForm() {
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const { active, secondsRemaining, startCooldown } = useEmailSendCooldown();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || active) return;

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      toast.error("Email is required.");
      return;
    }

    setPending(true);

    try {
      const result = await requestForgotPasswordAction({
        email: normalizedEmail,
      });

      if (result.status === "accepted") {
        toast.success(
          "If an account with a password exists for that email, we've sent a reset link. It expires in 15 minutes.",
        );
        startCooldown(result.retryAfterSeconds);
      } else if (result.status === "rate_limited") {
        toast.error(
          `Please wait ${result.retryAfterSeconds} seconds before requesting another reset link.`,
        );
        startCooldown(result.retryAfterSeconds);
      } else {
        toast.error(result.message);
      }
    } catch {
      toast.error("Unable to send the request. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label
          htmlFor="forgot-password-email"
          className="block text-sm font-medium text-slate-800"
        >
          Email
        </label>
        <input
          id="forgot-password-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          maxLength={254}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          disabled={pending}
          className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-slate-500 focus:ring-2 focus:ring-slate-200 disabled:bg-slate-50"
          placeholder="you@example.com"
        />
      </div>

      <button
        type="submit"
        disabled={pending || active}
        className="inline-flex w-full items-center justify-center rounded-xl bg-slate-900 px-4 py-3 text-sm font-medium text-white transition hover:bg-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-400"
      >
        {pending
          ? "Sending reset link…"
          : active
            ? `Resend in ${secondsRemaining}s`
            : "Send reset link"}
      </button>

      <p className="text-center text-sm text-slate-600">
        Remembered it?{" "}
        <Link
          href="/sign-in-or-create"
          className="font-medium text-slate-950 underline-offset-2 hover:underline"
        >
          Back to sign in
        </Link>
      </p>

      <p className="text-xs leading-5 text-slate-500">
        Signed up with Google or GitHub and never set a password? Sign in with
        that provider, then set a password from your profile.
      </p>
    </form>
  );
}
