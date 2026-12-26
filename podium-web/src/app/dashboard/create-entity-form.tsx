"use client";

import { useActionState, useEffect, useId, useRef } from "react";

import { useToast } from "@/components/ui/toast-provider";

import type { ActionState } from "./actions";

type CreateEntityFormProps = {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  hiddenField: string;
  hiddenValue: string;
  label: string;
  placeholder: string;
  submitLabel: string;
  pendingLabel: string;
};

const initialState: ActionState = {
  status: "idle",
  message: "",
  nonce: 0,
};

export function CreateEntityForm({
  action,
  hiddenField,
  hiddenValue,
  label,
  placeholder,
  submitLabel,
  pendingLabel,
}: CreateEntityFormProps) {
  const toast = useToast();
  const [state, formAction, isPending] = useActionState(action, initialState);
  const inputId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const lastHandledNonce = useRef(0);
  const shownToastState = useRef<ActionState | null>(null);

  useEffect(() => {
    if (
      state.status === "success" &&
      state.nonce !== lastHandledNonce.current
    ) {
      lastHandledNonce.current = state.nonce;
      formRef.current?.reset();
    }
  }, [state.status, state.nonce]);

  useEffect(() => {
    if (state.status === "idle" || shownToastState.current === state) return;
    shownToastState.current = state;
    if (state.status === "error") {
      toast.error(state.message);
    } else {
      toast.success(state.message);
    }
  }, [state, toast]);

  return (
    <form ref={formRef} action={formAction} className="space-y-2.5">
      <input type="hidden" name={hiddenField} value={hiddenValue} />
      <label
        htmlFor={inputId}
        className="block text-xs font-medium text-slate-700"
      >
        {label}
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id={inputId}
          name="name"
          type="text"
          required
          maxLength={80}
          autoComplete="off"
          placeholder={placeholder}
          disabled={isPending}
          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-slate-500 focus:ring-2 focus:ring-slate-200 disabled:bg-slate-50 disabled:text-slate-500"
        />
        <button
          type="submit"
          disabled={isPending}
          className="inline-flex shrink-0 items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-400"
        >
          {isPending ? pendingLabel : submitLabel}
        </button>
      </div>
    </form>
  );
}
