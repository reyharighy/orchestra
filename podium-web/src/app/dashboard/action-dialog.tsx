"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type ReactNode } from "react";

import { Button, type ButtonProps } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

import {
  ActionFormFields,
  useActionRunner,
  type ActionFn,
  type ActionFormField,
} from "./action-form";

export type ActionDialogTrigger = {
  label: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  icon?: ReactNode;
  className?: string;
  ariaLabel?: string;
};

export type ActionDialogProps = {
  title: string;
  description?: string;
  action: ActionFn;
  hiddenFields?: Record<string, string>;
  fields?: ActionFormField[];
  submitLabel: string;
  pendingLabel?: string;
  destructive?: boolean;
  trigger?: ActionDialogTrigger | null;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  afterSuccessHref?: string;
  className?: string;
};

function ActionDialogForm({
  action,
  hiddenFields,
  fields,
  submitLabel,
  pendingLabel,
  destructive,
  onDone,
  afterSuccessHref,
}: {
  action: ActionFn;
  hiddenFields?: Record<string, string>;
  fields: ActionFormField[];
  submitLabel: string;
  pendingLabel?: string;
  destructive?: boolean;
  onDone: () => void;
  afterSuccessHref?: string;
}) {
  const router = useRouter();
  const idPrefix = useId();
  const { formAction, isPending } = useActionRunner(action, () => {
    onDone();
    if (afterSuccessHref) {
      router.push(afterSuccessHref);
    }
  });

  return (
    <form action={formAction} className="grid gap-4">
      {Object.entries(hiddenFields ?? {}).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {fields.length > 0 ? (
        <div className="grid gap-3">
          <ActionFormFields
            fields={fields}
            idPrefix={idPrefix}
            disabled={isPending}
          />
        </div>
      ) : null}
      <AlertDialogFooter>
        <AlertDialogCancel type="button" disabled={isPending}>
          Cancel
        </AlertDialogCancel>
        <Button
          type="submit"
          variant={destructive ? "destructive" : "default"}
          disabled={isPending}
        >
          {isPending ? (pendingLabel ?? `${submitLabel}…`) : submitLabel}
        </Button>
      </AlertDialogFooter>
    </form>
  );
}

export function ActionDialog({
  title,
  description,
  action,
  hiddenFields,
  fields = [],
  submitLabel,
  pendingLabel,
  destructive = false,
  trigger,
  open: controlledOpen,
  onOpenChange,
  afterSuccessHref,
  className,
}: ActionDialogProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = controlledOpen ?? uncontrolledOpen;

  function setOpen(nextOpen: boolean) {
    if (controlledOpen === undefined) {
      setUncontrolledOpen(nextOpen);
    }
    onOpenChange?.(nextOpen);
  }

  return (
    <>
      {trigger ? (
        <Button
          type="button"
          variant={trigger.variant ?? "default"}
          size={trigger.size ?? "default"}
          className={trigger.className}
          aria-label={trigger.ariaLabel}
          onClick={() => setOpen(true)}
        >
          {trigger.icon}
          {trigger.label}
        </Button>
      ) : null}
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent className={className}>
          <AlertDialogHeader>
            <AlertDialogTitle>{title}</AlertDialogTitle>
            {description ? (
              <AlertDialogDescription>{description}</AlertDialogDescription>
            ) : (
              <AlertDialogDescription className="sr-only">
                {title}
              </AlertDialogDescription>
            )}
          </AlertDialogHeader>
          {open ? (
            <ActionDialogForm
              action={action}
              hiddenFields={hiddenFields}
              fields={fields}
              submitLabel={submitLabel}
              pendingLabel={pendingLabel}
              destructive={destructive}
              afterSuccessHref={afterSuccessHref}
              onDone={() => setOpen(false)}
            />
          ) : null}
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
