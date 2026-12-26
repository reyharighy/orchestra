import { getAuth } from "@/lib/auth";
import {
  EMAIL_RESEND_COOLDOWN_SECONDS,
  validateEmail,
} from "@/lib/auth/credentials";
import {
  releaseEmailSendClientCooldown,
  reserveEmailSendClientCooldown,
} from "@/lib/auth/email-cooldown";

export type RequestPasswordResetResult =
  | { status: "accepted"; retryAfterSeconds: number }
  | { status: "rate_limited"; retryAfterSeconds: number };

export async function requestPasswordResetForEmail(
  rawEmail: unknown,
  options: { clientKey?: string } = {},
): Promise<RequestPasswordResetResult> {
  const email = validateEmail(rawEmail);
  let cooldownReservation: { markerId: string } | null = null;

  if (options.clientKey) {
    const cooldown = await reserveEmailSendClientCooldown(options.clientKey);
    if (cooldown.status === "rate_limited") {
      return {
        status: "rate_limited",
        retryAfterSeconds: cooldown.retryAfterSeconds,
      };
    }
    cooldownReservation = { markerId: cooldown.markerId };
  }

  try {
    await getAuth().api.requestPasswordReset({
      body: { email },
    });
  } catch (error) {
    if (options.clientKey && cooldownReservation) {
      await releaseEmailSendClientCooldown(
        options.clientKey,
        cooldownReservation.markerId,
      );
    }
    throw error;
  }

  return {
    status: "accepted",
    retryAfterSeconds: EMAIL_RESEND_COOLDOWN_SECONDS,
  };
}
