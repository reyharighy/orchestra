"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import {
  PasswordMatchHint,
  PasswordRequirements,
} from "@/components/ui/password-requirements";
import { useToast } from "@/components/ui/toast-provider";
import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  PASSWORD_PLACEHOLDER,
  getPasswordError,
  isPasswordValid,
} from "@/lib/auth/credentials";
import { useEmailSendCooldown } from "@/lib/auth/use-email-send-cooldown";
import { completeSignupAction } from "./actions";
import { authClient } from "@/lib/auth-client";

type SetPasswordFormProps = {
  email: string;
  token: string;
  callbackURL?: string;
};

export function SetPasswordForm({
  email,
  token,
  callbackURL = "/dashboard",
}: SetPasswordFormProps) {
  const router = useRouter();
  const toast = useToast();
  const { active, secondsRemaining } = useEmailSendCooldown();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pending, setPending] = useState(false);
  const canSubmit =
    !pending &&
    isPasswordValid(password) &&
    confirmPassword.length > 0 &&
    password === confirmPassword;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const passwordError = getPasswordError(password, confirmPassword);
    if (passwordError) {
      toast.error(passwordError);
      return;
    }

    setPending(true);

    try {
      const result = await completeSignupAction({
        email,
        token,
        password,
        confirmPassword,
      });

      if (result.status === "error") {
        toast.error(result.message);
        setPending(false);
        return;
      }

      const { error: signInError } = await authClient.signIn.email({
        email: result.email,
        password,
        callbackURL,
      });

      if (signInError) {
        toast.error(
          "Your password was saved, but we couldn't sign you in. Sign in with your new password.",
        );
        setPending(false);
        return;
      }

      router.push(callbackURL);
      router.refresh();
    } catch {
      toast.error("We couldn't set your password. Please try again.");
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-4">
      <input type="hidden" name="email" value={email} />
      <input type="hidden" name="token" value={token} />

      <div className="grid gap-1.5">
        <label
          htmlFor="set-password-password"
          className="text-sm text-foreground"
        >
          Password
        </label>
        <PasswordInput
          id="set-password-password"
          name="password"
          label="Password"
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          maxLength={MAX_PASSWORD_LENGTH}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          disabled={pending}
          placeholder={PASSWORD_PLACEHOLDER}
        />
        <PasswordRequirements password={password} />
      </div>

      <div className="grid gap-1.5">
        <label
          htmlFor="set-password-confirm"
          className="text-sm text-foreground"
        >
          Confirm password
        </label>
        <PasswordInput
          id="set-password-confirm"
          name="confirmPassword"
          label="Confirm password"
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          maxLength={MAX_PASSWORD_LENGTH}
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          disabled={pending}
          placeholder="Repeat your password"
        />
        <PasswordMatchHint
          password={password}
          confirmPassword={confirmPassword}
        />
      </div>

      <Button type="submit" disabled={!canSubmit} className="w-full">
        {pending ? "Setting password…" : "Set password and continue"}
      </Button>

      <p className="text-center text-sm text-muted-foreground">
        {active ? (
          <>
            You can request another verification email in{" "}
            <span className="font-medium text-foreground tabular-nums">
              {secondsRemaining}s
            </span>
            .
          </>
        ) : (
          <>
            Need a new link?{" "}
            <Link
              href="/sign-in-or-create"
              className="font-medium text-foreground underline-offset-4 hover:underline"
            >
              Request another verification email
            </Link>
          </>
        )}
      </p>
    </form>
  );
}
