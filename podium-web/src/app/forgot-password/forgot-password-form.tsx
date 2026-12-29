"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { textFieldClass } from "@/components/ui/type";
import { useToast } from "@/components/ui/toast-provider";
import {
  filterConfiguredProviders,
  formatOAuthProviderList,
  type SocialProviderId,
} from "@/lib/auth/providers/catalog";
import { useEmailSendCooldown } from "@/lib/auth/use-email-send-cooldown";
import { formatCount } from "@/lib/pluralize";

import { requestForgotPasswordAction } from "./actions";

export function ForgotPasswordForm({
  configuredProviders,
}: {
  configuredProviders: Record<SocialProviderId, boolean>;
}) {
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [sentOnce, setSentOnce] = useState(false);
  const { active, secondsRemaining, startCooldown } = useEmailSendCooldown();
  const providerNames = formatOAuthProviderList(
    filterConfiguredProviders(configuredProviders).map(
      (provider) => provider.id,
    ),
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || active) return;

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      toast.error("Enter your email address.");
      return;
    }

    setPending(true);

    try {
      const result = await requestForgotPasswordAction({
        email: normalizedEmail,
      });

      if (result.status === "accepted") {
        setSentOnce(true);
        toast.success(
          "If that email has an account with a password, we've sent a reset link. It expires in 15 minutes.",
        );
        startCooldown(result.retryAfterSeconds);
      } else if (result.status === "rate_limited") {
        setSentOnce(true);
        toast.error(
          `Please wait ${formatCount(result.retryAfterSeconds, "second")} before requesting another reset link.`,
        );
        startCooldown(result.retryAfterSeconds);
      } else {
        toast.error(result.message);
      }
    } catch {
      toast.error("We couldn't send the reset link. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-4">
      <div className="grid gap-1.5">
        <label
          htmlFor="forgot-password-email"
          className="text-sm text-foreground"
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
          className={textFieldClass}
          placeholder="you@example.com"
        />
      </div>

      <Button type="submit" disabled={pending || active} className="w-full">
        {pending
          ? "Sending reset link…"
          : active
            ? `Resend in ${secondsRemaining}s`
            : sentOnce
              ? "Resend reset link"
              : "Send reset link"}
      </Button>

      <p className="text-center text-sm text-muted-foreground">
        Remember your password?{" "}
        <Link
          href="/sign-in-or-create"
          className="font-medium text-foreground underline-offset-4 hover:underline"
        >
          Sign in
        </Link>
      </p>

      {providerNames ? (
        <p className="text-xs leading-5 text-muted-foreground">
          Created your account with {providerNames} and never set a password?
          Sign in that way, then add a password from your profile.
        </p>
      ) : null}
    </form>
  );
}
