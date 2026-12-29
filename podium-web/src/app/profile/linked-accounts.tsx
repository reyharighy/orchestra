import { CapsuleBadge } from "@/components/ui/capsule-badge";
import { Section } from "@/components/ui/section";
import { ProviderIcon } from "@/components/provider-icon";
import {
  SOCIAL_PROVIDERS,
  filterConfiguredProviders,
  formatOAuthProviderList,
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
    <CapsuleBadge tone={connected ? "success" : "muted"}>
      {connected ? "Linked" : "Not linked"}
    </CapsuleBadge>
  );
}

export function LinkedAccounts({
  providers,
  configuredProviders,
}: LinkedAccountsProps) {
  const configuredProviderList = formatOAuthProviderList(
    filterConfiguredProviders(configuredProviders).map(
      (provider) => provider.id,
    ),
  );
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
        description: "Linked account",
        known: false,
        connected: true,
      })),
  ];

  return (
    <Section
      id="linked-accounts"
      title="Linked accounts"
      description="Sign-in accounts linked to your Podium account."
    >
      <ul>
        {rows.map((row) => {
          const canLink =
            !row.connected &&
            row.linkedProviderId !== undefined &&
            configuredProviders[row.linkedProviderId];

          return (
            <li
              key={row.id}
              aria-label={row.label}
              className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-1 py-4"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  aria-hidden="true"
                  className="flex size-8 shrink-0 items-center justify-center border border-border bg-background"
                >
                  {row.known ? (
                    <ProviderIcon provider={row.id} />
                  ) : (
                    <span className="text-[11px] font-semibold text-muted-foreground">
                      {row.label.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium">{row.label}</p>
                  <p className="text-xs text-muted-foreground">
                    {row.description}
                  </p>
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

      {configuredProviderList ? (
        <p className="mt-3 text-xs leading-5 text-muted-foreground">
          Link a {configuredProviderList} account with the same email as your
          Podium account.
        </p>
      ) : null}
    </Section>
  );
}
