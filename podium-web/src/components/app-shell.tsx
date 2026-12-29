"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, Layers, Menu, Users, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";

import { NotificationMenu } from "@/app/dashboard/notification-menu";
import { OrganizationSwitcher } from "@/app/dashboard/organization-switcher";
import { AppLogo } from "@/components/app-logo";
import { roleLabel } from "@/components/role-badge";
import { SignOutButton } from "@/components/sign-out-button";
import { Button } from "@/components/ui/button";
import { ModeToggle } from "@/components/ui/mode-toggle";
import { eyebrowClass } from "@/components/ui/type";
import type { AppShellData } from "@/lib/auth/shell";
import { cn } from "@/lib/utils";

function ShellLink({
  href,
  active,
  icon,
  children,
  onNavigate,
}: {
  href: string;
  active: boolean;
  icon: ReactNode;
  children: ReactNode;
  onNavigate: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex items-center gap-2 border-l-2 px-3 py-2 text-sm [&_svg]:size-4",
        active
          ? "border-mark bg-muted text-foreground"
          : "border-transparent text-foreground/80 hover:bg-muted",
      )}
    >
      {icon}
      {children}
    </Link>
  );
}

const MOTION_EASE = [0.4, 0, 0.2, 1] as const;

export function AppShell({
  data,
  children,
}: {
  data: AppShellData;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const reduceMotion = useReducedMotion();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  const isWorkspacesActive =
    pathname === "/dashboard" ||
    pathname.startsWith("/dashboard/workspaces") ||
    pathname.startsWith("/dashboard/projects");
  const isTeamsActive =
    pathname === "/dashboard/teams" || pathname.startsWith("/dashboard/teams/");
  const isOrganizationActive = pathname.startsWith("/dashboard/organizations/");
  const closeMenu = () => setOpen(false);

  const sidebar = (
    <div className="flex h-full flex-col gap-4 p-3">
      <div className="flex items-center justify-between gap-2 px-1">
        <AppLogo
          href={data.organizations.length > 0 ? "/dashboard" : "/"}
          size="sidebar"
        />
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="lg:hidden"
          onClick={closeMenu}
          aria-label="Close menu"
        >
          <X />
        </Button>
      </div>

      {data.organizations.length > 0 && data.activeOrganizationId ? (
        <div className="px-1">
          <OrganizationSwitcher
            organizations={data.organizations}
            activeOrganizationId={data.activeOrganizationId}
          />
        </div>
      ) : null}

      <nav
        aria-label="Main"
        className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1"
      >
        <p className={cn("px-3", eyebrowClass)}>Manage</p>
        <ShellLink
          href="/dashboard"
          active={isWorkspacesActive}
          icon={<Layers />}
          onNavigate={closeMenu}
        >
          Workspaces
        </ShellLink>
        {data.canManageTeams ? (
          <ShellLink
            href="/dashboard/teams"
            active={isTeamsActive}
            icon={<Users />}
            onNavigate={closeMenu}
          >
            Teams
          </ShellLink>
        ) : null}
        {data.canManageOrganization && data.activeOrganizationId ? (
          <ShellLink
            href={`/dashboard/organizations/${data.activeOrganizationId}/settings`}
            active={isOrganizationActive}
            icon={<Building2 />}
            onNavigate={closeMenu}
          >
            Organization settings
          </ShellLink>
        ) : null}
      </nav>

      <div className="grid gap-3 border-t border-border pt-3">
        <div className="flex items-center justify-between gap-2">
          <NotificationMenu notifications={data.notifications} />
          <div className="flex items-center gap-1">
            <ModeToggle />
            <SignOutButton iconOnly />
          </div>
        </div>
        <Link
          href="/profile"
          onClick={closeMenu}
          className="min-w-0 rounded-lg px-1 py-1 hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <p className="truncate text-sm font-medium">
            {data.user.name || data.user.email}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {data.user.email}
          </p>
          {data.activeRole ? (
            <p className={cn("mt-1.5", eyebrowClass)}>
              {roleLabel(data.activeRole)}
            </p>
          ) : null}
        </Link>
      </div>
    </div>
  );

  return (
    <div className="flex h-svh overflow-hidden bg-background">
      <aside className="hidden w-[280px] shrink-0 border-r border-border/70 bg-card/40 lg:block">
        {sidebar}
      </aside>
      <AnimatePresence>
        {open ? (
          <motion.button
            key="menu-scrim"
            type="button"
            aria-label="Close menu"
            onClick={() => setOpen(false)}
            initial={{ opacity: reduceMotion ? 1 : 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: reduceMotion ? 1 : 0 }}
            transition={{
              duration: reduceMotion ? 0 : 0.18,
              ease: MOTION_EASE,
            }}
            className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          />
        ) : null}
        {open ? (
          <motion.aside
            key="menu-panel"
            initial={{ x: reduceMotion ? 0 : "-100%" }}
            animate={{ x: 0 }}
            exit={{ x: reduceMotion ? 0 : "-100%" }}
            transition={{
              duration: reduceMotion ? 0 : 0.18,
              ease: MOTION_EASE,
            }}
            className="fixed inset-y-0 left-0 z-50 h-full w-[min(100%,280px)] border-r border-border/70 bg-background lg:hidden"
          >
            {sidebar}
          </motion.aside>
        ) : null}
      </AnimatePresence>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-14 items-center gap-2 border-b border-border/70 px-3 lg:hidden">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
          >
            <Menu />
          </Button>
          <AppLogo
            href={data.organizations.length > 0 ? "/dashboard" : "/"}
            size="sidebar"
          />
        </header>
        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
