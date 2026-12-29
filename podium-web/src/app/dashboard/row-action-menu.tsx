"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowRightLeft,
  ArrowUpRight,
  Ban,
  MoreHorizontal,
  Pencil,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserMinus,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

import { ActionDialog } from "./action-dialog";
import type { ActionFn, ActionFormField } from "./action-form";

export type RowMenuIcon =
  | "open"
  | "edit"
  | "trash"
  | "transfer"
  | "promote"
  | "demote"
  | "remove-user"
  | "revoke";

const ICONS = {
  open: ArrowUpRight,
  edit: Pencil,
  trash: Trash2,
  transfer: ArrowRightLeft,
  promote: ShieldCheck,
  demote: ShieldOff,
  "remove-user": UserMinus,
  revoke: Ban,
} as const;

export type RowMenuLinkAction = {
  kind: "link";
  label: string;
  href: string;
  icon?: RowMenuIcon;
  variant?: "default" | "destructive";
};

export type RowMenuDialogAction = {
  kind: "dialog";
  label: string;
  icon?: RowMenuIcon;
  variant?: "default" | "destructive";
  title: string;
  description?: string;
  action: ActionFn;
  hiddenFields?: Record<string, string>;
  fields?: ActionFormField[];
  submitLabel: string;
  pendingLabel?: string;
  destructive?: boolean;
  afterSuccessHref?: string;
};

export type RowMenuAction = RowMenuLinkAction | RowMenuDialogAction;

export function RowActionMenu({
  label,
  actions,
  className,
}: {
  label: string;
  actions: RowMenuAction[];
  className?: string;
}) {
  const [activeDialog, setActiveDialog] = useState<number | null>(null);

  if (actions.length === 0) return null;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className={cn("shrink-0", className)}
            aria-label={label}
          >
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {actions.map((action, index) => {
            const Icon = action.icon ? ICONS[action.icon] : null;
            if (action.kind === "link") {
              return (
                <DropdownMenuItem
                  key={`${action.kind}-${action.label}-${index}`}
                  asChild
                  variant={action.variant}
                >
                  <Link href={action.href}>
                    {Icon ? <Icon aria-hidden="true" /> : null}
                    {action.label}
                  </Link>
                </DropdownMenuItem>
              );
            }

            return (
              <DropdownMenuItem
                key={`${action.kind}-${action.label}-${index}`}
                variant={action.variant}
                onSelect={() => setActiveDialog(index)}
              >
                {Icon ? <Icon aria-hidden="true" /> : null}
                {action.label}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>

      {actions.map((action, index) => {
        if (action.kind !== "dialog") return null;
        return (
          <ActionDialog
            key={`${action.kind}-${action.label}-${index}`}
            trigger={null}
            open={activeDialog === index}
            onOpenChange={(nextOpen) => {
              if (!nextOpen) setActiveDialog(null);
            }}
            title={action.title}
            description={action.description}
            action={action.action}
            hiddenFields={action.hiddenFields}
            fields={action.fields}
            submitLabel={action.submitLabel}
            pendingLabel={action.pendingLabel}
            destructive={action.destructive}
            afterSuccessHref={action.afterSuccessHref}
          />
        );
      })}
    </>
  );
}
