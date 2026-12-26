import {
  EMAIL_VERIFICATION_TTL_SECONDS,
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
}): RenderedEmail {
  const paragraphs = options.paragraphs
    .map((paragraph) => `  <p>${escapeHtml(paragraph)}</p>`)
    .join("\n");
  const url = escapeHtml(options.url);

  return {
    subject: options.heading,
    text: [
      options.heading,
      "",
      ...options.paragraphs,
      "",
      options.url,
      "",
      "If you didn't request this, you can safely ignore this email.",
    ].join("\n"),
    html: [
      '<div style="font-family: system-ui, -apple-system, Segoe UI, sans-serif; line-height: 1.5; color: #0f172a;">',
      `  <h1 style="font-size: 20px; margin: 0 0 16px;">${escapeHtml(options.heading)}</h1>`,
      paragraphs,
      `  <p style="margin: 24px 0;"><a href="${url}" style="display: inline-block; background: #0f172a; color: #ffffff; padding: 10px 16px; border-radius: 8px; text-decoration: none;">${escapeHtml(options.buttonLabel)}</a></p>`,
      `  <p style="font-size: 13px; color: #475569;">Or open this link: <br><span style="word-break: break-all;">${url}</span></p>`,
      '  <p style="font-size: 13px; color: #64748b;">If you didn\'t request this, you can safely ignore this email.</p>',
      "</div>",
    ].join("\n"),
  };
}

export function buildSignupVerificationUrl(
  email: string,
  token: string,
): string {
  const origin = getAppOrigin();
  return `${origin}/verify-email?email=${encodeURIComponent(email)}&token=${encodeURIComponent(token)}`;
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
