"use client";

import type { ActionState } from "./actions";
import { ActionForm } from "./action-form";

type CreateEntityFormProps = {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  hiddenField: string;
  hiddenValue: string;
  label: string;
  placeholder: string;
  submitLabel: string;
  pendingLabel: string;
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
  return (
    <ActionForm
      action={action}
      hiddenFields={{ [hiddenField]: hiddenValue }}
      fields={[
        {
          name: "name",
          label,
          placeholder,
          type: "text",
          required: true,
          maxLength: 80,
        },
      ]}
      submitLabel={submitLabel}
      pendingLabel={pendingLabel}
      layout="inline"
    />
  );
}
