import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithToast } from "./render-with-toast";

const actionMocks = vi.hoisted(() => {
  type MockActionState = {
    status: "idle" | "success" | "error";
    message: string;
    nonce: number;
    retryAfterSeconds?: number;
    redirectTo?: string;
  };
  const make = () =>
    vi.fn(
      async (
        state: MockActionState,
        formData: FormData,
      ): Promise<MockActionState> => {
        void state;
        void formData;
        return { status: "idle", message: "", nonce: 0 };
      },
    );
  return {
    createTeamAction: make(),
    deleteTeamAction: make(),
    dismissNotificationAction: make(),
    renameTeamAction: make(),
  };
});

const { setActive, signOut, push, refresh, pathnameState } = vi.hoisted(() => ({
  setActive: vi.fn(),
  signOut: vi.fn(),
  push: vi.fn(),
  refresh: vi.fn(),
  pathnameState: { current: "/dashboard" },
}));

vi.mock("next/navigation", () => ({
  usePathname: () => pathnameState.current,
  useRouter: () => ({ push, refresh }),
}));

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    organization: { setActive },
    signOut,
  },
}));

vi.mock("../src/app/dashboard/actions", () => actionMocks);

import { AppShell } from "../src/components/app-shell";
import type { AppShellData } from "../src/lib/auth/shell";
import { ActionDialog } from "../src/app/dashboard/action-dialog";
import { RowActionMenu } from "../src/app/dashboard/row-action-menu";
import { TeamsView } from "../src/app/dashboard/teams-view";
import type { TeamsPageData } from "../src/lib/auth/teams";

beforeEach(() => {
  for (const mock of [
    setActive,
    signOut,
    push,
    refresh,
    ...Object.values(actionMocks),
  ]) {
    mock.mockReset();
  }
  pathnameState.current = "/dashboard";
});

afterEach(() => {
  vi.restoreAllMocks();
});

function openDropdownMenu(trigger: HTMLElement) {
  fireEvent.keyDown(trigger, { key: "ArrowDown" });
}

const shellData: AppShellData = {
  user: { name: "Ada Lovelace", email: "ada@example.com" },
  organizations: [
    { id: "org-1", name: "Acme", role: "owner" },
    { id: "org-2", name: "Beta", role: "member" },
  ],
  activeOrganizationId: "org-1",
  activeRole: "owner",
  canManageOrganization: true,
  canManageTeams: true,
  notifications: [
    {
      id: "notification-1",
      message: "You are now an organization owner.",
      createdAt: "2026-12-28T00:00:00.000Z",
    },
  ],
};

