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

import { completeProfileSetPasswordAction } from "../actions";

export function ProfileSetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const toast = useToast();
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
      const result = await completeProfileSetPasswordAction({
        token,
        password,
        confirmPassword,
      });

      if (result.status === "error") {
        toast.error(result.message);
        setPending(false);
        return;
      }

      toast.success(result.message);
      router.push("/profile");
      router.refresh();
    } catch {
      toast.error("We couldn't set your password. Please try again.");
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label
          htmlFor="profile-set-password-password"
          className="block text-sm font-medium text-slate-800"
        >
          New password
        </label>
        <PasswordInput
          id="profile-set-password-password"
          name="password"
          label="New password"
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

      <div>
        <label
          htmlFor="profile-set-password-confirm"
          className="block text-sm font-medium text-slate-800"
        >
          Confirm new password
        </label>
        <PasswordInput
          id="profile-set-password-confirm"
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
          password={password}
          confirmPassword={confirmPassword}
        />
      </div>

      <button
        type="submit"
        disabled={!canSubmit}
        className="inline-flex w-full items-center justify-center rounded-xl bg-slate-900 px-4 py-3 text-sm font-medium text-white transition hover:bg-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-400"
      >
        {pending ? "Saving password…" : "Set password"}
      </button>
    </form>
  );
}
