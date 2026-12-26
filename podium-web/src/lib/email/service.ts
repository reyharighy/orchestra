import { getAppOrigin } from "@/lib/env";

import { getEmailProvider } from "./provider";
import {
  buildSignupVerificationUrl,
  renderPasswordResetEmail,
  renderProfileSetPasswordEmail,
  renderSignupVerificationEmail,
} from "./templates";

export async function sendSignupVerificationEmail(input: {
  to: string;
  token: string;
}): Promise<void> {
  const url = buildSignupVerificationUrl(input.to, input.token);
  await getEmailProvider().send({
    to: input.to,
    ...renderSignupVerificationEmail(url),
  });
}

export async function sendProfileSetPasswordEmail(input: {
  to: string;
  token: string;
}): Promise<void> {
  const url = `${getAppOrigin()}/profile/set-password?token=${encodeURIComponent(input.token)}`;
  await getEmailProvider().send({
    to: input.to,
    ...renderProfileSetPasswordEmail(url),
  });
}

export async function sendPasswordResetEmail(input: {
  to: string;
  token: string;
}): Promise<void> {
  const url = `${getAppOrigin()}/reset-password?token=${encodeURIComponent(input.token)}`;
  await getEmailProvider().send({
    to: input.to,
    ...renderPasswordResetEmail(url),
  });
}
