import type { ReactNode } from "react";

import { eyebrowClass, figureClass, titleClass } from "@/components/ui/type";
import { cn } from "@/lib/utils";

type CatalogFrameProps = {
  eyebrow: string;
  title: string;
  count?: number;
  figureReady?: boolean;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
};

export function CatalogFrame({
  eyebrow,
  title,
  count,
  figureReady = true,
  description,
  action,
  children,
  className,
}: CatalogFrameProps) {
  const showFigure = count !== undefined;

  return (
    <section className={cn("grid min-w-0 grid-cols-1", className)}>
      <p className={eyebrowClass}>{eyebrow}</p>
      {showFigure ? (
        figureReady ? (
          <p className={cn("mt-3", figureClass)}>{count}</p>
        ) : (
          <div className="mt-3 flex h-12 items-center" aria-hidden="true">
            <div className="workspace-skeleton h-0.5 w-24" />
          </div>
        )
      ) : null}
      <div className="mt-6 flex min-h-11 flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className={titleClass}>{title}</h1>
          {description ? (
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
              {description}
            </p>
          ) : null}
        </div>
        {action}
      </div>
      <div className="mt-6 border-t border-border">{children}</div>
    </section>
  );
}
