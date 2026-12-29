"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { useToast } from "@/components/ui/toast-provider";
import { eyebrowClass, selectFieldClass } from "@/components/ui/type";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

export function OrganizationSwitcher({
  organizations,
  activeOrganizationId,
  className,
}: {
  organizations: Array<{ id: string; name: string; role: string }>;
  activeOrganizationId: string;
  className?: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, setPending] = useState(false);

  async function handleChange(organizationId: string) {
    if (!organizationId || organizationId === activeOrganizationId) return;
    setPending(true);
    try {
      const { error } = await authClient.organization.setActive({
        organizationId,
      });
      if (error) {
        toast.error("We couldn't switch organizations. Please try again.");
        return;
      }
      router.refresh();
    } catch {
      toast.error("We couldn't switch organizations. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <label className={cn("grid gap-1.5", className)}>
      <span className={eyebrowClass}>Organization</span>
      <select
        aria-label="Active organization"
        value={activeOrganizationId}
        disabled={pending}
        onChange={(event) => handleChange(event.target.value)}
        className={cn(selectFieldClass, "font-medium")}
      >
        {organizations.map((entry) => (
          <option key={entry.id} value={entry.id}>
            {entry.name}
          </option>
        ))}
      </select>
    </label>
  );
}
