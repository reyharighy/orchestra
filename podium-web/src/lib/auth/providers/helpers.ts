import type {
  EnvReader,
  SocialProviderAuthConfig,
  SocialProviderCredentials,
  SocialProviderPrompt,
} from "./types";

export function readProviderCredentials(
  env: EnvReader,
  clientIdEnv: string,
  clientSecretEnv: string,
): SocialProviderCredentials | null {
  const clientId = env(clientIdEnv)?.trim();
  const clientSecret = env(clientSecretEnv)?.trim();
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

export function buildSocialProviderAuthConfig(
  credentials: SocialProviderCredentials,
  prompt?: SocialProviderPrompt,
): SocialProviderAuthConfig {
  return {
    clientId: credentials.clientId,
    clientSecret: credentials.clientSecret,
    ...(prompt ? { prompt } : {}),
  };
}
