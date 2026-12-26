import Link from "next/link";

import { BrandMark } from "@/components/brand-mark";
import { SignOutButton } from "@/components/sign-out-button";

function getInitials(name: string, email: string): string {
  const source = name.trim() || email;
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length > 1) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

const navLinkClass = (active: boolean) =>
  `rounded-lg px-2.5 py-1.5 text-sm font-medium transition ${
    active
      ? "bg-slate-900 text-white"
      : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"
  }`;

export function AppHeader({
  user,
  current,
}: {
  user: { name: string; email: string };
  current: "dashboard" | "profile";
}) {
  return (
    <header className="border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex items-center gap-4">
          <BrandMark href="/dashboard" />
          <nav aria-label="Primary" className="flex items-center gap-1">
            <Link
              href="/dashboard"
              aria-current={current === "dashboard" ? "page" : undefined}
              className={navLinkClass(current === "dashboard")}
            >
              Dashboard
            </Link>
            <Link
              href="/profile"
              aria-current={current === "profile" ? "page" : undefined}
              className={navLinkClass(current === "profile")}
            >
              Profile
            </Link>
          </nav>
        </div>

        <div className="flex min-w-0 items-center gap-3">
          <div className="hidden min-w-0 text-right sm:block">
            <p className="truncate text-sm font-medium text-slate-900">
              {user.name}
            </p>
            <p className="truncate text-xs text-slate-500">{user.email}</p>
          </div>
          <span
            aria-hidden="true"
            className="flex size-8 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white"
          >
            {getInitials(user.name, user.email)}
          </span>
          <SignOutButton />
        </div>
      </div>
    </header>
  );
}
