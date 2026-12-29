import Link from "next/link";

import { AppLogo } from "@/components/app-logo";
import { BrandField } from "@/components/brand-field";
import { Button } from "@/components/ui/button";
import { ModeToggle } from "@/components/ui/mode-toggle";
import { eyebrowClass } from "@/components/ui/type";

const layers = [
  {
    name: "Organization",
    description:
      "Your company or group, with members, roles, and teams of AI agents.",
  },
  {
    name: "Workspace",
    description:
      "A place to group related projects for a team, environment, or area of work.",
  },
  {
    name: "Project",
    description: "Your pipelines, runs, models, datasets, and deployments.",
  },
];

export default function Home() {
  return (
    <div className="flex min-h-svh flex-col bg-background text-foreground">
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border px-4 sm:px-6">
        <AppLogo />
        <div className="flex items-center gap-2">
          <ModeToggle />
          <Button asChild variant="outline" size="sm">
            <Link href="/sign-in-or-create">Sign in</Link>
          </Button>
        </div>
      </header>

      <main className="grid min-h-0 flex-1 lg:grid-cols-2">
        <section className="flex items-center px-6 py-12 sm:px-10 lg:px-16">
          <div className="w-full max-w-xl">
            <p className={eyebrowClass}>Orchestra control plane</p>
            <h1 className="mt-4 text-4xl font-medium tracking-tight text-balance sm:text-5xl">
              Run your ML workflows from one place.
            </h1>
            <p className="mt-5 text-base leading-7 text-muted-foreground">
              Podium is the web app for Orchestra. Organize your work into
              organizations, workspaces, and projects.
            </p>
            <div className="mt-8">
              <Button asChild size="lg">
                <Link href="/sign-in-or-create">Sign in or create account</Link>
              </Button>
            </div>

            <ul className="mt-12 border-t border-border">
              {layers.map((layer, index) => (
                <li key={layer.name} className="border-b border-border py-4">
                  <p className={eyebrowClass}>0{index + 1}</p>
                  <h2 className="mt-1.5 text-base font-medium">{layer.name}</h2>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">
                    {layer.description}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <BrandField className="order-first min-h-[280px] border-b border-border lg:order-last lg:min-h-0 lg:border-b-0 lg:border-l" />
      </main>

      <footer className="flex h-12 shrink-0 items-center justify-between border-t border-border px-4 text-sm text-muted-foreground sm:px-6">
        <p>Podium · Orchestra</p>
        <p>Organizations, workspaces, and projects</p>
      </footer>
    </div>
  );
}
