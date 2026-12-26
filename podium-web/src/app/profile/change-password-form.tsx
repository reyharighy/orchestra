"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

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
  const newPasswordValid = isPasswordValid(newPassword);
  const passwordsMatch =
    confirmPassword.length > 0 && newPassword === confirmPassword;
  const sameAsCurrent =
    currentPassword.length > 0 && newPassword === currentPassword;
  const canSubmit =
    !pending &&
    currentPassword.length > 0 &&
    newPasswordValid &&
    passwordsMatch &&
    !sameAsCurrent;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    if (!currentPassword || !newPassword) {
      toast.error("Enter your current and new password.");
      return;
    }
    const passwordError = getPasswordError(newPassword, confirmPassword);
    if (passwordError) {
      toast.error(passwordError);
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
          <PasswordInput
            id="change-password-current"
            name="currentPassword"
            label="Current password"
            autoComplete="current-password"
            required
            maxLength={MAX_PASSWORD_LENGTH}
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            disabled={pending}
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
          <PasswordInput
            id="change-password-new"
            name="newPassword"
            label="New password"
            autoComplete="new-password"
            required
            minLength={MIN_PASSWORD_LENGTH}
            maxLength={MAX_PASSWORD_LENGTH}
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            disabled={pending}
            placeholder={PASSWORD_PLACEHOLDER}
          />
          <PasswordRequirements password={newPassword} />
          {sameAsCurrent ? (
            <p className="mt-1.5 text-xs leading-5 text-rose-600">
              New password must be different from your current password.
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="change-password-confirm"
            className="block text-sm font-medium text-slate-800"
          >
            Confirm new password
          </label>
          <PasswordInput
            id="change-password-confirm"
            name="confirmPassword"
            label="Confirm new password"
            autoComplete="new-password"
            required
            minLength={MIN_PASSWORD_LENGTH}
            maxLength={MAX_PASSWORD_LENGTH}
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            disabled={pending}
            placeholder="Repeat your new password"
          />
          <PasswordMatchHint
            password={newPassword}
            confirmPassword={confirmPassword}
          />
        </div>

        <p className="text-xs leading-5 text-slate-500">
          Changing your password signs you out on other devices. This browser
          stays signed in.
        </p>

        <button
          type="submit"
          disabled={!canSubmit}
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
