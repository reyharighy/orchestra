export type EnvReader = (name: string) => string | undefined;

export type SocialProviderCredentials = {
  clientId: string;
  clientSecret: string;
};

export type SocialProviderAuthConfig = SocialProviderCredentials & {
  prompt: "select_account";
};

export interface SocialProvider {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly clientIdEnv: string;
  readonly clientSecretEnv: string;
  getAuthConfig(env: EnvReader): SocialProviderAuthConfig | null;
}
