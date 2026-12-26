import { discordProvider } from "./discord";
import { githubProvider } from "./github";
import { googleProvider } from "./google";
import type { SocialProvider } from "./types";

export const SOCIAL_PROVIDERS = [
  googleProvider,
  githubProvider,
  discordProvider,
] as const;

export type SocialProviderId = (typeof SOCIAL_PROVIDERS)[number]["id"];

const providerById = new Map<string, SocialProvider>(
  SOCIAL_PROVIDERS.map((provider) => [provider.id, provider]),
);

export function findSocialProvider(id: string): SocialProvider | undefined {
  return providerById.get(id);
}

export function getSocialProviderLabel(id: string): string {
  return findSocialProvider(id)?.label ?? id;
}

export function formatOAuthProviderList(providers: readonly string[]): string {
  const labels = providers.map(getSocialProviderLabel);
  if (labels.length <= 1) return labels[0] ?? "";
  if (labels.length === 2) return `${labels[0]} or ${labels[1]}`;
  return `${labels.slice(0, -1).join(", ")}, or ${labels.at(-1)}`;
}

export function filterConfiguredProviders(
  configured: Record<SocialProviderId, boolean>,
): SocialProvider[] {
  return SOCIAL_PROVIDERS.filter((provider) => configured[provider.id]);
}
