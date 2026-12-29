"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type Ref } from "react";

import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import { useToast } from "@/components/ui/toast-provider";
import { authClient } from "@/lib/auth-client";

function getSignInErrorMessage(error: { code?: string }): string {
  if (error.code === "EMAIL_NOT_VERIFIED") {
    return "Verify your email before signing in. You can request a new link from the Create account tab.";
  }
  if (error.code === "INVALID_EMAIL_OR_PASSWORD") {
    return "Invalid email or password.";
  }
  return "We couldn't sign you in. Please try again.";
}

export function EmailSignInForm({
  email,
  formRef,
  callbackURL = "/dashboard",
}: {
  email: string;
  formRef?: Ref<HTMLFormElement>;
  callbackURL?: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password) {
      toast.error("Enter your email and password.");
      return;
    }

    setPending(true);

    try {
      const { error: signInError } = await authClient.signIn.email({
        email: normalizedEmail,
        password,
        callbackURL,
      });

      if (signInError) {
        toast.error(getSignInErrorMessage(signInError));
        setPending(false);
        return;
      }

      router.push(callbackURL);
      router.refresh();
    } catch {
      toast.error("We couldn't sign you in. Please try again.");
      setPending(false);
    }
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="grid gap-4">
      <div className="grid gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="sign-in-password" className="text-sm text-foreground">
            Password
          </label>
          <Link
            href="/forgot-password"
            className="text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            Forgot your password?
          </Link>
        </div>
        <PasswordInput
          id="sign-in-password"
          name="password"
          label="Password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          disabled={pending}
          placeholder="Your password"
        />
      </div>

      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
