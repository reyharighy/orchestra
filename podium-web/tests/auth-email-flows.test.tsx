import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  requestForgotPasswordAction,
  resetPassword,
  completeSignupAction,
  signInEmail,
  headersMock,
  push,
  refresh,
} = vi.hoisted(() => ({
  requestForgotPasswordAction: vi.fn(),
  resetPassword: vi.fn(),
  completeSignupAction: vi.fn(),
  signInEmail: vi.fn(),
  headersMock: vi.fn(),
  push: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("../src/app/forgot-password/actions", () => ({
  requestForgotPasswordAction,
}));
vi.mock("../src/app/verify-email/actions", () => ({
  completeSignupAction,
}));
vi.mock("@/lib/auth-client", () => ({
  authClient: {
    resetPassword,
    signIn: { email: signInEmail },
  },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh }),
}));
vi.mock("next/headers", () => ({
  headers: headersMock,
}));

import { renderWithToast } from "./render-with-toast";
import { ForgotPasswordForm } from "../src/app/forgot-password/forgot-password-form";
import { ResetPasswordForm } from "../src/app/reset-password/reset-password-form";
import { ResetPasswordFeedback } from "../src/app/sign-in-or-create/reset-password-feedback";
import { SetPasswordForm } from "../src/app/verify-email/set-password-form";
import {
  EMAIL_SEND_COOLDOWN_STORAGE_KEY,
  clearEmailSendCooldown,
  getEmailSendCooldownDeadline,
  secondsUntil,
  startEmailSendCooldown,
} from "../src/lib/auth/email-send-cooldown";
import { useEmailSendCooldown } from "../src/lib/auth/use-email-send-cooldown";
import { getRequestClientKey } from "../src/lib/auth/request-client-key";

afterEach(() => {
  vi.useRealTimers();
  window.history.replaceState(null, "", "/");
});

beforeEach(() => {
  window.localStorage.clear();
  headersMock.mockReset();
});

const ALL_CONFIGURED = { google: true, github: true, discord: true };
const NONE_CONFIGURED = { google: false, github: false, discord: false };

function renderForgotForm(
  configuredProviders: Record<
    "google" | "github" | "discord",
    boolean
  > = ALL_CONFIGURED,
) {
  return renderWithToast(
    <ForgotPasswordForm configuredProviders={configuredProviders} />,
  );
}

describe("ForgotPasswordForm", () => {
  beforeEach(() => {
    requestForgotPasswordAction.mockReset();
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("requests a reset, shows a generic toast, and starts the resend cooldown", async () => {
    requestForgotPasswordAction.mockResolvedValue({
      status: "accepted",
      retryAfterSeconds: 60,
    });
    renderForgotForm();

    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "  User@Example.com " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));

    const status = await screen.findByRole("status");
    expect(status).toHaveTextContent(
      "If that email has an account with a password, we've sent a reset link.",
    );
    expect(status.closest("form")).toBeNull();
    expect(requestForgotPasswordAction).toHaveBeenCalledWith({
      email: "user@example.com",
    });
    expect(screen.getByLabelText("Email")).toHaveValue("User@Example.com");
    expect(
      screen.getByRole("button", { name: /Resend in \d+s/ }),
    ).toBeDisabled();
  });

  it("shows the rate limit as a toast and starts the remaining countdown", async () => {
    requestForgotPasswordAction.mockResolvedValue({
      status: "rate_limited",
      retryAfterSeconds: 42,
    });
    renderForgotForm();

    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "missing@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Please wait 42 seconds",
    );
    expect(
      screen.getByRole("button", { name: /Resend in (4[0-2])s/ }),
    ).toBeDisabled();
  });

  it("shows validation errors from the action as a toast", async () => {
    requestForgotPasswordAction.mockResolvedValue({
      status: "error",
      message: "Enter a valid email address.",
    });
    renderForgotForm();

    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "user@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Enter a valid email address.",
    );
    expect(
      screen.getByRole("button", { name: "Send reset link" }),
    ).toBeEnabled();
  });

  it("shows a fallback error toast when the request throws", async () => {
    requestForgotPasswordAction.mockRejectedValue(new Error("network"));
    renderForgotForm();

    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "user@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We couldn't send the reset link. Please try again.",
    );
  });

  it("keeps the form available with social sign-in guidance after submitting", async () => {
    requestForgotPasswordAction.mockResolvedValue({
      status: "accepted",
      retryAfterSeconds: 60,
    });
    renderForgotForm();

    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "user@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));
    await screen.findByRole("status");

    expect(screen.getByLabelText("Email")).toBeEnabled();
    expect(
      screen.getByRole("button", { name: /Resend in \d+s/ }),
    ).toBeDisabled();
    expect(
      screen.getByText(/Created your account with Google, GitHub, or Discord/i),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/sign-in-or-create",
    );
  });

  it("shows only configured providers in the social sign-in guidance", () => {
    renderForgotForm({ google: true, github: false, discord: false });

    expect(
      screen.getByText(
        /Created your account with Google and never set a password/i,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/GitHub|Discord/)).not.toBeInTheDocument();
  });

  it("hides social sign-in guidance when no providers are configured", () => {
    renderForgotForm(NONE_CONFIGURED);

    expect(
      screen.queryByText(/Created your account with/i),
    ).not.toBeInTheDocument();
  });

  it("shows the resend label after the cooldown finishes", async () => {
    vi.useFakeTimers();
    requestForgotPasswordAction.mockResolvedValue({
      status: "accepted",
      retryAfterSeconds: 60,
    });
    renderForgotForm();

    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "user@example.com" },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));
    });

    expect(
      screen.getByRole("button", { name: "Resend in 60s" }),
    ).toBeDisabled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });

    expect(
      screen.getByRole("button", { name: "Resend reset link" }),
    ).toBeEnabled();
  });

  it("keeps the cooldown active when the email is changed", async () => {
    requestForgotPasswordAction.mockResolvedValue({
      status: "accepted",
      retryAfterSeconds: 60,
    });
    renderForgotForm();

    const input = screen.getByLabelText("Email");
    fireEvent.change(input, { target: { value: "first@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));
    await screen.findByRole("status");

    fireEvent.change(input, { target: { value: "second@example.com" } });
    expect(
      screen.getByRole("button", { name: /Resend in \d+s/ }),
    ).toBeDisabled();

    fireEvent.change(input, { target: { value: "first@example.com" } });
    expect(
      screen.getByRole("button", { name: /Resend in \d+s/ }),
    ).toBeDisabled();
  });

  it("restores the client cooldown and ticks it live after remount", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-26T00:00:00Z"));
    startEmailSendCooldown(3);

    renderForgotForm();

    expect(screen.getByRole("button", { name: "Resend in 3s" })).toBeDisabled();

    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(screen.getByRole("button", { name: "Resend in 2s" })).toBeDisabled();
  });
});

