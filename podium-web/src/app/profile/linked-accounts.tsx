import { ProviderIcon } from "@/components/provider-icon";
import {
  SOCIAL_PROVIDERS,
  type SocialProviderId,
} from "@/lib/auth/providers/catalog";

import { LinkAccountButton } from "./link-account-button";

type LinkedAccountsProps = {
  providers: string[];
  configuredProviders: Record<SocialProviderId, boolean>;
};

type ProviderRow = {
  id: string;
  label: string;
  description: string;
  known: boolean;
  connected: boolean;
  linkedProviderId?: SocialProviderId;
};

function formatProviderLabel(provider: string): string {
  return provider.charAt(0).toUpperCase() + provider.slice(1);
}

function StatusBadge({ connected }: { connected: boolean }) {
  return (
    <span
      className={
        connected
          ? "inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700"
          : "inline-flex shrink-0 items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600"
      }
    >
      <span
        aria-hidden="true"
        className={
          connected
            ? "size-1.5 rounded-full bg-emerald-500"
            : "size-1.5 rounded-full bg-slate-400"
        }
      />
      {connected ? "Connected" : "Not connected"}
    </span>
  );
}

export function LinkedAccounts({
  providers,
  configuredProviders,
}: LinkedAccountsProps) {
  const knownIds = new Set<string>(SOCIAL_PROVIDERS.map(({ id }) => id));
  const rows: ProviderRow[] = [
    ...SOCIAL_PROVIDERS.map((provider) => ({
      id: provider.id,
      label: provider.label,
      description: provider.description,
      known: true,
      linkedProviderId: provider.id,
      connected: providers.includes(provider.id),
    })),
    ...providers
      .filter((provider) => !knownIds.has(provider))
      .map((provider) => ({
        id: provider,
        label: formatProviderLabel(provider),
        description: "OAuth sign-in",
        known: false,
        connected: true,
      })),
  ];

  return (
    <section
      aria-labelledby="linked-accounts-heading"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
    >
      <h2
        id="linked-accounts-heading"
        className="text-base font-semibold text-slate-950"
      >
        Linked accounts
      </h2>
      <p className="mt-1 text-sm leading-6 text-slate-600">
        OAuth providers connected to this account.
      </p>

      <ul className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-100">
        {rows.map((row) => {
          const canLink =
            !row.connected &&
            row.linkedProviderId !== undefined &&
            configuredProviders[row.linkedProviderId];

          return (
            <li
              key={row.id}
              aria-label={row.label}
              className="flex flex-wrap items-center justify-between gap-3 px-3 py-3"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  aria-hidden="true"
                  className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white"
                >
                  {row.known ? (
                    <ProviderIcon
                      provider={row.id}
                      className={
                        row.id === "google"
                          ? "size-[18px]"
                          : "size-5 text-slate-900"
                      }
                    />
                  ) : (
                    <span className="text-[11px] font-semibold text-slate-600">
                      {row.label.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900">
                    {row.label}
                  </p>
                  <p className="text-xs text-slate-500">{row.description}</p>
                </div>
              </div>
              {row.connected ? (
                <StatusBadge connected />
              ) : (
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <StatusBadge connected={false} />
                  {canLink && row.linkedProviderId ? (
                    <LinkAccountButton
                      provider={row.linkedProviderId}
                      providerLabel={row.label}
                    />
                  ) : null}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <p className="mt-3 text-xs leading-5 text-slate-500">
        Link a Google or GitHub account with the same verified email as your
        Podium account. Linked accounts cannot be removed from this page yet.
      </p>
    </section>
  );
}
