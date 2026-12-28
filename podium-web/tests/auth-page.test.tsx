import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithToast } from "./render-with-toast";

const { signInEmail, signInSocial, requestSignupAction, push, refresh } =
  vi.hoisted(() => ({
    signInEmail: vi.fn(),
    signInSocial: vi.fn(),
    requestSignupAction: vi.fn(),
    push: vi.fn(),
    refresh: vi.fn(),
  }));

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    signIn: {
      email: signInEmail,
      social: signInSocial,
    },
  },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh }),
}));

vi.mock("../src/app/sign-in-or-create/sign-up-actions", () => ({
  requestSignupAction,
}));

import { AuthForms } from "../src/app/sign-in-or-create/auth-forms";
import { EmailSignInForm } from "../src/app/sign-in-or-create/email-sign-in-form";
import { SignUpForm } from "../src/app/sign-in-or-create/sign-up-form";
import { SignInButtons } from "../src/app/sign-in-or-create/sign-in-buttons";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("AuthForms", () => {
  beforeEach(() => {
    signInEmail.mockReset();
    signInSocial.mockReset();
    requestSignupAction.mockReset();
    push.mockReset();
    refresh.mockReset();
    window.localStorage.clear();
    window.history.replaceState(null, "", "/sign-in-or-create");
  });

  it("defaults to sign in mode", () => {
    renderWithToast(<AuthForms />);

    expect(screen.getByRole("tab", { name: "Sign in" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("tab", { name: "Create account" })).toHaveAttribute(
      "aria-selected",
      "false",
    );
    expect(
      within(document.getElementById("auth-signin-panel")!).getByRole(
        "button",
        { name: "Sign in", hidden: true },
      ),
    ).toBeInTheDocument();
    expect(
      within(document.getElementById("auth-signup-panel")!).getByRole(
        "button",
        { name: "Send verification link", hidden: true },
      ),
    ).toBeInTheDocument();
    expect(document.getElementById("auth-signup-panel")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    expect(document.getElementById("auth-signin-panel")).toHaveAttribute(
      "aria-hidden",
      "false",
    );
  });

  it("switches tabs without changing the URL", () => {
    window.history.replaceState(null, "", "/sign-in-or-create?reset=success");
    renderWithToast(<AuthForms />);

    fireEvent.click(screen.getByRole("tab", { name: "Create account" }));

    expect(screen.getByRole("tab", { name: "Create account" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(window.location.pathname).toBe("/sign-in-or-create");
    expect(window.location.search).toBe("?reset=success");

    fireEvent.click(screen.getByRole("tab", { name: "Sign in" }));

    expect(screen.getByRole("tab", { name: "Sign in" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(window.location.pathname).toBe("/sign-in-or-create");
    expect(window.location.search).toBe("?reset=success");
  });

  it("slides and fades the panels with spacing between them", () => {
    renderWithToast(<AuthForms />);

    const signInPanel = document.getElementById("auth-signin-panel");
    const signUpPanel = document.getElementById("auth-signup-panel");
    expect(signInPanel?.className).toContain("transition-[translate,opacity]");
    expect(signInPanel?.className).toContain("translate-x-0");
    expect(signInPanel?.className).toContain("opacity-100");
    expect(signUpPanel?.className).toContain(
      "translate-x-[calc(100%_+_1.5rem)]",
    );
    expect(signUpPanel?.className).toContain("opacity-0");

    fireEvent.click(screen.getByRole("tab", { name: "Create account" }));

    expect(signInPanel?.className).toContain(
      "-translate-x-[calc(100%_+_1.5rem)]",
    );
    expect(signInPanel?.className).toContain("opacity-0");
    expect(signUpPanel?.className).toContain("translate-x-0");
    expect(signUpPanel?.className).toContain("opacity-100");
  });

  it("keeps the email input outside the sliding panels and preserves its value across tabs", () => {
    renderWithToast(<AuthForms />);

    const emailInput = screen.getByLabelText("Email");
    expect(document.getElementById("auth-signin-panel")).not.toContainElement(
      emailInput,
    );
    expect(document.getElementById("auth-signup-panel")).not.toContainElement(
      emailInput,
    );

    fireEvent.change(emailInput, {
      target: { value: "user@example.com" },
    });
    fireEvent.click(screen.getByRole("tab", { name: "Create account" }));

    expect(screen.getByLabelText("Email")).toHaveValue("user@example.com");
  });

  it("prefills the invited email and carries the safe return path through sign in and sign up", async () => {
    signInEmail.mockResolvedValue({ data: null, error: null });
    requestSignupAction.mockResolvedValue({
      status: "success",
      message: "Check your email for a verification link.",
    });
    renderWithToast(
      <AuthForms
        initialEmail="invitee@example.com"
        callbackURL="/invitations/token-1"
        next="/invitations/token-1"
      />,
    );

    expect(screen.getByLabelText("Email")).toHaveValue("invitee@example.com");

    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "password123" },
    });
    fireEvent.click(
      within(document.getElementById("auth-signin-panel")!).getByRole(
        "button",
        { name: "Sign in", hidden: true },
      ),
    );

    await waitFor(() => {
      expect(signInEmail).toHaveBeenCalledWith({
        email: "invitee@example.com",
        password: "password123",
        callbackURL: "/invitations/token-1",
      });
    });
    expect(push).toHaveBeenCalledWith("/invitations/token-1");

    fireEvent.click(screen.getByRole("tab", { name: "Create account" }));
    fireEvent.click(
      within(document.getElementById("auth-signup-panel")!).getByRole(
        "button",
        { name: "Send verification link", hidden: true },
      ),
    );

    await waitFor(() => {
      expect(requestSignupAction).toHaveBeenCalledTimes(1);
    });
    const formData = requestSignupAction.mock.calls[0][1] as FormData;
    expect(formData.get("email")).toBe("invitee@example.com");
    expect(formData.get("next")).toBe("/invitations/token-1");
  });
});

function submitPassword(password = "password123") {
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: password },
  });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
}

describe("EmailSignInForm", () => {
  beforeEach(() => {
    signInEmail.mockReset();
    push.mockReset();
    refresh.mockReset();
  });

  it("signs in with normalized email and navigates to the dashboard", async () => {
    signInEmail.mockResolvedValue({ data: null, error: null });
    renderWithToast(<EmailSignInForm email="  User@Example.com " />);

    submitPassword();

    await waitFor(() => {
      expect(signInEmail).toHaveBeenCalledWith({
        email: "user@example.com",
        password: "password123",
        callbackURL: "/dashboard",
      });
    });
    expect(push).toHaveBeenCalledWith("/dashboard");
    expect(refresh).toHaveBeenCalled();
  });

  it("shows a generic invalid credentials message", async () => {
    signInEmail.mockResolvedValue({
      data: null,
      error: { code: "INVALID_EMAIL_OR_PASSWORD", message: "Bad login" },
    });
    renderWithToast(<EmailSignInForm email="user@example.com" />);

    submitPassword();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Invalid email or password.",
    );
    expect(push).not.toHaveBeenCalled();
  });

  it("asks the user to verify an unverified email", async () => {
    signInEmail.mockResolvedValue({
      data: null,
      error: { code: "EMAIL_NOT_VERIFIED", message: "Not verified" },
    });
    renderWithToast(<EmailSignInForm email="user@example.com" />);

    submitPassword();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Verify your email before signing in.",
    );
  });

  it("reports missing email or password without calling the API", async () => {
    renderWithToast(<EmailSignInForm email="" />);

    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "password123" },
    });
    fireEvent.submit(
      screen.getByRole("button", { name: "Sign in" }).closest("form")!,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Enter your email and password.",
    );
    expect(signInEmail).not.toHaveBeenCalled();
  });

  it("shows a fallback message when sign-in throws", async () => {
    signInEmail.mockRejectedValue(new Error("network"));
    renderWithToast(<EmailSignInForm email="user@example.com" />);

    submitPassword();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We couldn't sign you in. Please try again.",
    );
  });

  it("lets the user reveal and hide the password", () => {
    renderWithToast(<EmailSignInForm email="user@example.com" />);
    const input = screen.getByLabelText("Password");
    expect(input).toHaveAttribute("type", "password");

    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(input).toHaveAttribute("type", "text");

    fireEvent.click(screen.getByRole("button", { name: "Hide password" }));
    expect(input).toHaveAttribute("type", "password");
  });
});

