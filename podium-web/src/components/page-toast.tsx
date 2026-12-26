"use client";

import { useEffect, useRef } from "react";

import { useToast } from "@/components/ui/toast-provider";

export function PageToast({
  kind,
  message,
}: {
  kind: "error" | "success";
  message: string;
}) {
  const toast = useToast();
  const shown = useRef<string | null>(null);

  useEffect(() => {
    const key = `${kind}:${message}`;
    if (shown.current === key) return;
    shown.current = key;

    if (kind === "error") {
      toast.error(message);
    } else {
      toast.success(message);
    }
  }, [kind, message, toast]);

  return null;
}
