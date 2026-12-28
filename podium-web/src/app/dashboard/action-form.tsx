"use client";

import { useRouter } from "next/navigation";
import {
  useActionState,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from "react";

import { useToast } from "@/components/ui/toast-provider";

import type { ActionState } from "./actions";

export type ActionFormField = {
  name: string;
  label?: string;
  type?: "text" | "email" | "select";
  placeholder?: string;
  defaultValue?: string;
  options?: Array<{ value: string; label: string }>;
  required?: boolean;
  maxLength?: number;
  ariaLabel?: string;
};

type FieldProps = {
  field: ActionFormField;
  id: string;
  disabled: boolean;
};

const inputClass =
  "min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-slate-500 focus:ring-2 focus:ring-slate-200 disabled:bg-slate-50 disabled:text-slate-500";

function ActionFormFieldInput({ field, id, disabled }: FieldProps) {
  if (field.type === "select") {
    return (
      <>
        {field.label ? (
          <label
            htmlFor={id}
            className="block text-xs font-medium text-slate-700"
          >
            {field.label}
          </label>
        ) : null}
        <select
          id={id}
          name={field.name}
          required={field.required}
          defaultValue={field.defaultValue}
          disabled={disabled}
          aria-label={field.label ? undefined : field.ariaLabel}
          className={inputClass}
        >
          {(field.options ?? []).map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </>
    );
  }

  return (
    <>
      {field.label ? (
        <label
          htmlFor={id}
          className="block text-xs font-medium text-slate-700"
        >
          {field.label}
        </label>
      ) : null}
      <input
        id={id}
        name={field.name}
        type={field.type ?? "text"}
        required={field.required}
        maxLength={field.maxLength}
        autoComplete="off"
        placeholder={field.placeholder}
        defaultValue={field.defaultValue}
        disabled={disabled}
        aria-label={field.label ? undefined : field.ariaLabel}
        className={inputClass}
      />
    </>
  );
}

function CooldownSubmitButton({
  initialSeconds,
  isPending,
  submitLabel,
  pendingLabel,
}: {
  initialSeconds: number;
  isPending: boolean;
  submitLabel: string;
  pendingLabel?: string;
}) {
  const [remaining, setRemaining] = useState(initialSeconds);

  useEffect(() => {
    if (remaining <= 0) return;
    const timer = window.setTimeout(() => {
      setRemaining(remaining - 1);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [remaining]);

  const disabled = isPending || remaining > 0;
  const label = isPending
    ? (pendingLabel ?? `${submitLabel}…`)
    : remaining > 0
      ? `${submitLabel} (${remaining}s)`
      : submitLabel;

  return (
    <button
      type="submit"
      disabled={disabled}
      className="inline-flex shrink-0 items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-400"
    >
      {label}
    </button>
  );
}

const initialState: ActionState = {
  status: "idle",
  message: "",
  nonce: 0,
};

export function ActionForm({
  action,
  fields,
  hiddenFields,
  submitLabel,
  pendingLabel,
  resetOnSuccess = true,
  confirmMessage,
  successCooldownSeconds,
  layout = "stacked",
  className,
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  fields: ActionFormField[];
  hiddenFields?: Record<string, string>;
  submitLabel: string;
  pendingLabel?: string;
  resetOnSuccess?: boolean;
  confirmMessage?: string;
  successCooldownSeconds?: number;
  layout?: "stacked" | "inline";
  className?: string;
}) {
  const toast = useToast();
  const router = useRouter();
  const [state, formAction, isPending] = useActionState(action, initialState);
  const baseId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const lastHandledNonce = useRef(0);
  const shownToastState = useRef<ActionState | null>(null);

  useEffect(() => {
    if (
      state.status === "success" &&
      state.nonce !== lastHandledNonce.current
    ) {
      lastHandledNonce.current = state.nonce;
      if (resetOnSuccess) formRef.current?.reset();
      if (state.redirectTo) {
        router.push(state.redirectTo);
      } else {
        router.refresh();
      }
    }
  }, [state, resetOnSuccess, router]);

  useEffect(() => {
    if (state.status === "idle" || shownToastState.current === state) return;
    shownToastState.current = state;
    if (state.status === "error") {
      toast.error(state.message);
    } else {
      toast.success(state.message);
    }
  }, [state, toast]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    if (confirmMessage && !window.confirm(confirmMessage)) {
      event.preventDefault();
    }
  }

  const cooldownSeconds =
    state.status === "error" && state.retryAfterSeconds
      ? state.retryAfterSeconds
      : state.status === "success" && successCooldownSeconds
        ? successCooldownSeconds
        : 0;
  const cooldownKey =
    cooldownSeconds > 0 ? `${state.nonce}:${cooldownSeconds}` : "idle";

  return (
    <form
      ref={formRef}
      action={formAction}
      onSubmit={handleSubmit}
      className={`space-y-2.5 ${className ?? ""}`}
    >
      {Object.entries(hiddenFields ?? {}).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <div
        className={
          layout === "inline" && fields.length === 1
            ? "flex flex-col gap-2 sm:flex-row sm:items-end"
            : "grid gap-3"
        }
      >
        {fields.map((field, index) => (
          <div
            key={field.name}
            className={
              layout === "inline" && fields.length === 1
                ? "min-w-0 flex-1 space-y-1.5"
                : "min-w-0 space-y-1.5"
            }
          >
            <ActionFormFieldInput
              field={field}
              id={`${baseId}-${field.name}-${index}`}
              disabled={isPending}
            />
          </div>
        ))}
        <div
          className={
            layout === "inline" && fields.length === 1 ? "shrink-0" : "pt-1"
          }
        >
          <CooldownSubmitButton
            key={cooldownKey}
            initialSeconds={cooldownSeconds}
            isPending={isPending}
            submitLabel={submitLabel}
            pendingLabel={pendingLabel}
          />
        </div>
      </div>
    </form>
  );
}
