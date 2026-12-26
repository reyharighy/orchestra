"use server";

import { AuthValidationError } from "@/lib/auth/credentials";
import { getRequestClientKey } from "@/lib/auth/request-client-key";
import { requestPasswordResetForEmail } from "@/lib/auth/password-reset";

export type ForgotPasswordActionResult =
  | { status: "accepted"; retryAfterSeconds: number }
  | { status: "rate_limited"; retryAfterSeconds: number }
  | { status: "error"; message: string };

export async function requestForgotPasswordAction(input: {
  email: string;
}): Promise<ForgotPasswordActionResult> {
  try {
    const clientKey = await getRequestClientKey();
    return await requestPasswordResetForEmail(input.email, { clientKey });
  } catch (error) {
    if (error instanceof AuthValidationError) {
      return { status: "error", message: error.message };
    }
    console.error("Failed to request password reset", error);
    return {
      status: "error",
      message: "We couldn't send the reset link. Please try again.",
    };
  }
}
