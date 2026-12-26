import type {
  EnvReader,
  SocialProviderAuthConfig,
  SocialProviderCredentials,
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

export function buildAccountChooserConfig(
  credentials: SocialProviderCredentials,
): SocialProviderAuthConfig {
  return {
    clientId: credentials.clientId,
    clientSecret: credentials.clientSecret,
    prompt: "select_account",
  };
}
