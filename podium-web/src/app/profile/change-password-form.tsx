"use client";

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

import { PasswordResetDialog } from "./password-reset-dialog";

function getChangePasswordErrorMessage(error: { code?: string }): string {
  if (error.code === "INVALID_PASSWORD") {
    return "Current password is incorrect.";
  }
  if (error.code === "CREDENTIAL_ACCOUNT_NOT_FOUND") {
    return "This account doesn't have a password yet.";
  }
  return "We couldn't change your password. Please try again.";
}

export function ChangePasswordForm({ email }: { email: string }) {
  const router = useRouter();
  const toast = useToast();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    if (!currentPassword || !newPassword) {
      toast.error("Enter your current and new password.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }
    if (newPassword === currentPassword) {
      toast.error("New password must be different from your current password.");
      return;
    }

    setPending(true);

    try {
      const { error: changeError } = await authClient.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions: true,
      });

      if (changeError) {
        toast.error(getChangePasswordErrorMessage(changeError));
        setPending(false);
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPending(false);
      toast.success(
        "Password updated. You've been signed out on other devices.",
      );
      router.refresh();
    } catch {
      toast.error("We couldn't change your password. Please try again.");
      setPending(false);
    }
  }

  return (
    <>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="change-password-current"
              className="block text-sm font-medium text-slate-800"
            >
              Current password
            </label>
            <button
              type="button"
              onClick={() => setResetDialogOpen(true)}
              className="text-xs font-medium text-slate-600 underline-offset-2 hover:text-slate-950 hover:underline"
            >
              Forgot your password?
            </button>
          </div>
          <input
            id="change-password-current"
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            required
            maxLength={MAX_PASSWORD_LENGTH}
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            disabled={pending}
            className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-slate-500 focus:ring-2 focus:ring-slate-200 disabled:bg-slate-50"
            placeholder="Your current password"
          />
        </div>

        <div>
          <label
            htmlFor="change-password-new"
            className="block text-sm font-medium text-slate-800"
          >
            New password
          </label>
          <input
            id="change-password-new"
            name="newPassword"
            type="password"
            autoComplete="new-password"
            required
            minLength={MIN_PASSWORD_LENGTH}
            maxLength={MAX_PASSWORD_LENGTH}
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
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
            htmlFor="change-password-confirm"
            className="block text-sm font-medium text-slate-800"
          >
            Confirm new password
          </label>
          <input
            id="change-password-confirm"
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

        <p className="text-xs leading-5 text-slate-500">
          Changing your password signs you out on other devices. This browser
          stays signed in.
        </p>

        <button
          type="submit"
          disabled={pending}
          className="inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-400"
        >
          {pending ? "Updating password…" : "Change password"}
        </button>
      </form>

      <PasswordResetDialog
        email={email}
        open={resetDialogOpen}
        onClose={() => setResetDialogOpen(false)}
      />
    </>
  );
}
