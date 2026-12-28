import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithToast } from "./render-with-toast";

const {
  updateProfileNameAction,
  requestSetPasswordAction,
  completeProfileSetPasswordAction,
  sendPasswordResetLinkAction,
  changePassword,
  linkSocial,
  push,
  refresh,
} = vi.hoisted(() => ({
  updateProfileNameAction: vi.fn(),
  requestSetPasswordAction: vi.fn(),
  completeProfileSetPasswordAction: vi.fn(),
  sendPasswordResetLinkAction: vi.fn(),
  changePassword: vi.fn(),
  linkSocial: vi.fn(),
  push: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("../src/app/profile/actions", () => ({
  updateProfileNameAction,
  requestSetPasswordAction,
  completeProfileSetPasswordAction,
  sendPasswordResetLinkAction,
}));
vi.mock("@/lib/auth-client", () => ({
  authClient: { changePassword, linkSocial },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh }),
}));

import { ChangePasswordForm } from "../src/app/profile/change-password-form";
import { LinkAccountButton } from "../src/app/profile/link-account-button";
import {
  LinkFeedback,
  getLinkFeedback,
} from "../src/app/profile/link-feedback";
import { LinkedAccounts } from "../src/app/profile/linked-accounts";
import { PasswordResetDialog } from "../src/app/profile/password-reset-dialog";
import { ProfileNameForm } from "../src/app/profile/profile-name-form";
import { ProfileSetPasswordForm } from "../src/app/profile/set-password/profile-set-password-form";
import { SetPasswordSection } from "../src/app/profile/set-password-section";
import { startEmailSendCooldown } from "../src/lib/auth/email-send-cooldown";

beforeEach(() => {
  for (const mock of [
    updateProfileNameAction,
    requestSetPasswordAction,
    completeProfileSetPasswordAction,
    sendPasswordResetLinkAction,
    changePassword,
    linkSocial,
    push,
    refresh,
  ]) {
    mock.mockReset();
  }
  window.localStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
  window.history.replaceState(null, "", "/");
});

describe("ProfileNameForm", () => {
  beforeEach(() => {
    updateProfileNameAction.mockReset();
    refresh.mockReset();
  });

  it("saves the display name and refreshes the page", async () => {
    updateProfileNameAction.mockResolvedValue({
      status: "success",
      message: "Profile updated.",
    });
    renderWithToast(<ProfileNameForm currentName="Old Name" />);

    fireEvent.change(screen.getByLabelText("Display name"), {
      target: { value: "New Name" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save name" }));

    await waitFor(() => {
      expect(updateProfileNameAction).toHaveBeenCalledWith({
        name: "New Name",
      });
    });
    const status = await screen.findByRole("status");
    expect(status).toHaveTextContent("Profile updated.");
    expect(status.closest("form")).toBeNull();
    expect(status.closest('[aria-label="Notifications"]')).not.toBeNull();
    expect(refresh).toHaveBeenCalled();
  });

  it("shows validation errors", async () => {
    updateProfileNameAction.mockResolvedValue({
      status: "error",
      message: "Display name is required.",
    });
    renderWithToast(<ProfileNameForm currentName="Old Name" />);

    fireEvent.change(screen.getByLabelText("Display name"), {
      target: { value: "   " },
    });
    fireEvent.submit(
      screen.getByRole("button", { name: "Save name" }).closest("form")!,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Display name is required.",
    );
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe("SetPasswordSection", () => {
  beforeEach(() => {
    requestSetPasswordAction.mockReset();
    window.localStorage.clear();
  });

  it("requests a confirmation link, shows success, and starts the shared countdown", async () => {
    requestSetPasswordAction.mockResolvedValue({
      status: "success",
      message:
        "We sent a confirmation link to your email. It expires in 15 minutes.",
      retryAfterSeconds: 60,
    });
    renderWithToast(<SetPasswordSection />);

    fireEvent.click(screen.getByRole("button", { name: "Set password" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "We sent a confirmation link to your email.",
    );
    expect(requestSetPasswordAction).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole("button", { name: /Resend in \d+s/ }),
    ).toBeDisabled();
  });

  it("shows cooldown errors and uses the returned remaining time", async () => {
    requestSetPasswordAction.mockResolvedValue({
      status: "error",
      message:
        "Please wait 30 seconds before requesting another confirmation email.",
      retryAfterSeconds: 30,
    });
    renderWithToast(<SetPasswordSection />);

    fireEvent.click(screen.getByRole("button", { name: "Set password" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Please wait 30 seconds",
    );
    expect(
      screen.getByRole("button", { name: /Resend in (30|29)s/ }),
    ).toBeDisabled();
  });

  it("reflects an active shared cooldown from other link actions", () => {
    startEmailSendCooldown(20);
    renderWithToast(<SetPasswordSection />);

    expect(
      screen.getByRole("button", { name: "Resend in 20s" }),
    ).toBeDisabled();
  });
});

const validNewPassword = "NewPassw0rd!";
const validCurrentPassword = "OldPassw0rd!";
const validOtherPassword = "OtherPassw0rd!";

describe("ProfileSetPasswordForm", () => {
  beforeEach(() => {
    completeProfileSetPasswordAction.mockReset();
    push.mockReset();
    refresh.mockReset();
  });

  function fillPasswords(password: string, confirmPassword = password) {
    fireEvent.change(screen.getByLabelText("New password"), {
      target: { value: password },
    });
    fireEvent.change(screen.getByLabelText("Confirm new password"), {
      target: { value: confirmPassword },
    });
  }

  it("sets the password and returns to the profile", async () => {
    completeProfileSetPasswordAction.mockResolvedValue({
      status: "success",
      message:
        "Password saved. You can now sign in with your email and password.",
    });
    renderWithToast(<ProfileSetPasswordForm token="profile-token" />);

    fillPasswords(validNewPassword);
    fireEvent.click(screen.getByRole("button", { name: "Set password" }));

    await waitFor(() => {
      expect(completeProfileSetPasswordAction).toHaveBeenCalledWith({
        token: "profile-token",
        password: validNewPassword,
        confirmPassword: validNewPassword,
      });
    });
    expect(push).toHaveBeenCalledWith("/profile");
    expect(refresh).toHaveBeenCalled();
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Password saved. You can now sign in with your email and password.",
    );
  });

  it("tracks requirements and enables submit only when valid and confirmed", () => {
    renderWithToast(<ProfileSetPasswordForm token="profile-token" />);
    const submit = screen.getByRole("button", { name: "Set password" });
    const requirements = screen.getByRole("list", {
      name: "Password requirements",
    });
    const requirement = (label: string) =>
      within(requirements).getByText(label).closest("li");

    expect(submit).toBeDisabled();
    expect(requirement("8–128 characters")).toHaveAttribute(
      "data-met",
      "false",
    );
    expect(requirement("Uppercase letter")).toHaveAttribute(
      "data-met",
      "false",
    );
    expect(requirement("Number")).toHaveAttribute("data-met", "false");
    expect(requirement("Symbol")).toHaveAttribute("data-met", "false");

    const newPassword = screen.getByLabelText("New password");
    const confirmPassword = screen.getByLabelText("Confirm new password");

    fireEvent.change(newPassword, { target: { value: "Passw0rd" } });

    expect(requirement("8–128 characters")).toHaveAttribute("data-met", "true");
    expect(requirement("Uppercase letter")).toHaveAttribute("data-met", "true");
    expect(requirement("Number")).toHaveAttribute("data-met", "true");
    expect(requirement("Symbol")).toHaveAttribute("data-met", "false");
    expect(submit).toBeDisabled();

    fireEvent.change(newPassword, { target: { value: "Passw0rd!" } });
    expect(requirement("Symbol")).toHaveAttribute("data-met", "true");
    expect(submit).toBeDisabled();

    fireEvent.change(confirmPassword, { target: { value: "Passw0rd!" } });
    expect(screen.getByText("Passwords match.")).toBeInTheDocument();
    expect(submit).toBeEnabled();
  });

  it("disables submit and reports mismatched passwords", () => {
    renderWithToast(<ProfileSetPasswordForm token="profile-token" />);

    fillPasswords(validNewPassword, validOtherPassword);

    expect(screen.getByText("Passwords do not match.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Set password" })).toBeDisabled();
    expect(completeProfileSetPasswordAction).not.toHaveBeenCalled();
  });

  it("shows invalid-or-expired link errors", async () => {
    completeProfileSetPasswordAction.mockResolvedValue({
      status: "error",
      message:
        "This confirmation link is invalid or has expired. Request a new one from your profile.",
    });
    renderWithToast(<ProfileSetPasswordForm token="profile-token" />);

    fillPasswords(validNewPassword);
    fireEvent.click(screen.getByRole("button", { name: "Set password" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This confirmation link is invalid or has expired.",
    );
    expect(push).not.toHaveBeenCalled();
  });
});

function fillChangePasswords(
  currentPassword: string,
  newPassword: string,
  confirmPassword = newPassword,
) {
  fireEvent.change(screen.getByLabelText("Current password"), {
    target: { value: currentPassword },
  });
  fireEvent.change(screen.getByLabelText("New password"), {
    target: { value: newPassword },
  });
  fireEvent.change(screen.getByLabelText("Confirm new password"), {
    target: { value: confirmPassword },
  });
}

function submitChangePassword() {
  fireEvent.click(screen.getByRole("button", { name: "Change password" }));
}

describe("ChangePasswordForm", () => {
  beforeEach(() => {
    changePassword.mockReset();
    refresh.mockReset();
    sendPasswordResetLinkAction.mockReset();
  });

  it("toggles visibility for each password field independently", () => {
    renderWithToast(<ChangePasswordForm email="user@example.com" />);
    const currentPassword = screen.getByLabelText("Current password");
    const newPassword = screen.getByLabelText("New password");
    const confirmPassword = screen.getByLabelText("Confirm new password");

    fireEvent.click(screen.getByRole("button", { name: "Show new password" }));

    expect(newPassword).toHaveAttribute("type", "text");
    expect(currentPassword).toHaveAttribute("type", "password");
    expect(confirmPassword).toHaveAttribute("type", "password");

    fireEvent.click(
      screen.getByRole("button", { name: "Show confirm new password" }),
    );

    expect(confirmPassword).toHaveAttribute("type", "text");
    expect(
      screen.getByRole("button", { name: "Hide new password" }),
    ).toBeInTheDocument();
  });

  it("opens the reset dialog from the forgot-password trigger", () => {
    renderWithToast(<ChangePasswordForm email="user@example.com" />);

    fireEvent.click(
      screen.getByRole("button", { name: "Forgot your password?" }),
    );

    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveTextContent("user@example.com");

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("changes the password, revokes other sessions, and resets the form", async () => {
    changePassword.mockResolvedValue({ data: null, error: null });
    renderWithToast(<ChangePasswordForm email="user@example.com" />);

    fillChangePasswords(validCurrentPassword, validNewPassword);
    submitChangePassword();

    await waitFor(() => {
      expect(changePassword).toHaveBeenCalledWith({
        currentPassword: validCurrentPassword,
        newPassword: validNewPassword,
        revokeOtherSessions: true,
      });
    });
    const status = await screen.findByRole("status");
    expect(status).toHaveTextContent(
      "Password updated. You've been signed out on other devices.",
    );
    expect(status.closest("form")).toBeNull();
    expect(screen.getByLabelText("Current password")).toHaveValue("");
    expect(screen.getByLabelText("New password")).toHaveValue("");
    expect(screen.getByLabelText("Confirm new password")).toHaveValue("");
    expect(refresh).toHaveBeenCalled();
  });

  it("disables submit when the new passwords do not match", () => {
    renderWithToast(<ChangePasswordForm email="user@example.com" />);

    fillChangePasswords(
      validCurrentPassword,
      validNewPassword,
      validOtherPassword,
    );

    expect(screen.getByText("Passwords do not match.")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Change password" }),
    ).toBeDisabled();
    expect(changePassword).not.toHaveBeenCalled();
  });

  it("disables submit when the new password matches the current password", () => {
    renderWithToast(<ChangePasswordForm email="user@example.com" />);

    fillChangePasswords(validCurrentPassword, validCurrentPassword);

    expect(
      screen.getByText(
        "New password must be different from your current password.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Change password" }),
    ).toBeDisabled();
    expect(changePassword).not.toHaveBeenCalled();
  });

  it("requires both current and new passwords", async () => {
    renderWithToast(<ChangePasswordForm email="user@example.com" />);

    fireEvent.submit(
      screen.getByRole("button", { name: "Change password" }).closest("form")!,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Enter your current and new password.",
    );
    expect(changePassword).not.toHaveBeenCalled();
  });

  it("reports an incorrect current password", async () => {
    changePassword.mockResolvedValue({
      data: null,
      error: { code: "INVALID_PASSWORD", message: "Invalid password" },
    });
    renderWithToast(<ChangePasswordForm email="user@example.com" />);

    fillChangePasswords("WrongPassw0rd!", validNewPassword);
    submitChangePassword();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Current password is incorrect.",
    );
    expect(refresh).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Current password")).toHaveValue(
      "WrongPassw0rd!",
    );
  });

  it("falls back to a generic error message", async () => {
    changePassword.mockResolvedValue({
      data: null,
      error: { code: "UNKNOWN", message: "Something went wrong" },
    });
    renderWithToast(<ChangePasswordForm email="user@example.com" />);

    fillChangePasswords(validCurrentPassword, validNewPassword);
    submitChangePassword();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We couldn't change your password. Please try again.",
    );
  });

  it("shows a fallback message when the request throws", async () => {
    changePassword.mockRejectedValue(new Error("network"));
    renderWithToast(<ChangePasswordForm email="user@example.com" />);

    fillChangePasswords(validCurrentPassword, validNewPassword);
    submitChangePassword();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We couldn't change your password. Please try again.",
    );
  });
});

describe("PasswordResetDialog", () => {
  beforeEach(() => {
    sendPasswordResetLinkAction.mockReset();
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders nothing while closed", () => {
    renderWithToast(
      <PasswordResetDialog
        email="user@example.com"
        open={false}
        onClose={() => {}}
      />,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows the verified email, expiry, and device warning", () => {
    renderWithToast(
      <PasswordResetDialog email="user@example.com" open onClose={() => {}} />,
    );

    const dialog = screen.getByRole("dialog", {
      name: "Forgot your password?",
    });
    expect(dialog).toHaveTextContent("user@example.com");
    expect(dialog).toHaveTextContent("15 minutes");
    expect(dialog).toHaveTextContent("signs you out on all devices");
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send" })).toBeInTheDocument();
  });

  it("closes on Cancel and Escape", () => {
    const onClose = vi.fn();
    renderWithToast(
      <PasswordResetDialog email="user@example.com" open onClose={onClose} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("keeps the dialog open after sending and shows the sent message", async () => {
    sendPasswordResetLinkAction.mockResolvedValue({
      status: "sent",
      email: "user@example.com",
      retryAfterSeconds: 60,
    });
    const onClose = vi.fn();
    renderWithToast(
      <PasswordResetDialog email="user@example.com" open onClose={onClose} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Reset link sent to user@example.com. Check your email.",
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Close" })).toBeEnabled();
    expect(
      screen.getByRole("button", { name: "Resend in 60s" }),
    ).toBeDisabled();
  });

  it("disables Send for 60 seconds, then allows sending again", async () => {
    vi.useFakeTimers();
    sendPasswordResetLinkAction.mockResolvedValue({
      status: "sent",
      email: "user@example.com",
      retryAfterSeconds: 60,
    });
    renderWithToast(
      <PasswordResetDialog email="user@example.com" open onClose={() => {}} />,
    );

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Send" }));
    });
    expect(
      screen.getByRole("button", { name: "Resend in 60s" }),
    ).toBeDisabled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });
    expect(
      screen.getByRole("button", { name: "Resend in 55s" }),
    ).toBeDisabled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(55_000);
    });
    const resendButton = screen.getByRole("button", {
      name: "Resend reset link",
    });
    expect(resendButton).toBeEnabled();

    await act(async () => {
      fireEvent.click(resendButton);
    });
    expect(sendPasswordResetLinkAction).toHaveBeenCalledTimes(2);
  });

  it("shows a server error and re-enables Send when no cooldown applies", async () => {
    sendPasswordResetLinkAction.mockResolvedValue({
      status: "error",
      message: "We couldn't send the reset email. Please try again.",
    });
    renderWithToast(
      <PasswordResetDialog email="user@example.com" open onClose={() => {}} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We couldn't send the reset email.",
    );
    expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();
  });

  it("honors a rate-limit cooldown returned by the server", async () => {
    sendPasswordResetLinkAction.mockResolvedValue({
      status: "error",
      message: "Please wait 12 seconds before sending another.",
      retryAfterSeconds: 12,
    });
    renderWithToast(
      <PasswordResetDialog email="user@example.com" open onClose={() => {}} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Please wait 12 seconds",
    );
    expect(
      screen.getByRole("button", { name: "Resend in 12s" }),
    ).toBeDisabled();
  });

  it("shows a fallback error when the action throws", async () => {
    sendPasswordResetLinkAction.mockRejectedValue(new Error("network"));
    renderWithToast(
      <PasswordResetDialog email="user@example.com" open onClose={() => {}} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We couldn't send the reset email. Please try again.",
    );
  });

  it("shows a sending state while the request is pending", async () => {
    let resolveAction: (value: {
      status: "sent";
      email: string;
      retryAfterSeconds: number;
    }) => void = () => {};
    sendPasswordResetLinkAction.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveAction = resolve;
        }),
    );
    renderWithToast(
      <PasswordResetDialog email="user@example.com" open onClose={() => {}} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(screen.getByRole("button", { name: "Sending…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();

    await act(async () => {
      resolveAction({
        status: "sent",
        email: "user@example.com",
        retryAfterSeconds: 60,
      });
    });

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        "Reset link sent to user@example.com.",
      );
    });
  });
});

const ALL_CONFIGURED = { google: true, github: true, discord: true };
const NONE_CONFIGURED = { google: false, github: false, discord: false };

describe("LinkedAccounts", () => {
  beforeEach(() => {
    linkSocial.mockReset();
  });

  it("shows linked providers without link buttons", () => {
    renderWithToast(
      <LinkedAccounts
        providers={["github", "google", "discord"]}
        configuredProviders={ALL_CONFIGURED}
      />,
    );

    expect(
      screen.getByRole("heading", { name: "Linked accounts" }),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole("listitem", { name: "Google" })).getByText(
        "Linked",
      ),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole("listitem", { name: "GitHub" })).getByText(
        "Linked",
      ),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole("listitem", { name: "Discord" })).getByText(
        "Linked",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Link Google" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Link GitHub" }),
    ).not.toBeInTheDocument();
  });

  it("shows link buttons for configured but unconnected providers", () => {
    renderWithToast(
      <LinkedAccounts providers={[]} configuredProviders={ALL_CONFIGURED} />,
    );

    for (const label of ["Google", "GitHub", "Discord"]) {
      const row = screen.getByRole("listitem", { name: label });
      expect(within(row).getByText("Not linked")).toBeInTheDocument();
      expect(
        within(row).getByRole("button", { name: `Link ${label}` }),
      ).toBeInTheDocument();
    }
  });

  it("hides link buttons for unconfigured providers", () => {
    renderWithToast(
      <LinkedAccounts
        providers={[]}
        configuredProviders={{ google: true, github: false, discord: false }}
      />,
    );

    const googleRow = screen.getByRole("listitem", { name: "Google" });
    expect(
      within(googleRow).getByRole("button", { name: "Link Google" }),
    ).toBeInTheDocument();
    const githubRow = screen.getByRole("listitem", { name: "GitHub" });
    expect(within(githubRow).getByText("Not linked")).toBeInTheDocument();
    expect(
      within(githubRow).queryByRole("button", { name: "Link GitHub" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(
        /Link a Google account with the same email as your Podium account\./,
      ),
    ).toBeInTheDocument();
  });

  it("does not duplicate the password status from the password section", () => {
    renderWithToast(
      <LinkedAccounts
        providers={["google"]}
        configuredProviders={ALL_CONFIGURED}
      />,
    );

    expect(
      screen.queryByRole("listitem", { name: "Email and password" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Active")).not.toBeInTheDocument();
    expect(screen.queryByText("Not set")).not.toBeInTheDocument();
  });

  it("does not offer unlink or removal actions", () => {
    renderWithToast(
      <LinkedAccounts
        providers={["google"]}
        configuredProviders={ALL_CONFIGURED}
      />,
    );

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /unlink|remove/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/cannot be removed from this page yet/i),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/same email as your Podium account/i),
    ).toBeInTheDocument();
  });

  it("shows no buttons when providers are not configured", () => {
    renderWithToast(
      <LinkedAccounts providers={[]} configuredProviders={NONE_CONFIGURED} />,
    );

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(
      screen.queryByText(/same email as your Podium account/i),
    ).not.toBeInTheDocument();
  });

  it("lists additional provider ids read-only", () => {
    renderWithToast(
      <LinkedAccounts
        providers={["google", "saml"]}
        configuredProviders={ALL_CONFIGURED}
      />,
    );

    const row = screen.getByRole("listitem", { name: "Saml" });
    expect(within(row).getByText("Linked account")).toBeInTheDocument();
    expect(within(row).getByText("Linked")).toBeInTheDocument();
    expect(within(row).queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("LinkAccountButton", () => {
  beforeEach(() => {
    linkSocial.mockReset();
  });

  it("starts OAuth linking and returns to the profile", async () => {
    linkSocial.mockResolvedValue({ data: null, error: null });
    renderWithToast(
      <LinkAccountButton provider="google" providerLabel="Google" />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Link Google" }));

    await waitFor(() => {
      expect(linkSocial).toHaveBeenCalledWith({
        provider: "google",
        callbackURL: "/profile?linked=google",
        errorCallbackURL: "/profile",
      });
    });
    expect(screen.getByRole("button", { name: "Link Google" })).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Link Google" }),
    ).toHaveTextContent("Redirecting…");
  });

  it("shows a fallback error and allows retrying", async () => {
    linkSocial.mockResolvedValue({
      data: null,
      error: { message: "Provider unavailable" },
    });
    renderWithToast(
      <LinkAccountButton provider="github" providerLabel="GitHub" />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Link GitHub" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We couldn't link GitHub. Please try again.",
    );
    expect(screen.getByRole("button", { name: "Link GitHub" })).toBeEnabled();
  });

  it("shows a fallback error when linking throws", async () => {
    linkSocial.mockRejectedValue(new Error("network"));
    renderWithToast(
      <LinkAccountButton provider="github" providerLabel="GitHub" />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Link GitHub" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We couldn't link GitHub. Please try again.",
    );
  });
});

describe("getLinkFeedback", () => {
  it("returns a success message for a linked provider", () => {
    expect(getLinkFeedback({ linked: "google" })).toEqual({
      kind: "success",
      message: "Google account linked.",
    });
    expect(getLinkFeedback({ linked: "github" })).toEqual({
      kind: "success",
      message: "GitHub account linked.",
    });
  });

  it("explains email mismatches", () => {
    expect(getLinkFeedback({ error: "email_does_not_match" })).toEqual({
      kind: "error",
      message:
        "That account uses a different email. Link a Google, GitHub, or Discord account with the same email as your Podium account.",
    });
  });

  it("explains accounts already linked elsewhere", () => {
    expect(
      getLinkFeedback({ error: "account_already_linked_to_different_user" }),
    ).toMatchObject({
      kind: "error",
      message: "That account is already linked to another Podium account.",
    });
  });

  it("falls back to a generic error for other failures", () => {
    expect(getLinkFeedback({ error: "unable_to_link_account" })).toEqual({
      kind: "error",
      message: "We couldn't link that account. Please try again.",
    });
    expect(getLinkFeedback({ error: "state_not_found" })).toEqual({
      kind: "error",
      message: "We couldn't link that account. Please try again.",
    });
  });

  it("returns null when there is no feedback", () => {
    expect(getLinkFeedback({})).toBeNull();
  });
});

describe("LinkFeedback", () => {
  it("shows a success toast for a linked provider", () => {
    renderWithToast(<LinkFeedback linked="google" />);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Google account linked.",
    );
  });

  it("shows an error toast for link failures", () => {
    renderWithToast(<LinkFeedback error="email_does_not_match" />);
    expect(screen.getByRole("alert")).toHaveTextContent("different email");
  });

  it("clears the feedback query parameters after showing the toast", () => {
    window.history.replaceState(
      null,
      "",
      "/profile?linked=google&tab=password",
    );
    renderWithToast(<LinkFeedback linked="google" />);

    expect(window.location.pathname).toBe("/profile");
    expect(window.location.search).toBe("?tab=password");
  });

  it("shows no toast without feedback", () => {
    renderWithToast(<LinkFeedback />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
