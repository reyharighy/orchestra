import {
  EMAIL_VERIFICATION_TTL_SECONDS,
  ORGANIZATION_INVITATION_TTL_SECONDS,
  PASSWORD_RESET_TTL_SECONDS,
  SET_PASSWORD_TTL_SECONDS,
} from "@/lib/auth/credentials";
import { getAppOrigin } from "@/lib/env";

export type RenderedEmail = {
  subject: string;
  text: string;
  html: string;
};

function minutes(seconds: number): number {
  return Math.round(seconds / 60);
}

function hours(seconds: number): number {
  return Math.round(seconds / 3600);
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderEmail(options: {
  heading: string;
  paragraphs: string[];
  url: string;
  buttonLabel: string;
  footer?: string;
}): RenderedEmail {
  const paragraphs = options.paragraphs
    .map((paragraph) => `  <p>${escapeHtml(paragraph)}</p>`)
    .join("\n");
  const url = escapeHtml(options.url);
  const footer =
    options.footer ??
    "If you didn't request this, you can safely ignore this email.";

  return {
    subject: options.heading,
    text: [
      options.heading,
      "",
      ...options.paragraphs,
      "",
      options.url,
      "",
      footer,
    ].join("\n"),
    html: [
      '<div style="font-family: system-ui, -apple-system, Segoe UI, sans-serif; line-height: 1.5; color: #0f172a;">',
      `  <h1 style="font-size: 20px; margin: 0 0 16px;">${escapeHtml(options.heading)}</h1>`,
      paragraphs,
      `  <p style="margin: 24px 0;"><a href="${url}" style="display: inline-block; background: #0f172a; color: #ffffff; padding: 10px 16px; border-radius: 8px; text-decoration: none;">${escapeHtml(options.buttonLabel)}</a></p>`,
      `  <p style="font-size: 13px; color: #475569;">Or open this link: <br><span style="word-break: break-all;">${url}</span></p>`,
      `  <p style="font-size: 13px; color: #64748b;">${escapeHtml(footer)}</p>`,
      "</div>",
    ].join("\n"),
  };
}

export function buildSignupVerificationUrl(
  email: string,
  token: string,
  next?: string,
): string {
  const origin = getAppOrigin();
  const base = `${origin}/verify-email?email=${encodeURIComponent(email)}&token=${encodeURIComponent(token)}`;
  return next ? `${base}&next=${encodeURIComponent(next)}` : base;
}

export function renderSignupVerificationEmail(url: string): RenderedEmail {
  return renderEmail({
    heading: "Verify your email for Podium",
    paragraphs: [
      "Confirm this email address to continue creating your Podium account.",
      `This link expires in ${minutes(EMAIL_VERIFICATION_TTL_SECONDS)} minutes.`,
    ],
    url,
    buttonLabel: "Verify email and set password",
  });
}

export function renderProfileSetPasswordEmail(url: string): RenderedEmail {
  return renderEmail({
    heading: "Set a password for your Podium account",
    paragraphs: [
      "We received a request to add a password to your Podium account.",
      `Confirm your email to continue. This link expires in ${minutes(SET_PASSWORD_TTL_SECONDS)} minutes.`,
    ],
    url,
    buttonLabel: "Set password",
  });
}

export function renderPasswordResetEmail(url: string): RenderedEmail {
  return renderEmail({
    heading: "Reset your Podium password",
    paragraphs: [
      "We received a request to reset your Podium password.",
      `This link expires in ${minutes(PASSWORD_RESET_TTL_SECONDS)} minutes.`,
    ],
    url,
    buttonLabel: "Reset password",
  });
}

export function renderOrganizationInvitationEmail(input: {
  url: string;
  organizationName: string;
  inviterName: string;
}): RenderedEmail {
  return renderEmail({
    heading: `Join ${input.organizationName} on Podium`,
    paragraphs: [
      `${input.inviterName} invited you to join "${input.organizationName}" on Podium.`,
      "Open the invitation page to view the invitation and accept it.",
      `This invitation expires in ${hours(ORGANIZATION_INVITATION_TTL_SECONDS)} hours.`,
    ],
    url: input.url,
    buttonLabel: "View invitation",
    footer:
      "If you weren't expecting this invitation, you can safely ignore this email.",
  });
}
