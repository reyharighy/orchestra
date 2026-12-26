"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type Ref } from "react";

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
}: {
  email: string;
  formRef?: Ref<HTMLFormElement>;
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
        callbackURL: "/dashboard",
      });

      if (signInError) {
        toast.error(getSignInErrorMessage(signInError));
        setPending(false);
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch {
      toast.error("We couldn't sign you in. Please try again.");
      setPending(false);
    }
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="space-y-4">
      <div>
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="sign-in-password"
            className="block text-sm font-medium text-slate-800"
          >
            Password
          </label>
          <Link
            href="/forgot-password"
            className="text-xs font-medium text-slate-600 underline-offset-2 hover:text-slate-950 hover:underline"
          >
            Forgot your password?
          </Link>
        </div>
        <input
          id="sign-in-password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          disabled={pending}
          className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-slate-500 focus:ring-2 focus:ring-slate-200 disabled:bg-slate-50"
          placeholder="Your password"
        />
      </div>

      <button
        type="submit"
        disabled={pending}
        className="inline-flex w-full items-center justify-center rounded-xl bg-slate-900 px-4 py-3 text-sm font-medium text-white transition hover:bg-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-400"
      >
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
