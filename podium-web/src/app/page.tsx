import Link from "next/link";

import { BrandMark } from "@/components/brand-mark";

const layers = [
  {
    name: "Organization",
    description:
      "Your top-level tenant: members, teams, roles, and future billing and audit settings.",
  },
  {
    name: "Workspace",
    description:
      "A collaboration boundary for a team or environment that groups related projects.",
  },
  {
    name: "Project",
    description:
      "Where pipelines, runs, models, datasets, and deployments will live.",
  },
];

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-950">
      <header className="mx-auto flex min-h-[76px] w-full max-w-5xl items-center justify-between px-4 py-5 sm:px-6 lg:px-8">
        <BrandMark />
        <Link
          href="/sign-in-or-create"
          className="rounded-full bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
        >
          Sign in or create account
        </Link>
      </header>

      <main className="flex-1">
        <section className="mx-auto w-full max-w-5xl px-4 pb-16 pt-8 sm:px-6 sm:pt-16 lg:px-8">
          <div className="max-w-2xl">
            <p className="inline-flex items-center rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600 shadow-sm">
              Orchestra control plane
            </p>
            <h1 className="mt-5 text-4xl font-semibold tracking-tight text-slate-950 sm:text-5xl">
              Run your ML workflows from one podium.
            </h1>
            <p className="mt-4 text-base leading-7 text-slate-600 sm:text-lg">
              Podium is the web control plane for Orchestra. Organize work from
              organization to workspace to project, then orchestrate the
              pipelines and models inside it.
            </p>
          </div>

          <div className="mt-14 grid gap-4 sm:grid-cols-3">
            {layers.map((layer, index) => (
              <div
                key={layer.name}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <span className="text-xs font-semibold text-slate-400">
                  0{index + 1}
                </span>
                <h2 className="mt-2 text-base font-semibold text-slate-950">
                  {layer.name}
                </h2>
                <p className="mt-1.5 text-sm leading-6 text-slate-600">
                  {layer.description}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-1 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <span>Podium · Orchestra</span>
          <span>Organization → Workspace → Project</span>
        </div>
      </footer>
    </div>
  );
}
