"use client";

import { useActionState, useEffect, useRef, type Ref } from "react";

import { useToast } from "@/components/ui/toast-provider";
import { useEmailSendCooldown } from "@/lib/auth/use-email-send-cooldown";

import { requestSignupAction, type SignupActionState } from "./sign-up-actions";

const initialState: SignupActionState = {
  status: "idle",
  message: "",
};

export function SignUpForm({
  email,
  formRef,
  next,
}: {
  email: string;
  formRef?: Ref<HTMLFormElement>;
  next?: string;
}) {
  const toast = useToast();
  const { active, secondsRemaining, startCooldown } = useEmailSendCooldown();
  const [state, formAction, isPending] = useActionState(
    requestSignupAction,
    initialState,
  );
  const shownState = useRef<SignupActionState | null>(null);

  useEffect(() => {
    if (state.status === "idle" || shownState.current === state) return;
    shownState.current = state;
    if (state.status === "error") {
      toast.error(state.message);
      if (state.retryAfterSeconds) startCooldown(state.retryAfterSeconds);
    } else {
      toast.success(state.message);
      startCooldown();
    }
  }, [startCooldown, state, toast]);

  return (
    <form ref={formRef} action={formAction} className="space-y-4">
      <input type="hidden" name="email" value={email} />
      {next ? <input type="hidden" name="next" value={next} /> : null}

      <p className="text-xs leading-5 text-slate-500">
        We&apos;ll email you a verification link. It expires in 15 minutes.
        You&apos;ll set your password after verifying your email.
      </p>

      <button
        type="submit"
        disabled={isPending || active}
        className="inline-flex w-full items-center justify-center rounded-xl bg-slate-900 px-4 py-3 text-sm font-medium text-white transition hover:bg-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-400"
      >
        {isPending
          ? "Sending link…"
          : active
            ? `Resend in ${secondsRemaining}s`
            : state.status === "success"
              ? "Resend verification link"
              : "Send verification link"}
      </button>
    </form>
  );
}
