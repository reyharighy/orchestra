import { getAppOrigin } from "@/lib/env";

import { getEmailProvider } from "./provider";
import {
  buildSignupVerificationUrl,
  renderOrganizationInvitationEmail,
  renderPasswordResetEmail,
  renderProfileSetPasswordEmail,
  renderSignupVerificationEmail,
} from "./templates";

export async function sendSignupVerificationEmail(input: {
  to: string;
  token: string;
  next?: string;
}): Promise<void> {
  const url = buildSignupVerificationUrl(input.to, input.token, input.next);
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

export async function sendOrganizationInvitationEmail(input: {
  to: string;
  organizationName: string;
  inviterName: string;
  token: string;
}): Promise<void> {
  const url = `${getAppOrigin()}/invitations/${encodeURIComponent(input.token)}`;
  await getEmailProvider().send({
    to: input.to,
    ...renderOrganizationInvitationEmail({
      url,
      organizationName: input.organizationName,
      inviterName: input.inviterName,
    }),
  });
}
