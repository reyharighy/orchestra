import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type CapsuleBadgeTone =
  "default" | "muted" | "warning" | "success" | "destructive";

const TONE_CLASS: Record<CapsuleBadgeTone, string> = {
  default: "border-primary bg-primary text-primary-foreground",
  muted: "border-border bg-muted text-muted-foreground",
  warning:
    "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  success:
    "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  destructive: "border-destructive/40 bg-destructive/10 text-destructive",
};

type CapsuleBadgeProps = {
  children: ReactNode;
  tone?: CapsuleBadgeTone;
  className?: string;
};

export function CapsuleBadge({
  children,
  tone = "muted",
  className,
}: CapsuleBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-none border px-2 py-0.5 text-[11px] leading-none font-medium whitespace-nowrap",
        TONE_CLASS[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
