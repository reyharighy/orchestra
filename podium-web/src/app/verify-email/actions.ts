"use server";

import { completeSignupWithPassword } from "@/lib/auth/email-verification";

export type CompleteSignupActionState =
  { status: "success"; email: string } | { status: "error"; message: string };

export async function completeSignupAction(input: {
  email: string;
  token: string;
  password: string;
  confirmPassword: string;
}): Promise<CompleteSignupActionState> {
  try {
    const result = await completeSignupWithPassword(input);
    if (result.status === "success") {
      return { status: "success", email: result.email };
    }
    return { status: "error", message: result.message };
  } catch (error) {
    console.error("Failed to complete sign-up", error);
    return {
      status: "error",
      message: "We couldn't create your account. Please try again.",
    };
  }
}
