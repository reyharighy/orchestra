"use client";

import { Bell } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatDateTimeUtc } from "@/lib/format-date";
import { cn } from "@/lib/utils";

import { dismissNotificationAction } from "./actions";
import { ActionForm } from "./action-form";

export type ShellNotification = {
  id: string;
  message: string;
  createdAt: string;
};

export function NotificationMenu({
  notifications,
  className,
}: {
  notifications: ShellNotification[];
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const label =
    notifications.length > 0
      ? `Notifications (${notifications.length} unread)`
      : "Notifications";

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          aria-label={label}
          className={cn("relative shrink-0", className)}
        >
          <Bell />
          {notifications.length > 0 ? (
            <span
              aria-hidden="true"
              className="absolute -top-1.5 -right-1.5 flex min-w-4 items-center justify-center bg-primary px-1 text-[10px] leading-4 font-medium text-primary-foreground tabular-nums"
            >
              {notifications.length > 9 ? "9+" : notifications.length}
            </span>
          ) : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-80 max-w-[calc(100vw-2rem)] p-0"
      >
        <div className="border-b border-border px-3 py-2">
          <p className="text-[10px] font-medium tracking-[0.16em] text-muted-foreground uppercase">
            Notifications
          </p>
        </div>
        {notifications.length === 0 ? (
          <p className="px-3 py-4 text-sm text-muted-foreground">
            No new notifications.
          </p>
        ) : (
          <ul className="max-h-80 overflow-y-auto">
            {notifications.map((notification) => (
              <li
                key={notification.id}
                className="flex items-start gap-3 border-b border-border px-3 py-3 last:border-b-0"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm leading-5">{notification.message}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatDateTimeUtc(notification.createdAt)}
                  </p>
                </div>
                <ActionForm
                  action={dismissNotificationAction}
                  hiddenFields={{ notificationId: notification.id }}
                  fields={[]}
                  submitLabel="Dismiss"
                  pendingLabel="Dismissing…"
                  submitVariant="ghost"
                  submitSize="xs"
                  className="shrink-0 space-y-0"
                  onSuccess={() => setOpen(false)}
                />
              </li>
            ))}
          </ul>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
