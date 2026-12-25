import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { organization } from "better-auth/plugins";

import { getDb } from "@/lib/db";
import * as authSchema from "@/lib/db/auth-schema";

function readEnv(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

function createSocialProviders() {
  const providers: {
    google?: { clientId: string; clientSecret: string };
    github?: { clientId: string; clientSecret: string };
  } = {};

  const googleClientId = readEnv("GOOGLE_CLIENT_ID");
  const googleClientSecret = readEnv("GOOGLE_CLIENT_SECRET");
  if (googleClientId && googleClientSecret) {
    providers.google = {
      clientId: googleClientId,
      clientSecret: googleClientSecret,
    };
  }

  const githubClientId = readEnv("GITHUB_CLIENT_ID");
  const githubClientSecret = readEnv("GITHUB_CLIENT_SECRET");
  if (githubClientId && githubClientSecret) {
    providers.github = {
      clientId: githubClientId,
      clientSecret: githubClientSecret,
    };
  }

  return providers;
}

function createAuth() {
  const socialProviders = createSocialProviders();
  const trustedProviders = Object.keys(socialProviders) as Array<
    "google" | "github"
  >;

  return betterAuth({
    baseURL: readEnv("BETTER_AUTH_URL") ?? "http://localhost:3000",
    ...(readEnv("BETTER_AUTH_SECRET")
      ? { secret: readEnv("BETTER_AUTH_SECRET") }
      : {}),
    database: drizzleAdapter(getDb(), {
      provider: "pg",
      schema: authSchema,
    }),
    account: {
      accountLinking: {
        enabled: true,
        trustedProviders,
      },
    },
    socialProviders,
    plugins: [
      organization({
        teams: { enabled: true },
      }),
      nextCookies(),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;

const globalForAuth = globalThis as unknown as {
  podiumAuth?: Auth;
};

export function getAuth(): Auth {
  globalForAuth.podiumAuth ??= createAuth();
  return globalForAuth.podiumAuth;
}
