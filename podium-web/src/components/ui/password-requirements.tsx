import { Check, X } from "lucide-react";

import { getPasswordRequirements } from "@/lib/auth/credentials";

export function PasswordRequirements({ password }: { password: string }) {
  const requirements = getPasswordRequirements(password);

  return (
    <ul
      aria-label="Password requirements"
      className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs leading-5"
    >
      {requirements.map((requirement) => (
        <li
          key={requirement.id}
          data-met={requirement.met}
          className={`flex items-center gap-1.5 ${
            requirement.met
              ? "text-emerald-700 dark:text-emerald-400"
              : "text-muted-foreground"
          }`}
        >
          {requirement.met ? (
            <Check aria-hidden="true" className="size-3.5 shrink-0" />
          ) : (
            <X
              aria-hidden="true"
              className="size-3.5 shrink-0 text-muted-foreground/70"
            />
          )}
          <span>{requirement.label}</span>
          <span className="sr-only">
            ({requirement.met ? "met" : "not met"})
          </span>
        </li>
      ))}
    </ul>
  );
}

export function PasswordMatchHint({
  password,
  confirmPassword,
}: {
  password: string;
  confirmPassword: string;
}) {
  if (!confirmPassword) return null;
  const matches = password === confirmPassword;

  return (
    <p
      aria-live="polite"
      className={`mt-1.5 text-xs leading-5 ${
        matches ? "text-emerald-700 dark:text-emerald-400" : "text-destructive"
      }`}
    >
      {matches ? "Passwords match." : "Passwords do not match."}
    </p>
  );
}
