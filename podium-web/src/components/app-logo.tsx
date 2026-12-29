import Link from "next/link";

import { cn } from "@/lib/utils";

type AppLogoProps = {
  className?: string;
  href?: string;
  size?: "default" | "sidebar";
};

function AppLogo({ className, href = "/", size = "default" }: AppLogoProps) {
  const isSidebarSize = size === "sidebar";

  return (
    <Link
      href={href}
      className={cn(
        "inline-flex min-w-0 items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        isSidebarSize ? "gap-2" : "gap-3",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "relative flex shrink-0 items-center justify-center overflow-hidden border border-border bg-card text-foreground",
          isSidebarSize ? "size-8 rounded-xl" : "size-10 rounded-2xl",
        )}
      >
        <span
          className={cn(
            "absolute border border-border/80",
            isSidebarSize ? "inset-1.5 rounded-lg" : "inset-1 rounded-xl",
          )}
        />
        <span
          className={cn(
            "rounded-full bg-mark",
            isSidebarSize ? "size-1.5" : "size-2",
          )}
        />
      </span>
      <span className="flex min-w-0 flex-col">
        <span
          className={cn(
            "truncate leading-none font-medium tracking-tight",
            isSidebarSize ? "text-base" : "text-lg",
          )}
        >
          Podium
        </span>
      </span>
    </Link>
  );
}

export { AppLogo };