const email = "new@example.com";

function renderForm(initialEmail = email) {
  return renderWithToast(<SignUpForm email={initialEmail} />);
}

describe("SignUpForm", () => {
  beforeEach(() => {
    requestSignupAction.mockReset();
    window.localStorage.clear();
  });

  it("submits the email and shows the verification instruction", async () => {
    requestSignupAction.mockResolvedValue({
      status: "success",
      message:
        "Check your email for a verification link. It expires in 15 minutes.",
    });
    renderForm();

    fireEvent.click(
      screen.getByRole("button", { name: "Send verification link" }),
    );

    const status = await screen.findByRole("status");
    expect(status).toHaveTextContent(
      "Check your email for a verification link.",
    );
    expect(status.closest("form")).toBeNull();
    expect(
      screen.getByText(/We'll email you a verification link/i),
    ).toBeInTheDocument();
    expect(requestSignupAction).toHaveBeenCalledTimes(1);
    const formData = requestSignupAction.mock.calls[0][1] as FormData;
    expect(formData.get("email")).toBe(email);
    expect(
      screen.getByRole("button", { name: /Resend in \d+s/ }),
    ).toBeDisabled();
  });

  it("keeps the resend countdown active after refresh or email change", async () => {
    requestSignupAction.mockResolvedValue({
      status: "success",
      message:
        "Check your email for a verification link. It expires in 15 minutes.",
    });
    const first = renderForm("persist@example.com");

    fireEvent.click(
      screen.getByRole("button", { name: "Send verification link" }),
    );
    await screen.findByRole("status");
    expect(
      screen.getByRole("button", { name: /Resend in \d+s/ }),
    ).toBeDisabled();
    first.unmount();

    renderForm("different@example.com");

    expect(
      await screen.findByRole("button", { name: /Resend in \d+s/ }),
    ).toBeDisabled();
  });

  it("shows existing provider guidance without a sign-in link", async () => {
    requestSignupAction.mockResolvedValue({
      status: "error",
      message:
        "This email is already registered with Google. Use that sign-in option instead.",
    });
    renderForm("existing@example.com");

    fireEvent.click(
      screen.getByRole("button", { name: "Send verification link" }),
    );

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("already registered with Google");
    expect(alert.closest("form")).toBeNull();
    expect(alert.closest('[aria-label="Notifications"]')).not.toBeNull();
    expect(
      screen.queryByRole("link", { name: /sign in/i }),
    ).not.toBeInTheDocument();
  });

  it("shows the resend verification label after the cooldown finishes", async () => {
    vi.useFakeTimers();
    requestSignupAction.mockResolvedValue({
      status: "success",
      message:
        "Check your email for a verification link. It expires in 15 minutes.",
    });
    renderForm();

    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: "Send verification link" }),
      );
    });

    expect(
      screen.getByRole("button", { name: "Resend in 60s" }),
    ).toBeDisabled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });

    expect(
      screen.getByRole("button", { name: "Resend verification link" }),
    ).toBeEnabled();
  });

  it("shows validation or rate-limit errors returned by the action", async () => {
    requestSignupAction.mockResolvedValue({
      status: "error",
      message:
        "Please wait 42 seconds before requesting another verification email.",
      retryAfterSeconds: 42,
    });
    renderForm();

    fireEvent.click(
      screen.getByRole("button", { name: "Send verification link" }),
    );

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Please wait 42 seconds",
      );
    });
    expect(
      screen.getByRole("button", { name: /Resend in \d+s/ }),
    ).toBeDisabled();
    expect(
      screen.queryByRole("link", { name: "Go to sign in" }),
    ).not.toBeInTheDocument();
  });
});

