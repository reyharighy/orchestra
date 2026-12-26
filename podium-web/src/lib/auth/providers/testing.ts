import {
  buildSocialProviderAuthConfig,
  readProviderCredentials,
} from "./helpers";
import type { EnvReader, SocialProvider } from "./types";

export function createStubSocialProvider(
  overrides: Partial<SocialProvider> & Pick<SocialProvider, "id">,
): SocialProvider {
  const label =
    overrides.label ??
    `${overrides.id.charAt(0).toUpperCase()}${overrides.id.slice(1)}`;
  const clientIdEnv =
    overrides.clientIdEnv ?? `${overrides.id.toUpperCase()}_CLIENT_ID`;
  const clientSecretEnv =
    overrides.clientSecretEnv ?? `${overrides.id.toUpperCase()}_CLIENT_SECRET`;

  return {
    id: overrides.id,
    label,
    description:
      overrides.description ?? `Use your ${label} account to sign in.`,
    clientIdEnv,
    clientSecretEnv,
    getAuthConfig:
      overrides.getAuthConfig ??
      ((env: EnvReader) => {
        const credentials = readProviderCredentials(
          env,
          clientIdEnv,
          clientSecretEnv,
        );
        return credentials
          ? buildSocialProviderAuthConfig(credentials, "select_account")
          : null;
      }),
  };
}
