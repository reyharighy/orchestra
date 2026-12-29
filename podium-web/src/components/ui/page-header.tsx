import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";

import { eyebrowClass, titleClass } from "@/components/ui/type";
import { cn } from "@/lib/utils";

type PageHeaderProps = {
  back?: { href: string; label: string };
  eyebrow?: string;
  title: string;
  description?: string;
  meta?: ReactNode;
  action?: ReactNode;
  className?: string;
};

export function PageHeader({
  back,
  eyebrow,
  title,
  description,
  meta,
  action,
  className,
}: PageHeaderProps) {
  return (
    <div className={cn("grid min-w-0 gap-4", className)}>
      {back ? (
        <Link
          href={back.href}
          className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <ArrowLeft aria-hidden="true" className="size-3.5" />
          {back.label}
        </Link>
      ) : null}
      <div className="min-w-0">
        {eyebrow ? <p className={eyebrowClass}>{eyebrow}</p> : null}
        <div
          className={cn(
            "flex min-h-11 flex-wrap items-center justify-between gap-x-6 gap-y-3",
            eyebrow ? "mt-3" : null,
          )}
        >
          <h1 className={cn("min-w-0", titleClass)}>{title}</h1>
          {action}
        </div>
        {description ? (
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            {description}
          </p>
        ) : null}
        {meta ? <div className="mt-3">{meta}</div> : null}
      </div>
    </div>
  );
}
