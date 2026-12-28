"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { useToast } from "@/components/ui/toast-provider";
import { authClient } from "@/lib/auth-client";

export function OrganizationSwitcher({
  organizations,
  activeOrganizationId,
}: {
  organizations: Array<{ id: string; name: string; role: string }>;
  activeOrganizationId: string;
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
    <label className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
      <span className="font-medium text-slate-700">Active organization</span>
      <select
        aria-label="Active organization"
        value={activeOrganizationId}
        disabled={pending}
        onChange={(event) => handleChange(event.target.value)}
        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-950 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200 disabled:bg-slate-50 disabled:text-slate-500"
      >
        {organizations.map((entry) => (
          <option key={entry.id} value={entry.id}>
            {entry.name} ({entry.role})
          </option>
        ))}
      </select>
    </label>
  );
}
