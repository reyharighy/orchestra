import { EMAIL_RESEND_COOLDOWN_SECONDS } from "./credentials";

export const EMAIL_SEND_COOLDOWN_STORAGE_KEY = "podium.email-send-cooldown";
export const EMAIL_SEND_COOLDOWN_CHANGE_EVENT =
  "podium:email-send-cooldown-change";

function readStoredDeadline(now = Date.now()): number | null {
  if (typeof window === "undefined") return null;

  try {
    const raw = window.localStorage.getItem(EMAIL_SEND_COOLDOWN_STORAGE_KEY);
    if (!raw) return null;
    const deadline = Number(raw);
    return Number.isFinite(deadline) && deadline > now ? deadline : null;
  } catch {
    return null;
  }
}

function writeStoredDeadline(deadline: number | null): void {
  if (typeof window === "undefined") return;

  try {
    if (deadline === null) {
      window.localStorage.removeItem(EMAIL_SEND_COOLDOWN_STORAGE_KEY);
    } else {
      window.localStorage.setItem(
        EMAIL_SEND_COOLDOWN_STORAGE_KEY,
        String(deadline),
      );
    }
    window.dispatchEvent(new Event(EMAIL_SEND_COOLDOWN_CHANGE_EVENT));
  } catch {
    // Storage can be unavailable; the server still enforces the cooldown.
  }
}

export function subscribeEmailSendCooldown(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};

  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === EMAIL_SEND_COOLDOWN_STORAGE_KEY) {
      listener();
    }
  };

  window.addEventListener("storage", handleStorage);
  window.addEventListener(EMAIL_SEND_COOLDOWN_CHANGE_EVENT, listener);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(EMAIL_SEND_COOLDOWN_CHANGE_EVENT, listener);
  };
}

export function getEmailSendCooldownDeadline(now = Date.now()): number | null {
  return readStoredDeadline(now);
}

export function startEmailSendCooldown(
  seconds: number = EMAIL_RESEND_COOLDOWN_SECONDS,
  now = Date.now(),
): number | null {
  if (!Number.isFinite(seconds) || seconds <= 0) return null;

  const deadline = now + Math.ceil(seconds) * 1000;
  writeStoredDeadline(deadline);
  return deadline;
}

export function clearEmailSendCooldown(): void {
  writeStoredDeadline(null);
}

export function secondsUntil(deadline: number, now = Date.now()): number {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}
