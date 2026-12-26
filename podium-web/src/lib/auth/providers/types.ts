export type EnvReader = (name: string) => string | undefined;

export type SocialProviderCredentials = {
  clientId: string;
  clientSecret: string;
};

export type SocialProviderPrompt = "select_account" | "consent" | "none";

export type SocialProviderAuthConfig = SocialProviderCredentials & {
  prompt?: SocialProviderPrompt;
};

export interface SocialProvider {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly clientIdEnv: string;
  readonly clientSecretEnv: string;
  getAuthConfig(env: EnvReader): SocialProviderAuthConfig | null;
}
