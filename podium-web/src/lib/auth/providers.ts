export const SOCIAL_PROVIDER_IDS = ["google", "github"] as const;

export type SocialProviderId = (typeof SOCIAL_PROVIDER_IDS)[number];

function hasEnv(name: string): boolean {
  return Boolean(process.env[name]?.trim());
}

export function isSocialProviderConfigured(
  provider: SocialProviderId,
): boolean {
  if (provider === "google") {
    return hasEnv("GOOGLE_CLIENT_ID") && hasEnv("GOOGLE_CLIENT_SECRET");
  }

  return hasEnv("GITHUB_CLIENT_ID") && hasEnv("GITHUB_CLIENT_SECRET");
}

export function getConfiguredSocialProviders(): Record<
  SocialProviderId,
  boolean
> {
  return {
    google: isSocialProviderConfigured("google"),
    github: isSocialProviderConfigured("github"),
  };
}
