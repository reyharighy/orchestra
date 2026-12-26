"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

import { EMAIL_RESEND_COOLDOWN_SECONDS } from "./credentials";
import {
  clearEmailSendCooldown,
  getEmailSendCooldownDeadline,
  secondsUntil,
  startEmailSendCooldown as startStoredEmailSendCooldown,
  subscribeEmailSendCooldown,
} from "./email-send-cooldown";

export function useEmailSendCooldown(
  defaultSeconds: number = EMAIL_RESEND_COOLDOWN_SECONDS,
) {
  const [now, setNow] = useState(() =>
    typeof window === "undefined" ? 0 : Date.now(),
  );
  const deadline = useSyncExternalStore(
    subscribeEmailSendCooldown,
    () => getEmailSendCooldownDeadline(),
    () => null,
  );
  const secondsRemaining = deadline ? secondsUntil(deadline, now) : 0;

  useEffect(() => {
    if (!deadline) return;

    const interval = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= deadline) {
        clearEmailSendCooldown();
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [deadline]);

  const startCooldown = useCallback(
    (seconds?: number) => {
      const nextDeadline = startStoredEmailSendCooldown(
        seconds ?? defaultSeconds,
      );
      if (nextDeadline === null) return;
      setNow(Date.now());
    },
    [defaultSeconds],
  );

  const clearCooldown = useCallback(() => {
    clearEmailSendCooldown();
    setNow(Date.now());
  }, []);

  return {
    active: secondsRemaining > 0,
    secondsRemaining,
    startCooldown,
    clearCooldown,
  };
}
