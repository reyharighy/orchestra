"use client";

import { useEffect, useRef } from "react";

import { useToast } from "@/components/ui/toast-provider";

export function ResetPasswordFeedback({
  reset,
}: {
  reset?: string | string[];
}) {
  const toast = useToast();
  const succeeded = reset === "success";
  const shown = useRef(false);

  useEffect(() => {
    if (!succeeded || shown.current) return;
    shown.current = true;

    toast.success("Password updated. Sign in with your new password.");

    const url = new URL(window.location.href);
    if (url.searchParams.has("reset")) {
      url.searchParams.delete("reset");
      window.history.replaceState(
        null,
        "",
        `${url.pathname}${url.search}${url.hash}`,
      );
    }
  }, [succeeded, toast]);

  return null;
}
