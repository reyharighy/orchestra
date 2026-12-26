import {
  buildSocialProviderAuthConfig,
  readProviderCredentials,
} from "./helpers";
import type { SocialProvider } from "./types";

export const discordProvider: SocialProvider = {
  id: "discord",
  label: "Discord",
  description: "Use your Discord account to sign in.",
  clientIdEnv: "DISCORD_CLIENT_ID",
  clientSecretEnv: "DISCORD_CLIENT_SECRET",
  getAuthConfig(env) {
    const credentials = readProviderCredentials(
      env,
      this.clientIdEnv,
      this.clientSecretEnv,
    );
    return credentials
      ? buildSocialProviderAuthConfig(credentials, "consent")
      : null;
  },
};
