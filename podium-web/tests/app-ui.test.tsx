import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithToast } from "./render-with-toast";

const { signOut, push, refresh } = vi.hoisted(() => ({
  signOut: vi.fn(),
  push: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("@/lib/auth-client", () => ({
  authClient: { signOut },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh }),
}));

import Home from "../src/app/page";
import type { ActionState } from "../src/app/dashboard/actions";
import { CreateEntityForm } from "../src/app/dashboard/create-entity-form";
import { PageToast } from "../src/components/page-toast";
import { SignOutButton } from "../src/components/sign-out-button";
import { PasswordInput } from "../src/components/ui/password-input";
import { ToastProvider, useToast } from "../src/components/ui/toast-provider";
import { formatCount } from "../src/lib/pluralize";

describe("PasswordInput", () => {
  it("toggles between masked and visible text while keeping the value", () => {
    render(
      <>
        <label htmlFor="test-password">Password</label>
        <PasswordInput
          id="test-password"
          name="password"
          label="Password"
          defaultValue="secret"
        />
      </>,
    );

    const input = screen.getByLabelText("Password");
    expect(input).toHaveAttribute("type", "password");
    expect(input).toHaveValue("secret");

    const showButton = screen.getByRole("button", { name: "Show password" });
    expect(showButton).toHaveAttribute("aria-pressed", "false");
    expect(showButton).toHaveAttribute("aria-controls", "test-password");

    fireEvent.click(showButton);

    expect(input).toHaveAttribute("type", "text");
    expect(input).toHaveValue("secret");
    const hideButton = screen.getByRole("button", { name: "Hide password" });
    expect(hideButton).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(hideButton);

    expect(input).toHaveAttribute("type", "password");
    expect(
      screen.getByRole("button", { name: "Show password" }),
    ).toHaveAttribute("aria-pressed", "false");
  });

  it("disables the visibility toggle when the input is disabled", () => {
    render(
      <>
        <label htmlFor="disabled-password">Password</label>
        <PasswordInput
          id="disabled-password"
          name="password"
          label="Password"
          disabled
        />
      </>,
    );

    expect(
      screen.getByRole("button", { name: "Show password" }),
    ).toBeDisabled();
  });
});

describe("formatCount", () => {
  it("uses the singular form for one", () => {
    expect(formatCount(1, "second")).toBe("1 second");
  });

  it("uses the plural form for other counts", () => {
    expect(formatCount(0, "second")).toBe("0 seconds");
    expect(formatCount(42, "second")).toBe("42 seconds");
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("Home", () => {
  it("renders the landing hero, layer cards, and a single account entry point", () => {
    render(<Home />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: /run your ml workflows from one place/i,
      }),
    ).toBeInTheDocument();

    const accountLinks = screen.getAllByRole("link", {
      name: /sign in or create account/i,
    });
    expect(accountLinks).toHaveLength(1);
    expect(accountLinks[0]).toHaveAttribute("href", "/sign-in-or-create");

    expect(
      screen.queryByRole("link", { name: /create an account/i }),
    ).not.toBeInTheDocument();

    expect(
      screen.getByRole("heading", { level: 2, name: "Organization" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Workspace" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Project" }),
    ).toBeInTheDocument();
  });
});

describe("CreateEntityForm", () => {
  it("submits the form through the action and resets after success", async () => {
    const action = vi.fn(
      async (
        _state: ActionState,
        formData: FormData,
      ): Promise<ActionState> => ({
        status: "success",
        message: `Created ${String(formData.get("name"))}`,
        nonce: 1,
      }),
    );

    renderWithToast(
      <CreateEntityForm
        action={action}
        hiddenField="organizationId"
        hiddenValue="org_123"
        label="Workspace name"
        placeholder="e.g. Research"
        submitLabel="Create workspace"
        pendingLabel="Creating…"
      />,
    );

    const input = screen.getByLabelText("Workspace name");
    fireEvent.change(input, { target: { value: "Research" } });
    fireEvent.click(screen.getByRole("button", { name: "Create workspace" }));

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("Created Research");
    });
    const status = screen.getByRole("status");
    expect(status.closest("form")).toBeNull();
    expect(action).toHaveBeenCalledTimes(1);

    const submittedForm = action.mock.calls[0][1];
    expect(submittedForm.get("organizationId")).toBe("org_123");
    expect(submittedForm.get("name")).toBe("Research");

    await waitFor(() => {
      expect(input).toHaveValue("");
    });
  });

  it("shows action errors", async () => {
    const action = async (): Promise<ActionState> => ({
      status: "error",
      message: "A workspace with this name already exists in the organization.",
      nonce: 1,
    });

    renderWithToast(
      <CreateEntityForm
        action={action}
        hiddenField="organizationId"
        hiddenValue="org_123"
        label="Workspace name"
        placeholder="e.g. Research"
        submitLabel="Create workspace"
        pendingLabel="Creating…"
      />,
    );

    fireEvent.change(screen.getByLabelText("Workspace name"), {
      target: { value: "Research" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create workspace" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "already exists",
    );
  });
});

describe("SignOutButton", () => {
  beforeEach(() => {
    signOut.mockReset();
    push.mockReset();
    refresh.mockReset();
  });

  it("signs out and navigates to sign in", async () => {
    signOut.mockResolvedValue({ data: null, error: null });
    renderWithToast(<SignOutButton />);

    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

    await waitFor(() => {
      expect(push).toHaveBeenCalledWith("/sign-in-or-create");
    });
    expect(refresh).toHaveBeenCalled();
  });

  it("shows sign-out failures as a toast and allows retrying", async () => {
    signOut.mockResolvedValue({
      data: null,
      error: { message: "Provider unavailable" },
    });
    renderWithToast(<SignOutButton />);

    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "We couldn't sign you out. Please try again.",
    );
    expect(alert.closest("header")).toBeNull();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeEnabled();
  });

  it("shows a fallback toast when sign-out throws", async () => {
    signOut.mockRejectedValue(new Error("network"));
    renderWithToast(<SignOutButton />);

    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We couldn't sign you out. Please try again.",
    );
  });
});

function ToastButtons() {
  const toast = useToast();

  return (
    <div>
      <button type="button" onClick={() => toast.error("Something failed.")}>
        Show error
      </button>
      <button type="button" onClick={() => toast.warning("Check this.")}>
        Show warning
      </button>
      <button type="button" onClick={() => toast.success("Saved.")}>
        Show success
      </button>
    </div>
  );
}

function renderToastButtons() {
  return render(
    <ToastProvider>
      <ToastButtons />
    </ToastProvider>,
  );
}

describe("ToastProvider", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows error, warning, and success messages with appropriate roles", () => {
    renderToastButtons();

    fireEvent.click(screen.getByRole("button", { name: "Show error" }));
    fireEvent.click(screen.getByRole("button", { name: "Show warning" }));
    fireEvent.click(screen.getByRole("button", { name: "Show success" }));

    expect(screen.getByRole("alert")).toHaveTextContent("Something failed.");
    expect(screen.getByText("Check this.")).toBeInTheDocument();
    expect(screen.getByText("Saved.")).toBeInTheDocument();
    expect(screen.getAllByRole("status")).toHaveLength(2);
  });

  it("dismisses a toast when its close button is clicked", () => {
    renderToastButtons();

    fireEvent.click(screen.getByRole("button", { name: "Show error" }));
    expect(screen.getByRole("alert")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Dismiss notification" }),
    );

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("auto-dismisses toasts after six seconds", () => {
    vi.useFakeTimers();
    renderToastButtons();

    fireEvent.click(screen.getByRole("button", { name: "Show success" }));
    expect(screen.getByText("Saved.")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(6000);
    });

    expect(screen.queryByText("Saved.")).not.toBeInTheDocument();
  });

  it("keeps at most four visible toasts", () => {
    function ManyToasts() {
      const toast = useToast();

      return (
        <button
          type="button"
          onClick={() => {
            toast.error("One");
            toast.error("Two");
            toast.error("Three");
            toast.error("Four");
            toast.error("Five");
          }}
        >
          Show many
        </button>
      );
    }

    render(
      <ToastProvider>
        <ManyToasts />
      </ToastProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Show many" }));

    expect(screen.getAllByRole("alert")).toHaveLength(4);
    expect(screen.queryByText("One")).not.toBeInTheDocument();
    expect(screen.getByText("Five")).toBeInTheDocument();
  });
});

describe("PageToast", () => {
  it("shows a page error as an error toast", () => {
    renderWithToast(
      <PageToast kind="error" message="This verification link is invalid." />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "This verification link is invalid.",
    );
  });

  it("does not duplicate the same page toast on re-render", () => {
    const ui = (
      <ToastProvider>
        <PageToast kind="error" message="This reset link is invalid." />
      </ToastProvider>
    );
    const { rerender } = render(ui);

    rerender(ui);

    expect(screen.getAllByRole("alert")).toHaveLength(1);
  });
});
