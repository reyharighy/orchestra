import { readEnv } from "@/lib/env";

import { SOCIAL_PROVIDERS, type SocialProviderId } from "./catalog";
import type {
  EnvReader,
  SocialProvider,
  SocialProviderAuthConfig,
} from "./types";

export function createSocialProviderRegistry(
  providers: readonly SocialProvider[],
) {
  return {
    getAuthConfigs(
      env: EnvReader = readEnv,
    ): Record<string, SocialProviderAuthConfig> {
      const configured: Record<string, SocialProviderAuthConfig> = {};
      for (const provider of providers) {
        const config = provider.getAuthConfig(env);
        if (config) configured[provider.id] = config;
      }
      return configured;
    },
    isConfigured(env: EnvReader = readEnv): Record<string, boolean> {
      const configured: Record<string, boolean> = {};
      for (const provider of providers) {
        configured[provider.id] = provider.getAuthConfig(env) !== null;
      }
      return configured;
    },
  };
}

export const socialProviderRegistry =
  createSocialProviderRegistry(SOCIAL_PROVIDERS);

export function getSocialProviderAuthConfigs(
  env: EnvReader = readEnv,
): Record<string, SocialProviderAuthConfig> {
  return socialProviderRegistry.getAuthConfigs(env);
}

export function getConfiguredSocialProviders(
  env: EnvReader = readEnv,
): Record<SocialProviderId, boolean> {
  return socialProviderRegistry.isConfigured(env) as Record<
    SocialProviderId,
    boolean
  >;
}
