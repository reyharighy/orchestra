import nodemailer from "nodemailer";

import { readEnv } from "@/lib/env";

import type { EmailMessage, EmailProvider } from "./types";

type EnvReader = (name: string) => string | undefined;

export function createSmtpEmailProvider(
  env: EnvReader = readEnv,
): EmailProvider {
  return {
    async send(message: EmailMessage): Promise<void> {
      const host = env("SMTP_HOST");
      if (!host) {
        throw new Error("SMTP_HOST is not configured");
      }

      const configuredPort = Number(env("SMTP_PORT") ?? "1025");
      const port =
        Number.isInteger(configuredPort) && configuredPort > 0
          ? configuredPort
          : 1025;
      const secure = (env("SMTP_SECURE") ?? "false").toLowerCase() === "true";
      const user = env("SMTP_USER");
      const password = env("SMTP_PASSWORD");
      const from = env("EMAIL_FROM") ?? "Podium <no-reply@podium.local>";

      const transport = nodemailer.createTransport({
        host,
        port,
        secure,
        ...(user ? { auth: { user, pass: password ?? "" } } : {}),
      });

      await transport.sendMail({
        from,
        to: message.to,
        subject: message.subject,
        text: message.text,
        html: message.html,
      });
    },
  };
}
