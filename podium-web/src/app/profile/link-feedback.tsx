"use client";

import { useEffect, useRef } from "react";

import { useToast } from "@/components/ui/toast-provider";
import {
  SOCIAL_PROVIDERS,
  getSocialProviderLabel,
} from "@/lib/auth/providers/catalog";

type LinkFeedbackParams = {
  linked?: string | string[];
  error?: string | string[];
};

function firstParam(value: string | string[] | undefined): string {
  return typeof value === "string" ? value : "";
}

function providerLabel(provider: string): string {
  return getSocialProviderLabel(provider);
}

function errorMessage(code: string): string {
  if (code === "email_does_not_match") {
    const names = SOCIAL_PROVIDERS.map((provider) => provider.label).join(
      " or ",
    );
    return `That provider account uses a different email. Link a ${names} account with the same email as your Podium account.`;
  }
  if (code === "account_already_linked_to_different_user") {
    return "That provider account is already linked to another Podium account.";
  }
  if (code === "unable_to_link_account") {
    return "We couldn't link that provider account. Please try again.";
  }
  return "We couldn't link that account. Please try again.";
}

export function getLinkFeedback(
  params: LinkFeedbackParams,
): { kind: "success" | "error"; message: string } | null {
  const linked = firstParam(params.linked);
  if (linked) {
    return {
      kind: "success",
      message: `${providerLabel(linked)} account linked.`,
    };
  }

  const error = firstParam(params.error);
  if (error) {
    return { kind: "error", message: errorMessage(error) };
  }

  return null;
}

export function LinkFeedback(props: LinkFeedbackParams) {
  const toast = useToast();
  const feedback = getLinkFeedback(props);
  const shownFeedback = useRef<string | null>(null);
  const kind = feedback?.kind;
  const message = feedback?.message;

  useEffect(() => {
    if (!kind || !message) return;

    const key = `${kind}:${message}`;
    if (shownFeedback.current === key) return;
    shownFeedback.current = key;

    if (kind === "error") {
      toast.error(message);
    } else {
      toast.success(message);
    }

    const url = new URL(window.location.href);
    if (url.searchParams.has("linked") || url.searchParams.has("error")) {
      url.searchParams.delete("linked");
      url.searchParams.delete("error");
      window.history.replaceState(
        null,
        "",
        `${url.pathname}${url.search}${url.hash}`,
      );
    }
  }, [kind, message, toast]);

  return null;
}
