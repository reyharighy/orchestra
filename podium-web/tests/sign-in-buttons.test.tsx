import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { signInSocial } = vi.hoisted(() => ({
  signInSocial: vi.fn(),
}));

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    signIn: {
      social: signInSocial,
    },
  },
}));

import { SignInButtons } from "../src/app/sign-in/sign-in-buttons";

describe("SignInButtons", () => {
  beforeEach(() => {
    signInSocial.mockReset();
  });

  it("disables providers without credentials and explains setup", () => {
    render(<SignInButtons configured={{ google: false, github: false }} />);

    expect(
      screen.getByRole("button", { name: /continue with google/i }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: /continue with github/i }),
    ).toBeDisabled();
    expect(
      screen.getByText(/oauth is not configured yet/i),
    ).toBeInTheDocument();
  });

  it("starts OAuth for an enabled provider and returns to the dashboard", async () => {
    signInSocial.mockResolvedValue({ data: null, error: null });
    render(<SignInButtons configured={{ google: true, github: false }} />);

    const googleButton = screen.getByRole("button", {
      name: /continue with google/i,
    });
    expect(googleButton).toBeEnabled();
    expect(
      screen.getByRole("button", { name: /continue with github/i }),
    ).toBeDisabled();

    fireEvent.click(googleButton);

    await waitFor(() => {
      expect(signInSocial).toHaveBeenCalledWith({
        provider: "google",
        callbackURL: "/dashboard",
      });
    });
  });

  it("shows the provider error when sign-in cannot start", async () => {
    signInSocial.mockResolvedValue({
      data: null,
      error: { message: "Provider unavailable" },
    });
    render(<SignInButtons configured={{ google: true, github: true }} />);

    fireEvent.click(
      screen.getByRole("button", { name: /continue with github/i }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Provider unavailable",
    );
    expect(
      screen.getByRole("button", { name: /continue with github/i }),
    ).toBeEnabled();
  });
});
