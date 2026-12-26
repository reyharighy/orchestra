import { createSmtpEmailProvider } from "./smtp-provider";
import type { EmailProvider } from "./types";

let emailProviderOverride: EmailProvider | null = null;

export function setEmailProvider(provider: EmailProvider | null): void {
  emailProviderOverride = provider;
}

export function getEmailProvider(): EmailProvider {
  return emailProviderOverride ?? createSmtpEmailProvider();
}