describe("ActionDialog", () => {
  it("opens from its trigger, submits fields and hidden values, then refreshes", async () => {
    const action = vi.fn(async (_state: unknown, formData: FormData) => ({
      status: "success" as const,
      message: `Created ${String(formData.get("name"))}`,
      nonce: 1,
    }));

    renderWithToast(
      <ActionDialog
        trigger={{ label: "New workspace" }}
        title="Create workspace"
        description="Group projects under a workspace."
        action={action}
        hiddenFields={{ organizationId: "org-1" }}
        fields={[
          {
            name: "name",
            label: "Workspace name",
            required: true,
          },
        ]}
        submitLabel="Create workspace"
        pendingLabel="Creating…"
      />,
    );

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "New workspace" }));
    const dialog = screen.getByRole("alertdialog");
    expect(
      within(dialog).getByRole("heading", { name: "Create workspace" }),
    ).toBeInTheDocument();

    fireEvent.change(within(dialog).getByLabelText("Workspace name"), {
      target: { value: "Research" },
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Create workspace" }),
    );

    await waitFor(() => {
      expect(action).toHaveBeenCalledTimes(1);
    });
    const submitted = action.mock.calls[0][1] as unknown as FormData;
    expect(submitted.get("organizationId")).toBe("org-1");
    expect(submitted.get("name")).toBe("Research");
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Created Research",
    );
    expect(refresh).toHaveBeenCalled();
  });

  it("keeps the dialog open and reports errors when an action fails", async () => {
    const action = vi.fn(async () => ({
      status: "error" as const,
      message: "A workspace with this name already exists.",
      nonce: 1,
    }));

    renderWithToast(
      <ActionDialog
        trigger={{ label: "New workspace" }}
        title="Create workspace"
        action={action}
        fields={[{ name: "name", label: "Workspace name" }]}
        submitLabel="Create workspace"
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "New workspace" }));
    const dialog = screen.getByRole("alertdialog");
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Create workspace" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "already exists",
    );
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("navigates after success when an afterSuccessHref is provided", async () => {
    const action = vi.fn(async () => ({
      status: "success" as const,
      message: "Deleted.",
      nonce: 1,
    }));

    renderWithToast(
      <ActionDialog
        trigger={{ label: "Delete project" }}
        title="Delete project?"
        description="This cannot be undone."
        action={action}
        submitLabel="Delete project"
        destructive
        afterSuccessHref="/dashboard/workspaces/ws-1"
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Delete project" }));
    const dialog = screen.getByRole("alertdialog");
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Delete project" }),
    );

    await waitFor(() => {
      expect(push).toHaveBeenCalledWith("/dashboard/workspaces/ws-1");
    });
    expect(await screen.findByRole("status")).toHaveTextContent("Deleted.");
  });

  it("uses destructive submit styling for destructive dialogs", () => {
    const action = vi.fn(async () => ({
      status: "idle" as const,
      message: "",
      nonce: 0,
    }));

    renderWithToast(
      <ActionDialog
        trigger={{ label: "Delete project", variant: "destructive" }}
        title="Delete project?"
        description="This cannot be undone."
        action={action}
        submitLabel="Delete project"
        destructive
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Delete project" }));
    const dialog = screen.getByRole("alertdialog");
    expect(
      within(dialog).getByRole("button", { name: "Delete project" }),
    ).toHaveAttribute("data-variant", "destructive");
  });
});