const validPassword = "NewPassw0rd!";
const validOtherPassword = "OtherPassw0rd!";

function fillResetPasswords(password: string, confirmPassword = password) {
  fireEvent.change(screen.getByLabelText("New password"), {
    target: { value: password },
  });
  fireEvent.change(screen.getByLabelText("Confirm new password"), {
    target: { value: confirmPassword },
  });
}

function submitResetPassword() {
  fireEvent.click(screen.getByRole("button", { name: "Save new password" }));
}

describe("ResetPasswordForm", () => {
  beforeEach(() => {
    resetPassword.mockReset();
    push.mockReset();
    refresh.mockReset();
  });

  it("resets the password and redirects to sign in", async () => {
    resetPassword.mockResolvedValue({ data: { status: true }, error: null });
    renderWithToast(<ResetPasswordForm token="reset-token" />);

    fillResetPasswords(validPassword);
    submitResetPassword();

    await waitFor(() => {
      expect(resetPassword).toHaveBeenCalledWith({
        newPassword: validPassword,
        token: "reset-token",
      });
    });
    expect(push).toHaveBeenCalledWith("/sign-in-or-create?reset=success");
    expect(refresh).toHaveBeenCalled();
  });

  it("keeps submit disabled until password requirements are met", () => {
    renderWithToast(<ResetPasswordForm token="reset-token" />);

    fillResetPasswords("Password1", "Password1");

    expect(
      screen.getByRole("button", { name: "Save new password" }),
    ).toBeDisabled();
    expect(screen.getByText("Symbol").closest("li")).toHaveAttribute(
      "data-met",
      "false",
    );
    expect(resetPassword).not.toHaveBeenCalled();
  });

  it("disables submit and reports mismatched passwords", () => {
    renderWithToast(<ResetPasswordForm token="reset-token" />);

    fillResetPasswords(validPassword, validOtherPassword);

    expect(screen.getByText("Passwords do not match.")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Save new password" }),
    ).toBeDisabled();
    expect(resetPassword).not.toHaveBeenCalled();
  });

  it("reports an invalid or expired reset token", async () => {
    resetPassword.mockResolvedValue({
      data: null,
      error: { code: "INVALID_TOKEN", message: "Invalid token" },
    });
    renderWithToast(<ResetPasswordForm token="reset-token" />);

    fillResetPasswords(validPassword);
    submitResetPassword();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This reset link is invalid or expired. Request a new one.",
    );
    expect(push).not.toHaveBeenCalled();
  });
});

