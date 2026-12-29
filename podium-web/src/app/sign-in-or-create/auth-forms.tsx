"use client";

import { useRef, useState, type KeyboardEvent } from "react";

import { textFieldClass } from "@/components/ui/type";
import { cn } from "@/lib/utils";

import { EmailSignInForm } from "./email-sign-in-form";
import { SignUpForm } from "./sign-up-form";

export type AuthMode = "signin" | "signup";

export function AuthForms({
  initialEmail = "",
  callbackURL = "/dashboard",
  next,
}: {
  initialEmail?: string;
  callbackURL?: string;
  next?: string;
} = {}) {
  const [mode, setMode] = useState<AuthMode>("signin");
  const [email, setEmail] = useState(initialEmail);
  const signInFormRef = useRef<HTMLFormElement>(null);
  const signUpFormRef = useRef<HTMLFormElement>(null);

  function handleEmailKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const form =
      mode === "signin" ? signInFormRef.current : signUpFormRef.current;
    form?.querySelector<HTMLButtonElement>('button[type="submit"]')?.click();
  }

  const tabBaseClass =
    "rounded-lg px-3 py-2 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";
  const activeTabClass = "bg-primary text-primary-foreground";
  const inactiveTabClass =
    "text-muted-foreground hover:bg-muted hover:text-foreground";
  const panelTransitionClass =
    "col-start-1 row-start-1 w-full transition-[translate,opacity] duration-300 ease-out motion-reduce:transition-none";

  return (
    <div>
      <div
        role="tablist"
        aria-label="Sign in or create account"
        className="grid grid-cols-2 gap-1 border border-border p-1"
      >
        <button
          type="button"
          role="tab"
          id="auth-signin-tab"
          aria-selected={mode === "signin"}
          aria-controls="auth-signin-panel"
          tabIndex={mode === "signin" ? 0 : -1}
          onClick={() => setMode("signin")}
          className={cn(
            tabBaseClass,
            mode === "signin" ? activeTabClass : inactiveTabClass,
          )}
        >
          Sign in
        </button>
        <button
          type="button"
          role="tab"
          id="auth-signup-tab"
          aria-selected={mode === "signup"}
          aria-controls="auth-signup-panel"
          tabIndex={mode === "signup" ? 0 : -1}
          onClick={() => setMode("signup")}
          className={cn(
            tabBaseClass,
            mode === "signup" ? activeTabClass : inactiveTabClass,
          )}
        >
          Create account
        </button>
      </div>

      <div className="mt-5">
        <label htmlFor="auth-email" className="block text-sm text-foreground">
          Email
        </label>
        <input
          id="auth-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          maxLength={254}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          onKeyDown={handleEmailKeyDown}
          className={cn(textFieldClass, "mt-1.5")}
          placeholder="you@example.com"
        />
      </div>

      <div className="mt-5 grid overflow-hidden">
        <div
          id="auth-signin-panel"
          role="tabpanel"
          aria-labelledby="auth-signin-tab"
          aria-hidden={mode !== "signin"}
          inert={mode !== "signin"}
          className={`${panelTransitionClass} ${
            mode === "signin"
              ? "translate-x-0 opacity-100"
              : "-translate-x-[calc(100%_+_1.5rem)] opacity-0"
          }`}
        >
          <EmailSignInForm
            email={email}
            formRef={signInFormRef}
            callbackURL={callbackURL}
          />
        </div>
        <div
          id="auth-signup-panel"
          role="tabpanel"
          aria-labelledby="auth-signup-tab"
          aria-hidden={mode !== "signup"}
          inert={mode !== "signup"}
          className={`${panelTransitionClass} ${
            mode === "signup"
              ? "translate-x-0 opacity-100"
              : "translate-x-[calc(100%_+_1.5rem)] opacity-0"
          }`}
        >
          <SignUpForm email={email} formRef={signUpFormRef} next={next} />
        </div>
      </div>
    </div>
  );
}
