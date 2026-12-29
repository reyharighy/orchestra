"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useId, useRef, useState } from "react";

import { Button, type ButtonProps } from "@/components/ui/button";
import { selectFieldClass, textFieldClass } from "@/components/ui/type";
import { useToast } from "@/components/ui/toast-provider";
import { cn } from "@/lib/utils";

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

export type ActionFn = (
  state: ActionState,
  formData: FormData,
) => Promise<ActionState>;

const initialState: ActionState = {
  status: "idle",
  message: "",
  nonce: 0,
};

export function useActionRunner(
  action: ActionFn,
  onSuccess?: (state: ActionState) => void,
) {
  const toast = useToast();
  const router = useRouter();
  const [state, formAction, isPending] = useActionState(action, initialState);
  const lastHandledNonce = useRef(0);
  const shownToastState = useRef<ActionState | null>(null);
  const onSuccessRef = useRef(onSuccess);

  useEffect(() => {
    onSuccessRef.current = onSuccess;
  }, [onSuccess]);

  useEffect(() => {
    if (
      state.status !== "success" ||
      state.nonce === lastHandledNonce.current
    ) {
      return;
    }

    lastHandledNonce.current = state.nonce;
    onSuccessRef.current?.(state);

    if (state.redirectTo) {
      router.push(state.redirectTo);
    } else {
      router.refresh();
    }
  }, [state, router]);

  useEffect(() => {
    if (state.status === "idle" || shownToastState.current === state) return;
    shownToastState.current = state;
    if (state.status === "error") {
      toast.error(state.message);
    } else {
      toast.success(state.message);
    }
  }, [state, toast]);

  return { state, formAction, isPending };
}

export function ActionFormFields({
  fields,
  disabled,
  idPrefix,
}: {
  fields: ActionFormField[];
  disabled: boolean;
  idPrefix: string;
}) {
  return fields.map((field, index) => {
    const id = `${idPrefix}-${field.name}-${index}`;
    const label = field.label ? (
      <label htmlFor={id} className="text-sm text-foreground">
        {field.label}
      </label>
    ) : null;

    if (field.type === "select") {
      return (
        <div key={field.name} className="grid min-w-0 gap-1.5">
          {label}
          <select
            id={id}
            name={field.name}
            required={field.required}
            defaultValue={field.defaultValue}
            disabled={disabled}
            aria-label={field.label ? undefined : field.ariaLabel}
            className={selectFieldClass}
          >
            {(field.options ?? []).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      );
    }

    return (
      <div key={field.name} className="grid min-w-0 gap-1.5">
        {label}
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
          className={textFieldClass}
        />
      </div>
    );
  });
}

function CooldownSubmitButton({
  initialSeconds,
  isPending,
  submitLabel,
  pendingLabel,
  submitVariant,
  submitSize,
  submitClassName,
}: {
  initialSeconds: number;
  isPending: boolean;
  submitLabel: string;
  pendingLabel?: string;
  submitVariant: ButtonProps["variant"];
  submitSize: ButtonProps["size"];
  submitClassName?: string;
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
    <Button
      type="submit"
      variant={submitVariant}
      size={submitSize}
      disabled={disabled}
      className={submitClassName}
    >
      {label}
    </Button>
  );
}

export function ActionForm({
  action,
  fields,
  hiddenFields,
  submitLabel,
  pendingLabel,
  resetOnSuccess = true,
  successCooldownSeconds,
  layout = "stacked",
  className,
  submitVariant = "default",
  submitSize = "default",
  submitClassName,
  onSuccess,
}: {
  action: ActionFn;
  fields: ActionFormField[];
  hiddenFields?: Record<string, string>;
  submitLabel: string;
  pendingLabel?: string;
  resetOnSuccess?: boolean;
  successCooldownSeconds?: number;
  layout?: "stacked" | "inline";
  className?: string;
  submitVariant?: ButtonProps["variant"];
  submitSize?: ButtonProps["size"];
  submitClassName?: string;
  onSuccess?: (state: ActionState) => void;
}) {
  const baseId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const { state, formAction, isPending } = useActionRunner(
    action,
    (nextState) => {
      if (resetOnSuccess) formRef.current?.reset();
      onSuccess?.(nextState);
    },
  );

  const cooldownSeconds =
    state.status === "error" && state.retryAfterSeconds
      ? state.retryAfterSeconds
      : state.status === "success" && successCooldownSeconds
        ? successCooldownSeconds
        : 0;
  const cooldownKey =
    cooldownSeconds > 0 ? `${state.nonce}:${cooldownSeconds}` : "idle";
  const inlineSingle = layout === "inline" && fields.length === 1;

  return (
    <form
      ref={formRef}
      action={formAction}
      className={cn("space-y-3", className)}
    >
      {Object.entries(hiddenFields ?? {}).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {fields.length > 0 ? (
        <div
          className={
            inlineSingle
              ? "flex flex-col gap-2 sm:flex-row sm:items-end"
              : "grid gap-3"
          }
        >
          <ActionFormFields
            fields={fields}
            idPrefix={baseId}
            disabled={isPending}
          />
          <div className={inlineSingle ? "shrink-0" : "pt-1"}>
            <CooldownSubmitButton
              key={cooldownKey}
              initialSeconds={cooldownSeconds}
              isPending={isPending}
              submitLabel={submitLabel}
              pendingLabel={pendingLabel}
              submitVariant={submitVariant}
              submitSize={submitSize}
              submitClassName={submitClassName}
            />
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <CooldownSubmitButton
            key={cooldownKey}
            initialSeconds={cooldownSeconds}
            isPending={isPending}
            submitLabel={submitLabel}
            pendingLabel={pendingLabel}
            submitVariant={submitVariant}
            submitSize={submitSize}
            submitClassName={submitClassName}
          />
        </div>
      )}
    </form>
  );
}