describe("ResetPasswordFeedback", () => {
  it("shows a success toast and removes only the reset query parameter", () => {
    window.history.replaceState(
      null,
      "",
      "/sign-in-or-create?reset=success&foo=bar",
    );

    renderWithToast(<ResetPasswordFeedback reset="success" />);

    expect(screen.getByRole("status")).toHaveTextContent(
      "Password updated. Sign in with your new password.",
    );
    expect(window.location.pathname).toBe("/sign-in-or-create");
    expect(window.location.search).toBe("?foo=bar");
  });

  it("shows no toast without a reset success flag", () => {
    renderWithToast(<ResetPasswordFeedback />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});

function fillSignupPasswords(password: string, confirmPassword = password) {
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: password },
  });
  fireEvent.change(screen.getByLabelText("Confirm password"), {
    target: { value: confirmPassword },
  });
}

function submitSignupPassword() {
  fireEvent.click(
    screen.getByRole("button", { name: "Set password and continue" }),
  );
}

describe("SetPasswordForm", () => {
  beforeEach(() => {
    window.localStorage.clear();
    completeSignupAction.mockReset();
    signInEmail.mockReset();
    push.mockReset();
    refresh.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
    window.localStorage.clear();
  });

  it("sets the password, signs in, and navigates to the dashboard", async () => {
    completeSignupAction.mockResolvedValue({
      status: "success",
      email: "user@example.com",
    });
    signInEmail.mockResolvedValue({ data: null, error: null });
    renderWithToast(
      <SetPasswordForm email="user@example.com" token="token-123" />,
    );

    fillSignupPasswords(validPassword);
    submitSignupPassword();

    await waitFor(() => {
      expect(completeSignupAction).toHaveBeenCalledWith({
        email: "user@example.com",
        token: "token-123",
        password: validPassword,
        confirmPassword: validPassword,
      });
    });
    await waitFor(() => {
      expect(signInEmail).toHaveBeenCalledWith({
        email: "user@example.com",
        password: validPassword,
        callbackURL: "/dashboard",
      });
    });
    expect(push).toHaveBeenCalledWith("/dashboard");
    expect(refresh).toHaveBeenCalled();
  });

  it("returns to the callback URL after setting a password and signing in", async () => {
    completeSignupAction.mockResolvedValue({
      status: "success",
      email: "user@example.com",
    });
    signInEmail.mockResolvedValue({ data: null, error: null });
    renderWithToast(
      <SetPasswordForm
        email="user@example.com"
        token="token-123"
        callbackURL="/invitations/token-1"
      />,
    );

    fillSignupPasswords(validPassword);
    submitSignupPassword();

    await waitFor(() => {
      expect(signInEmail).toHaveBeenCalledWith({
        email: "user@example.com",
        password: validPassword,
        callbackURL: "/invitations/token-1",
      });
    });
    expect(push).toHaveBeenCalledWith("/invitations/token-1");
  });

  it("disables submit and reports mismatched passwords", () => {
    renderWithToast(
      <SetPasswordForm email="user@example.com" token="token-123" />,
    );

    fillSignupPasswords(validPassword, validOtherPassword);

    expect(screen.getByText("Passwords do not match.")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Set password and continue" }),
    ).toBeDisabled();
    expect(completeSignupAction).not.toHaveBeenCalled();
  });

  it("shows domain errors from the completion action", async () => {
    completeSignupAction.mockResolvedValue({
      status: "error",
      message:
        "This verification link is invalid or has expired. Request a new one.",
    });
    renderWithToast(
      <SetPasswordForm email="user@example.com" token="token-123" />,
    );

    fillSignupPasswords(validPassword);
    submitSignupPassword();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This verification link is invalid or has expired.",
    );
    expect(signInEmail).not.toHaveBeenCalled();
  });

  it("explains when auto sign-in fails after the password is saved", async () => {
    completeSignupAction.mockResolvedValue({
      status: "success",
      email: "user@example.com",
    });
    signInEmail.mockResolvedValue({
      data: null,
      error: { message: "Sign-in failed" },
    });
    renderWithToast(
      <SetPasswordForm email="user@example.com" token="token-123" />,
    );

    fillSignupPasswords(validPassword);
    submitSignupPassword();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Your password was saved, but we couldn't sign you in.",
    );
    expect(push).not.toHaveBeenCalled();
  });

  it("shows a persistent resend countdown instead of the resend link", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-26T00:00:00Z"));
    startEmailSendCooldown(2);

    renderWithToast(
      <SetPasswordForm email="user@example.com" token="token-123" />,
    );

    expect(
      screen.getByText(/request another verification email in/i),
    ).toHaveTextContent("2s");
    expect(
      screen.queryByRole("link", {
        name: "Request another verification email",
      }),
    ).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(
      screen.getByText(/request another verification email in/i),
    ).toHaveTextContent("1s");

    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(
      screen.getByRole("link", {
        name: "Request another verification email",
      }),
    ).toBeInTheDocument();
  });
});

