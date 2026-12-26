import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { organization } from "better-auth/plugins";

import { getPasswordError } from "@/lib/auth/credentials";
import { getSocialProviderAuthConfigs } from "@/lib/auth/providers/config";
import {
  deletePasswordResetTokensForUser,
  enforceLatestPasswordResetToken,
} from "@/lib/auth/password-reset-tokens";
import { userHasPassword } from "@/lib/auth/profile";
import { PASSWORD_RESET_TTL_SECONDS } from "@/lib/auth/credentials";
import { deletePendingSignupForEmail } from "@/lib/auth/email-verification";
import { getDb } from "@/lib/db";
import * as authSchema from "@/lib/db/auth-schema";
import { sendPasswordResetEmail } from "@/lib/email/service";
import { readEnv } from "@/lib/env";

function createAuth() {
  const socialProviders = getSocialProviderAuthConfigs();
  const trustedProviders = Object.keys(socialProviders);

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
        allowDifferentEmails: false,
      },
    },
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      requireEmailVerification: true,
      resetPasswordTokenExpiresIn: PASSWORD_RESET_TTL_SECONDS,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, token }) => {
        if (!(await userHasPassword(user.id))) {
          await deletePasswordResetTokensForUser(user.id);
          return;
        }

        const isLatestToken = await enforceLatestPasswordResetToken(
          user.id,
          token,
        );
        if (!isLatestToken) return;

        await sendPasswordResetEmail({ to: user.email, token });
      },
    },
    databaseHooks: {
      user: {
        create: {
          after: async (createdUser) => {
            await deletePendingSignupForEmail(createdUser.email);
          },
        },
      },
    },
    socialProviders,
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (
          (ctx.path === "/change-password" || ctx.path === "/reset-password") &&
          typeof ctx.body?.newPassword === "string"
        ) {
          const passwordError = getPasswordError(ctx.body.newPassword);
          if (passwordError) {
            throw new APIError("BAD_REQUEST", { message: passwordError });
          }
        }
      }),
    },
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
