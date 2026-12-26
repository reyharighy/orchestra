import {
  buildSocialProviderAuthConfig,
  readProviderCredentials,
} from "./helpers";
import type { SocialProvider } from "./types";

export const googleProvider: SocialProvider = {
  id: "google",
  label: "Google",
  description: "Use your Google account to sign in.",
  clientIdEnv: "GOOGLE_CLIENT_ID",
  clientSecretEnv: "GOOGLE_CLIENT_SECRET",
  getAuthConfig(env) {
    const credentials = readProviderCredentials(
      env,
      this.clientIdEnv,
      this.clientSecretEnv,
    );
    return credentials
      ? buildSocialProviderAuthConfig(credentials, "select_account")
      : null;
  },
};