function CooldownProbe() {
  const { active, secondsRemaining, startCooldown, clearCooldown } =
    useEmailSendCooldown();

  return (
    <div>
      <p>{active ? `${secondsRemaining}s` : "idle"}</p>
      <button type="button" onClick={() => startCooldown(3)}>
        Start cooldown
      </button>
      <button type="button" onClick={clearCooldown}>
        Clear cooldown
      </button>
    </div>
  );
}

describe("email send cooldown storage", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("stores one client-level deadline and clears it explicitly", () => {
    const deadline = startEmailSendCooldown(60);
    expect(deadline).not.toBeNull();
    expect(getEmailSendCooldownDeadline()).toBe(deadline);

    clearEmailSendCooldown();
    expect(getEmailSendCooldownDeadline()).toBeNull();
  });

  it("ignores expired deadlines", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-26T00:00:00Z"));

    const deadline = startEmailSendCooldown(2);
    expect(secondsUntil(deadline!)).toBe(2);

    vi.advanceTimersByTime(2_000);

    expect(getEmailSendCooldownDeadline()).toBeNull();
  });
});

describe("useEmailSendCooldown", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("ticks down live and clears the stored deadline when finished", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-26T00:00:00Z"));

    render(<CooldownProbe />);
    expect(screen.getByText("idle")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Start cooldown" }));
    expect(screen.getByText("3s")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(screen.getByText("2s")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(2_000);
    });
    expect(screen.getByText("idle")).toBeInTheDocument();
    expect(
      window.localStorage.getItem(EMAIL_SEND_COOLDOWN_STORAGE_KEY),
    ).toBeNull();
  });

  it("restores an active cooldown after remounting", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-26T00:00:00Z"));

    const first = render(<CooldownProbe />);
    fireEvent.click(screen.getByRole("button", { name: "Start cooldown" }));
    expect(screen.getByText("3s")).toBeInTheDocument();
    first.unmount();

    render(<CooldownProbe />);
    expect(screen.getByText("3s")).toBeInTheDocument();
  });
});

describe("getRequestClientKey", () => {
  beforeEach(() => {
    headersMock.mockReset();
  });

  it("prefers CF-Connecting-IP, then X-Real-IP, then the last X-Forwarded-For hop", async () => {
    headersMock.mockResolvedValueOnce(
      new Headers({
        "cf-connecting-ip": "203.0.113.10",
        "x-real-ip": "203.0.113.11",
        "x-forwarded-for": "203.0.113.12, 203.0.113.13",
      }),
    );
    expect(await getRequestClientKey()).toBe("203.0.113.10");

    headersMock.mockResolvedValueOnce(
      new Headers({
        "x-real-ip": "203.0.113.11",
        "x-forwarded-for": "203.0.113.12, 203.0.113.13",
      }),
    );
    expect(await getRequestClientKey()).toBe("203.0.113.11");

    headersMock.mockResolvedValueOnce(
      new Headers({
        "x-forwarded-for": "203.0.113.12, 203.0.113.13",
      }),
    );
    expect(await getRequestClientKey()).toBe("203.0.113.13");
  });

  it("falls back to local when headers are unavailable", async () => {
    headersMock.mockRejectedValueOnce(new Error("no request context"));
    expect(await getRequestClientKey()).toBe("local");

    headersMock.mockResolvedValueOnce(new Headers());
    expect(await getRequestClientKey()).toBe("local");
  });
});
