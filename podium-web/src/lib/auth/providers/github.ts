import { buildAccountChooserConfig, readProviderCredentials } from "./helpers";
import type { SocialProvider } from "./types";

export const githubProvider: SocialProvider = {
  id: "github",
  label: "GitHub",
  description: "GitHub OAuth sign-in",
  clientIdEnv: "GITHUB_CLIENT_ID",
  clientSecretEnv: "GITHUB_CLIENT_SECRET",
  getAuthConfig(env) {
    const credentials = readProviderCredentials(
      env,
      this.clientIdEnv,
      this.clientSecretEnv,
    );
    return credentials ? buildAccountChooserConfig(credentials) : null;
  },
};
