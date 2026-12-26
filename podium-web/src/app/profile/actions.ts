"use server";

import { revalidatePath } from "next/cache";

import { getAuth } from "@/lib/auth";
import {
  AuthValidationError,
  EMAIL_RESEND_COOLDOWN_SECONDS,
} from "@/lib/auth/credentials";
import { getRequestClientKey } from "@/lib/auth/request-client-key";
import {
  releaseEmailSendClientCooldown,
  reserveEmailSendClientCooldown,
} from "@/lib/auth/email-cooldown";
import { getPasswordResetCooldown } from "@/lib/auth/password-reset-tokens";
import {
  completeProfileSetPassword,
  requestProfileSetPassword,
  updateProfileName,
  userHasPassword,
} from "@/lib/auth/profile";
import { getSession } from "@/lib/auth/session";

export type ProfileActionResult = {
  status: "success" | "error";
  message: string;
  retryAfterSeconds?: number;
};

export type SendPasswordResetLinkResult =
  | { status: "sent"; email: string; retryAfterSeconds: number }
  | { status: "error"; message: string; retryAfterSeconds?: number };

async function getVerifiedUserId(): Promise<string | null> {
  const session = await getSession();
  return session?.user.emailVerified ? session.user.id : null;
}

export async function updateProfileNameAction(input: {
  name: string;
}): Promise<ProfileActionResult> {
  const userId = await getVerifiedUserId();
  if (!userId) {
    return {
      status: "error",
      message: "Your session has expired. Please sign in again.",
    };
  }

  try {
    await updateProfileName(userId, input.name);
    revalidatePath("/profile");
    revalidatePath("/dashboard");
    return { status: "success", message: "Profile updated." };
  } catch (error) {
    if (error instanceof AuthValidationError) {
      return { status: "error", message: error.message };
    }
    throw error;
  }
}

export async function requestSetPasswordAction(): Promise<ProfileActionResult> {
  const userId = await getVerifiedUserId();
  if (!userId) {
    return {
      status: "error",
      message: "Your session has expired. Please sign in again.",
    };
  }

  const clientKey = await getRequestClientKey();
  const result = await requestProfileSetPassword(userId, { clientKey });

  switch (result.status) {
    case "sent":
      return {
        status: "success",
        message:
          "Confirmation link sent. Check your email. It expires in 15 minutes.",
        retryAfterSeconds: EMAIL_RESEND_COOLDOWN_SECONDS,
      };
    case "already_set":
      return {
        status: "error",
        message: "Password sign-in is already active for this account.",
      };
    case "not_found":
      return { status: "error", message: "Account not found." };
    case "rate_limited":
      return {
        status: "error",
        message: `Please wait ${result.retryAfterSeconds} seconds before requesting another confirmation email.`,
        retryAfterSeconds: result.retryAfterSeconds,
      };
    case "send_failed":
      return {
        status: "error",
        message: "We couldn't send the confirmation email. Please try again.",
      };
  }
}

export async function sendPasswordResetLinkAction(): Promise<SendPasswordResetLinkResult> {
  const session = await getSession();
  if (!session || !session.user.emailVerified) {
    return {
      status: "error",
      message: "Your session has expired. Please sign in again.",
    };
  }

  const userId = session.user.id;
  if (!(await userHasPassword(userId))) {
    return {
      status: "error",
      message: "Password sign-in is not active for this account.",
    };
  }

  const clientKey = await getRequestClientKey();
  const cooldown = await reserveEmailSendClientCooldown(clientKey);
  if (cooldown.status === "rate_limited") {
    return {
      status: "error",
      message: `Please wait ${cooldown.retryAfterSeconds} seconds before requesting another reset link.`,
      retryAfterSeconds: cooldown.retryAfterSeconds,
    };
  }

  const remaining = await getPasswordResetCooldown(userId);
  if (remaining > 0) {
    await releaseEmailSendClientCooldown(clientKey, cooldown.markerId);
    return {
      status: "error",
      message: `A reset link was already requested. Please wait ${remaining} seconds before sending another.`,
      retryAfterSeconds: remaining,
    };
  }

  try {
    await getAuth().api.requestPasswordReset({
      body: { email: session.user.email },
    });
  } catch (error) {
    console.error("Failed to send password reset email", error);
    await releaseEmailSendClientCooldown(clientKey, cooldown.markerId);
    return {
      status: "error",
      message: "We couldn't send the reset email. Please try again.",
    };
  }

  return {
    status: "sent",
    email: session.user.email,
    retryAfterSeconds: EMAIL_RESEND_COOLDOWN_SECONDS,
  };
}

export async function completeProfileSetPasswordAction(input: {
  token: string;
  password: string;
  confirmPassword: string;
}): Promise<ProfileActionResult> {
  const userId = await getVerifiedUserId();
  if (!userId) {
    return {
      status: "error",
      message: "Your session has expired. Please sign in again.",
    };
  }

  const result = await completeProfileSetPassword({
    userId,
    token: input.token,
    password: input.password,
    confirmPassword: input.confirmPassword,
  });

  if (result.status === "success") {
    revalidatePath("/profile");
    return { status: "success", message: "Password set." };
  }

  return { status: "error", message: result.message };
}
