import { cn } from "@/lib/utils";

type BrandFieldProps = {
  className?: string;
};

function BrandField({ className }: BrandFieldProps) {
  return (
    <div
      className={cn(
        "relative isolate flex min-h-[320px] overflow-hidden bg-[var(--mark-field)] text-white",
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.08)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.08)_1px,transparent_1px)] bg-[size:56px_56px]"
      />
      <div className="relative flex w-full flex-col justify-between gap-10 p-8 sm:p-12">
        <div className="flex items-center justify-between text-[10px] font-medium tracking-[0.16em] text-white/60 uppercase">
          <span>Orchestra</span>
          <span>Control plane</span>
        </div>
        <div className="flex items-center gap-6">
          <span
            aria-hidden="true"
            className="relative flex size-20 shrink-0 items-center justify-center border border-white/35 sm:size-24"
          >
            <span className="absolute inset-3.5 border border-white/20 sm:inset-4" />
            <span className="size-4 rounded-full bg-white" />
          </span>
          <p className="text-4xl font-medium tracking-tight sm:text-5xl">
            Podium
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-4 text-xs text-white/60">
          <span>Organizations</span>
          <span>Workspaces</span>
          <span>Projects</span>
        </div>
      </div>
    </div>
  );
}

export { BrandField };
