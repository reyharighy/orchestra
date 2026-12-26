import Link from "next/link";

export function BrandMark({ href = "/" }: { href?: string }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2.5 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
    >
      <span
        aria-hidden="true"
        className="flex size-8 items-center justify-center rounded-lg bg-slate-900 text-sm font-semibold text-white shadow-sm"
      >
        P
      </span>
      <span className="text-base font-semibold tracking-tight text-slate-950">
        Podium
      </span>
    </Link>
  );
}
