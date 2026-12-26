"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { useToast } from "@/components/ui/toast-provider";
import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  PASSWORD_LENGTH_HINT,
  PASSWORD_PLACEHOLDER,
} from "@/lib/auth/credentials";
import { authClient } from "@/lib/auth-client";

type ResetPasswordFormProps = {
  token: string;
};

export function ResetPasswordForm({ token }: ResetPasswordFormProps) {
  const router = useRouter();
  const toast = useToast();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    if (password !== confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }

    setPending(true);

    try {
      const { error: resetError } = await authClient.resetPassword({
        newPassword: password,
        token,
      });

      if (resetError) {
        toast.error(
          resetError.code === "INVALID_TOKEN"
            ? "This reset link is invalid or expired. Request a new one."
            : "We couldn't reset your password. Please try again.",
        );
        setPending(false);
        return;
      }

      router.push("/sign-in-or-create?reset=success");
      router.refresh();
    } catch {
      toast.error("We couldn't reset your password. Please try again.");
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label
          htmlFor="reset-password-password"
          className="block text-sm font-medium text-slate-800"
        >
          New password
        </label>
        <input
          id="reset-password-password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          maxLength={MAX_PASSWORD_LENGTH}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          disabled={pending}
          className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-slate-500 focus:ring-2 focus:ring-slate-200 disabled:bg-slate-50"
          placeholder={PASSWORD_PLACEHOLDER}
        />
        <p className="mt-1.5 text-xs leading-5 text-slate-500">
          {PASSWORD_LENGTH_HINT}
        </p>
      </div>

      <div>
        <label
          htmlFor="reset-password-confirm"
          className="block text-sm font-medium text-slate-800"
        >
          Confirm new password
        </label>
        <input
          id="reset-password-confirm"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          maxLength={MAX_PASSWORD_LENGTH}
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          disabled={pending}
          className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-slate-500 focus:ring-2 focus:ring-slate-200 disabled:bg-slate-50"
          placeholder="Repeat your new password"
        />
      </div>

      <button
        type="submit"
        disabled={pending}
        className="inline-flex w-full items-center justify-center rounded-xl bg-slate-900 px-4 py-3 text-sm font-medium text-white transition hover:bg-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-400"
      >
        {pending ? "Saving password…" : "Save new password"}
      </button>

      <p className="text-center text-sm text-slate-600">
        Need a new link?{" "}
        <Link
          href="/forgot-password"
          className="font-medium text-slate-950 underline-offset-2 hover:underline"
        >
          Request a new reset link
        </Link>
      </p>
    </form>
  );
}