describe("SignInButtons", () => {
  beforeEach(() => {
    signInSocial.mockReset();
  });

  it("hides providers without credentials", () => {
    renderWithToast(
      <SignInButtons
        configured={{ google: false, github: false, discord: false }}
      />,
    );

    expect(
      screen.queryByRole("button", { name: /continue with/i }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/not configured/i)).not.toBeInTheDocument();
  });

  it("shows setup guidance in development when no providers are configured", () => {
    vi.stubEnv("NODE_ENV", "development");
    renderWithToast(
      <SignInButtons
        configured={{ google: false, github: false, discord: false }}
      />,
    );

    expect(
      screen.getByText(/Social sign-in is not configured yet/i),
    ).toHaveTextContent(
      "Add client IDs and secrets for Google, GitHub, or Discord to your environment file, then restart the app.",
    );
    expect(
      screen.queryByRole("button", { name: /continue with/i }),
    ).not.toBeInTheDocument();
  });

  it("hides setup guidance in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    renderWithToast(
      <SignInButtons
        configured={{ google: false, github: false, discord: false }}
      />,
    );

    expect(
      screen.queryByText(/Social sign-in is not configured yet/i),
    ).not.toBeInTheDocument();
  });

  it("hides setup guidance when a provider is configured", () => {
    vi.stubEnv("NODE_ENV", "development");
    renderWithToast(
      <SignInButtons
        configured={{ google: true, github: false, discord: false }}
      />,
    );

    expect(
      screen.queryByText(/Social sign-in is not configured yet/i),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /continue with google/i }),
    ).toBeInTheDocument();
  });

  it("starts OAuth for an enabled provider and returns to the dashboard", async () => {
    signInSocial.mockResolvedValue({ data: null, error: null });
    renderWithToast(
      <SignInButtons
        configured={{ google: true, github: false, discord: false }}
      />,
    );

    const googleButton = screen.getByRole("button", {
      name: /continue with google/i,
    });
    expect(googleButton).toBeEnabled();
    expect(
      screen.queryByRole("button", { name: /continue with github/i }),
    ).not.toBeInTheDocument();

    fireEvent.click(googleButton);

    await waitFor(() => {
      expect(signInSocial).toHaveBeenCalledWith({
        provider: "google",
        callbackURL: "/dashboard",
      });
    });
  });

  it("starts Discord OAuth when configured", async () => {
    signInSocial.mockResolvedValue({ data: null, error: null });
    renderWithToast(
      <SignInButtons
        configured={{ google: false, github: false, discord: true }}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: /continue with discord/i }),
    );

    await waitFor(() => {
      expect(signInSocial).toHaveBeenCalledWith({
        provider: "discord",
        callbackURL: "/dashboard",
      });
    });
  });

  it("shows a generic error when sign-in cannot start", async () => {
    signInSocial.mockResolvedValue({
      data: null,
      error: { message: "Provider unavailable" },
    });
    renderWithToast(
      <SignInButtons
        configured={{ google: true, github: true, discord: false }}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: /continue with github/i }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We couldn't start sign-in. Please try again.",
    );
    expect(
      screen.getByRole("button", { name: /continue with github/i }),
    ).toBeEnabled();
  });
});