describe("RowActionMenu", () => {
  it("opens a menu with link and dialog actions", async () => {
    const renameAction = vi.fn(async () => ({
      status: "success" as const,
      message: "Renamed.",
      nonce: 1,
    }));

    renderWithToast(
      <RowActionMenu
        label="Actions for Assigned WS"
        actions={[
          {
            kind: "link",
            label: "Open workspace",
            href: "/dashboard/workspaces/ws-1",
            icon: "open",
          },
          {
            kind: "dialog",
            label: "Rename",
            icon: "edit",
            title: "Rename workspace",
            description: "Renaming keeps the immutable slug.",
            action: renameAction,
            hiddenFields: { workspaceId: "ws-1" },
            fields: [
              {
                name: "name",
                label: "Workspace name",
                defaultValue: "Assigned WS",
                required: true,
              },
            ],
            submitLabel: "Rename workspace",
          },
          {
            kind: "dialog",
            label: "Delete",
            icon: "trash",
            variant: "destructive",
            title: "Delete workspace?",
            description: "This cannot be undone.",
            action: renameAction,
            hiddenFields: { workspaceId: "ws-1" },
            submitLabel: "Delete workspace",
            destructive: true,
          },
        ]}
      />,
    );

    openDropdownMenu(
      screen.getByRole("button", { name: "Actions for Assigned WS" }),
    );

    const linkItem = await screen.findByRole("menuitem", {
      name: "Open workspace",
    });
    expect(linkItem).toHaveAttribute("href", "/dashboard/workspaces/ws-1");
    expect(
      screen.getByRole("menuitem", { name: "Rename" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("menuitem", { name: "Rename" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByLabelText("Workspace name")).toHaveValue(
      "Assigned WS",
    );
    expect(
      within(dialog).getByRole("button", { name: "Rename workspace" }),
    ).toBeInTheDocument();
  });
});

describe("AppShell", () => {
  it("renders role-aware navigation, account entry, and notifications", async () => {
    actionMocks.dismissNotificationAction.mockResolvedValue({
      status: "success",
      message: "Notification dismissed.",
      nonce: 1,
    });

    renderWithToast(
      <AppShell data={shellData}>
        <p>Page content</p>
      </AppShell>,
    );

    expect(screen.getByText("Page content")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Workspaces" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Workspaces" })).toHaveAttribute(
      "href",
      "/dashboard",
    );
    expect(screen.getByRole("link", { name: "Teams" })).toHaveAttribute(
      "href",
      "/dashboard/teams",
    );
    expect(
      screen.getByRole("link", { name: "Organization settings" }),
    ).toHaveAttribute("href", "/dashboard/organizations/org-1/settings");
    expect(screen.getByRole("link", { name: /Ada Lovelace/ })).toHaveAttribute(
      "href",
      "/profile",
    );
    expect(screen.getByLabelText("Active organization")).toHaveValue("org-1");
    expect(
      screen.getByRole("button", { name: "Sign out" }),
    ).toBeInTheDocument();

    openDropdownMenu(
      screen.getByRole("button", { name: "Notifications (1 unread)" }),
    );
    expect(
      await screen.findByText("You are now an organization owner."),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    await waitFor(() => {
      expect(actionMocks.dismissNotificationAction).toHaveBeenCalledTimes(1);
    });
    const submitted = actionMocks.dismissNotificationAction.mock
      .calls[0][1] as FormData;
    expect(submitted.get("notificationId")).toBe("notification-1");
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Notification dismissed.",
    );
    expect(refresh).toHaveBeenCalled();
  });

  it("hides team and organization navigation for members without those permissions", () => {
    renderWithToast(
      <AppShell
        data={{
          ...shellData,
          activeRole: "member",
          canManageOrganization: false,
          canManageTeams: false,
          notifications: [],
        }}
      >
        <p>Member content</p>
      </AppShell>,
    );

    expect(
      screen.queryByRole("link", { name: "Teams" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Organization settings" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Notifications" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Member")).toBeInTheDocument();
  });

  it("shows the active workspace section for workspace and project routes", () => {
    pathnameState.current = "/dashboard/projects/proj-1";
    renderWithToast(
      <AppShell data={shellData}>
        <p>Project content</p>
      </AppShell>,
    );

    expect(screen.getByRole("link", { name: "Workspaces" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });
});

describe("TeamsView", () => {
  const now = new Date("2026-12-28T00:00:00Z");
  const teamData: TeamsPageData = {
    organization: {
      id: "org-1",
      name: "Acme",
      slug: "aaaaaaaaaaaaaaaa",
      logo: null,
      createdAt: now,
      metadata: null,
    },
    teams: [
      {
        id: "team-1",
        name: "backend team",
        organizationId: "org-1",
        createdAt: now,
        updatedAt: now,
      },
    ],
  };

  it("renders the teams catalog, row actions, and create dialog", async () => {
    renderWithToast(<TeamsView data={teamData} />);

    expect(screen.getByRole("heading", { name: "Teams" })).toBeInTheDocument();
    expect(screen.getByText("Acme")).toBeInTheDocument();
    expect(screen.getByText("backend team")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Actions for backend team" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "New team" }));
    const dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByLabelText("Team name")).toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: "Create team" }),
    ).toBeInTheDocument();
  });

  it("renders an empty state when the organization has no teams", () => {
    renderWithToast(<TeamsView data={{ ...teamData, teams: [] }} />);

    expect(screen.getByText("No teams yet.")).toBeInTheDocument();
  });

  it("opens row rename and delete dialogs from the team menu", async () => {
    renderWithToast(<TeamsView data={teamData} />);

    openDropdownMenu(
      screen.getByRole("button", { name: "Actions for backend team" }),
    );

    expect(
      await screen.findByRole("menuitem", { name: "Rename" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Delete" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("menuitem", { name: "Rename" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByLabelText("Team name")).toHaveValue(
      "backend team",
    );
    expect(
      within(dialog).getByRole("button", { name: "Rename team" }),
    ).toBeInTheDocument();
  });
});
