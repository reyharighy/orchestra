"use server";

import { AuthValidationError } from "@/lib/auth/credentials";
import { getRequestClientKey } from "@/lib/auth/request-client-key";
import { formatOAuthProviderList } from "@/lib/auth/providers/catalog";
import { requestSignupVerification } from "@/lib/auth/email-verification";
import { formatCount } from "@/lib/pluralize";

export type SignupActionState = {
  status: "idle" | "success" | "error";
  message: string;
  retryAfterSeconds?: number;
};

export async function requestSignupAction(
  _previousState: SignupActionState,
  formData: FormData,
): Promise<SignupActionState> {
  try {
    const clientKey = await getRequestClientKey();
    const nextValue = formData.get("next");
    const result = await requestSignupVerification(formData.get("email"), {
      clientKey,
      next: typeof nextValue === "string" ? nextValue : undefined,
    });

    switch (result.status) {
      case "sent":
        return {
          status: "success",
          message:
            "Check your email for a verification link. It expires in 15 minutes.",
        };
      case "existing_oauth": {
        const providerList = formatOAuthProviderList(result.providers);
        return {
          status: "error",
          message: `This email is already registered with ${providerList}. Use that sign-in option instead.`,
        };
      }
      case "existing_password":
        return {
          status: "error",
          message:
            "An account with this email already exists. Sign in instead.",
        };
      case "rate_limited":
        return {
          status: "error",
          message: `Please wait ${formatCount(result.retryAfterSeconds, "second")} before requesting another verification email.`,
          retryAfterSeconds: result.retryAfterSeconds,
        };
      case "send_failed":
        return {
          status: "error",
          message: "We couldn't send the verification email. Please try again.",
        };
    }
  } catch (error) {
    if (error instanceof AuthValidationError) {
      return { status: "error", message: error.message };
    }
    throw error;
  }
}
