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
        return {
          status: "idle",
          message: "",
          nonce: 0,
        };
      },
    );
  return {
    acceptInvitationAction: make(),
    acceptOwnershipTransferAction: make(),
    assignWorkspaceAdminAction: make(),
    cancelOwnershipTransferAction: make(),
    createInvitationAction: make(),
    createOrganizationAction: make(),
    createProjectAction: make(),
    createTeamAction: make(),
    createWorkspaceAction: make(),
    declineOwnershipTransferAction: make(),
    deleteOrganizationAction: make(),
    deleteProjectAction: make(),
    deleteTeamAction: make(),
    deleteWorkspaceAction: make(),
    demoteOrganizationAdminAction: make(),
    dismissNotificationAction: make(),
    kickOrganizationMemberAction: make(),
    leaveOrganizationAction: make(),
    promoteOrganizationAdminAction: make(),
    removeWorkspaceAdminAction: make(),
    renameProjectAction: make(),
    renameTeamAction: make(),
    renameWorkspaceAction: make(),
    requestOwnershipTransferAction: make(),
    resendInvitationAction: make(),
    revokeGrantAction: make(),
    revokeInvitationAction: make(),
    selfDemoteOrganizationRoleAction: make(),
    setTeamGrantAction: make(),
  };
});

const {
  setActive,
  push,
  refresh,
  signOut,
  requireSessionMock,
  getSessionMock,
  getDashboardDataMock,
  getInvitationPreviewMock,
  getOrgRoleMock,
} = vi.hoisted(() => ({
  setActive: vi.fn(),
  push: vi.fn(),
  refresh: vi.fn(),
  signOut: vi.fn(),
  requireSessionMock: vi.fn(),
  getSessionMock: vi.fn(),
  getDashboardDataMock: vi.fn(),
  getInvitationPreviewMock: vi.fn(),
  getOrgRoleMock: vi.fn(),
}));

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    organization: { setActive },
    signOut,
  },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh }),
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
}));

vi.mock("next/cache", () => ({
  io: vi.fn(async () => undefined),
}));

vi.mock("../src/app/dashboard/actions", () => actionMocks);
vi.mock("../src/lib/auth/session", () => ({
  requireSession: requireSessionMock,
  getSession: getSessionMock,
}));
vi.mock("../src/lib/auth/dashboard", () => ({
  getDashboardData: getDashboardDataMock,
}));
vi.mock("../src/lib/auth/invitations", () => ({
  INVALID_OR_EXPIRED_INVITATION_MESSAGE:
    "This invitation is invalid or has expired. Ask an organization admin to send a new invitation.",
  getInvitationPreview: getInvitationPreviewMock,
}));
vi.mock("../src/lib/auth/authorization", () => ({
  getOrgRole: getOrgRoleMock,
}));

import { ActionForm } from "../src/app/dashboard/action-form";
import { DashboardView } from "../src/app/dashboard/dashboard-view";
import {
  OrganizationSettingsView,
  ProjectDetailView,
  WorkspaceDetailView,
} from "../src/app/dashboard/detail-views";
import { OrganizationSwitcher } from "../src/app/dashboard/organization-switcher";
import { ProjectGrantForm } from "../src/app/dashboard/project-grant-form";
import { InvitationContent } from "../src/app/invitations/[token]/invitation-content";
import type {
  ActiveOrganizationDashboard,
  DashboardData,
} from "../src/lib/auth/dashboard";
import type {
  OrganizationSettingsData,
  ProjectDetailData,
  WorkspaceDetailData,
} from "../src/lib/auth/detail-views";

function makeActive(
  overrides: Partial<ActiveOrganizationDashboard> = {},
): ActiveOrganizationDashboard {
  const now = new Date("2026-12-28T00:00:00Z");
  const base = {
    organization: {
      id: "org-1",
      name: "Acme",
      slug: "abcd1234abcd1234",
      logo: null,
      createdAt: now,
      metadata: null,
    },
    role: "owner",
    canManageOrganization: true,
    canDeleteOrganization: true,
    canManageTeams: true,
    isOrganizationOwner: true,
    members: [],
    invitations: [],
    incomingTransfers: [],
    organizationTransfers: [],
    workspaces: [],
    teams: [],
  } satisfies ActiveOrganizationDashboard;
  return { ...base, ...overrides };
}

function makeData(
  active: ActiveOrganizationDashboard | null,
  organizations = active
    ? [
        {
          organization: active.organization,
          role: active.role,
        },
      ]
    : [],
): DashboardData {
  return {
    organizations,
    activeOrganizationId: active?.organization.id ?? null,
    active,
  };
}

beforeEach(() => {
  for (const mock of [
    setActive,
    push,
    refresh,
    signOut,
    requireSessionMock,
    getSessionMock,
    getDashboardDataMock,
    getInvitationPreviewMock,
    getOrgRoleMock,
    ...Object.values(actionMocks),
  ]) {
    mock.mockReset();
  }
  window.localStorage.clear();
  requireSessionMock.mockResolvedValue({
    user: { id: "user-1", name: "Ada Lovelace", email: "ada@example.com" },
    session: { id: "session-1", activeOrganizationId: null },
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("OrganizationSwitcher", () => {
  const organizations = [
    { id: "org-1", name: "Acme", role: "owner" },
    { id: "org-2", name: "Beta", role: "member" },
  ];

  it("switches organizations through setActiveOrganization and refreshes", async () => {
    setActive.mockResolvedValue({ data: null, error: null });
    renderWithToast(
      <OrganizationSwitcher
        organizations={organizations}
        activeOrganizationId="org-1"
      />,
    );

    const select = screen.getByLabelText("Active organization");
    fireEvent.change(select, {
      target: { value: "org-2" },
    });

    await waitFor(() => {
      expect(setActive).toHaveBeenCalledWith({ organizationId: "org-2" });
    });
    expect(refresh).toHaveBeenCalled();
    expect(select).toBeEnabled();
  });

  it("shows an error toast when switching fails", async () => {
    setActive.mockResolvedValue({
      data: null,
      error: { message: "Nope" },
    });
    renderWithToast(
      <OrganizationSwitcher
        organizations={organizations}
        activeOrganizationId="org-1"
      />,
    );

    fireEvent.change(screen.getByLabelText("Active organization"), {
      target: { value: "org-2" },
    });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We couldn't switch organizations.",
    );
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe("ActionForm", () => {
  it("submits fields and hidden values, shows feedback, resets, and refreshes", async () => {
    const action = vi.fn(async (_state: unknown, formData: FormData) => ({
      status: "success" as const,
      message: `Saved ${String(formData.get("email"))}`,
      nonce: 1,
    }));
    renderWithToast(
      <ActionForm
        action={action}
        hiddenFields={{ organizationId: "org-1" }}
        fields={[
          {
            name: "email",
            label: "Invite by email",
            type: "email",
            required: true,
          },
          {
            name: "role",
            label: "Grant role",
            type: "select",
            options: [
              { value: "viewer", label: "viewer" },
              { value: "editor", label: "editor" },
            ],
          },
        ]}
        submitLabel="Send invitation"
      />,
    );

    const emailInput = screen.getByLabelText("Invite by email");
    fireEvent.change(emailInput, {
      target: { value: "person@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Grant role"), {
      target: { value: "editor" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send invitation" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Saved person@example.com",
    );
    expect(action).toHaveBeenCalledTimes(1);
    const submitted = action.mock.calls[0][1];
    expect(submitted.get("organizationId")).toBe("org-1");
    expect(submitted.get("email")).toBe("person@example.com");
    expect(submitted.get("role")).toBe("editor");
    await waitFor(() => {
      expect(emailInput).toHaveValue("");
    });
    expect(refresh).toHaveBeenCalled();
  });

  it("redirects on success and supports cooldown feedback", async () => {
    const action = vi
      .fn()
      .mockResolvedValueOnce({
        status: "success",
        message: "Deleted.",
        nonce: 1,
        redirectTo: "/dashboard",
      })
      .mockResolvedValueOnce({
        status: "error",
        message: "Please wait 30 seconds.",
        nonce: 2,
        retryAfterSeconds: 30,
      });

    renderWithToast(
      <ActionForm action={action} fields={[]} submitLabel="Delete" />,
    );
    const button = screen.getByRole("button", { name: "Delete" });

    fireEvent.click(button);
    await waitFor(() => {
      expect(push).toHaveBeenCalledWith("/dashboard");
    });
    expect(refresh).not.toHaveBeenCalled();

    fireEvent.click(button);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Please wait 30 seconds.",
    );
    expect(screen.getByRole("button", { name: "Delete (30s)" })).toBeDisabled();
  });
});

describe("ProjectGrantForm", () => {
  const teams = [
    { id: "team-1", name: "backend team" },
    { id: "team-2", name: "data team" },
  ];

  it("disables project grants when the workspace-wide grant already gives editor", () => {
    renderWithToast(
      <ProjectGrantForm
        scopeId="proj-1"
        teams={teams}
        workspaceGrants={[
          { teamId: "team-1", teamName: "backend team", role: "editor" },
        ]}
      />,
    );

    expect(
      screen.getByText(/Add or raise access for backend team on this project/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /already has editor access through the workspace-wide grant/,
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Project-specific role")).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Save project grant" }),
    ).toBeDisabled();
  });

  it("only offers editor when the workspace-wide grant gives viewer", () => {
    renderWithToast(
      <ProjectGrantForm
        scopeId="proj-1"
        teams={teams}
        workspaceGrants={[
          { teamId: "team-1", teamName: "backend team", role: "viewer" },
        ]}
      />,
    );

    const roleSelect = screen.getByLabelText("Project-specific role");
    expect(roleSelect).toBeEnabled();
    expect(roleSelect).toHaveValue("editor");
    expect(
      within(roleSelect)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["editor"]);
    expect(
      screen.getByText(/raises access for this project only/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Save project grant" }),
    ).toBeEnabled();
  });

  it("updates available roles when switching teams", () => {
    renderWithToast(
      <ProjectGrantForm
        scopeId="proj-1"
        teams={teams}
        workspaceGrants={[
          { teamId: "team-1", teamName: "backend team", role: "editor" },
        ]}
      />,
    );

    expect(screen.getByLabelText("Project-specific role")).toBeDisabled();

    fireEvent.change(screen.getByLabelText("Team"), {
      target: { value: "team-2" },
    });

    const roleSelect = screen.getByLabelText("Project-specific role");
    expect(roleSelect).toBeEnabled();
    expect(
      within(roleSelect)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["viewer", "editor"]);
    expect(
      screen.getByRole("button", { name: "Save project grant" }),
    ).toBeEnabled();
    expect(
      screen.queryByText(/already has editor access/),
    ).not.toBeInTheDocument();
  });
});

describe("InvitationContent", () => {
  const validPreview = {
    status: "valid" as const,
    invitation: {
      id: "invitation-1",
      organizationId: "org-1",
      email: "invitee@example.com",
      role: "member",
      status: "pending",
      expiresAt: new Date("2026-12-29T00:00:00Z"),
      lastSentAt: new Date("2026-12-28T00:00:00Z"),
      createdAt: new Date("2026-12-28T00:00:00Z"),
      inviterId: "owner-1",
    },
    organizationName: "Acme",
    inviterName: "Owner One",
    inviterEmail: "owner@example.com",
  };

  it("shows a single invalid-or-expired state", async () => {
    getInvitationPreviewMock.mockResolvedValue({
      status: "invalid_or_expired",
    });
    const element = await InvitationContent({ token: "bad-token" });
    renderWithToast(element);

    expect(
      screen.getByRole("heading", { name: "Invitation unavailable" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "This invitation is invalid or has expired.",
    );
  });

  it("redirects unauthenticated or unverified invitees to sign-in with email and return path", async () => {
    getInvitationPreviewMock.mockResolvedValue(validPreview);
    getSessionMock.mockResolvedValueOnce(null);
    await expect(InvitationContent({ token: "token-1" })).rejects.toThrow(
      "NEXT_REDIRECT:/sign-in-or-create?email=invitee%40example.com&next=%2Finvitations%2Ftoken-1",
    );

    getInvitationPreviewMock.mockResolvedValue(validPreview);
    getSessionMock.mockResolvedValueOnce({
      user: { email: "invitee@example.com", emailVerified: false },
    });
    await expect(InvitationContent({ token: "token-1" })).rejects.toThrow(
      "NEXT_REDIRECT:/sign-in-or-create",
    );
  });

  it("shows an already-accepted state instead of invalid after acceptance", async () => {
    getInvitationPreviewMock.mockResolvedValue({
      ...validPreview,
      status: "accepted",
    });
    getSessionMock.mockResolvedValue({
      user: { email: "invitee@example.com", emailVerified: true },
    });
    getOrgRoleMock.mockResolvedValue("member");
    const element = await InvitationContent({ token: "token-1" });
    renderWithToast(element);

    expect(
      screen.getByRole("heading", { name: "Invitation already accepted" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/already accepted to join/)).toBeInTheDocument();
    expect(screen.getByText(/Acme/)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Go to dashboard" }),
    ).toHaveAttribute("href", "/dashboard");
    expect(
      screen.queryByRole("button", { name: "Accept invitation" }),
    ).not.toBeInTheDocument();
  });

  it("shows a no-longer-member state for an accepted invitation after removal", async () => {
    getInvitationPreviewMock.mockResolvedValue({
      ...validPreview,
      status: "accepted",
    });
    getSessionMock.mockResolvedValue({
      user: { email: "invitee@example.com", emailVerified: true },
    });
    getOrgRoleMock.mockResolvedValue(null);
    const element = await InvitationContent({ token: "token-1" });
    renderWithToast(element);

    expect(
      screen.getByRole("heading", { name: "Invitation no longer active" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/no longer a member of/)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Go to dashboard" }),
    ).toHaveAttribute("href", "/dashboard");
    expect(
      screen.queryByText(/already accepted to join/),
    ).not.toBeInTheDocument();
  });

  it("explains an email mismatch without accepting", async () => {
    getInvitationPreviewMock.mockResolvedValue(validPreview);
    getSessionMock.mockResolvedValue({
      user: { email: "other@example.com", emailVerified: true },
    });
    const element = await InvitationContent({ token: "token-1" });
    renderWithToast(element);

    expect(
      screen.getByRole("heading", { name: "Sign in with the invited email" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/invitee@example\.com/).length).toBeGreaterThan(
      0,
    );
    expect(screen.getByText(/other@example\.com/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Sign out" }),
    ).toBeInTheDocument();
  });

  it("shows invitation details and accepts explicitly", async () => {
    getInvitationPreviewMock.mockResolvedValue(validPreview);
    getSessionMock.mockResolvedValue({
      user: { email: "invitee@example.com", emailVerified: true },
    });
    actionMocks.acceptInvitationAction.mockResolvedValueOnce({
      status: "success",
      message: "You joined Acme.",
      nonce: 1,
      redirectTo: "/dashboard",
    });
    const element = await InvitationContent({ token: "token-1" });
    renderWithToast(element);

    expect(
      screen.getByRole("heading", { name: "Join Acme" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Owner One (owner@example.com)"),
    ).toBeInTheDocument();
    expect(screen.getByText("invitee@example.com")).toBeInTheDocument();
    expect(screen.getByText(/Pending/)).toBeInTheDocument();
    expect(
      screen.getByText(/does not grant workspace, project, or team/),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Accept invitation" }));
    await waitFor(() => {
      expect(actionMocks.acceptInvitationAction).toHaveBeenCalledTimes(1);
    });
    const submitted = actionMocks.acceptInvitationAction.mock.calls[0][1];
    expect(submitted.get("token")).toBe("token-1");
    await waitFor(() => {
      expect(push).toHaveBeenCalledWith("/dashboard");
    });
  });
});

describe("Detail views", () => {
  const now = new Date("2026-12-28T00:00:00Z");
  const org = {
    id: "org-1",
    name: "Acme",
    slug: "aaaaaaaaaaaaaaaa",
    logo: null,
    createdAt: now,
    metadata: null,
  };
  const memberRecord = {
    id: "member-1",
    userId: "user-1",
    name: "Ada Lovelace",
    email: "ada@example.com",
    role: "owner" as const,
    createdAt: now,
  };
  const workspaceRecord = {
    id: "ws-1",
    organizationId: "org-1",
    name: "Assigned WS",
    slug: "bbbbbbbbbbbbbbbb",
    createdAt: now,
    updatedAt: now,
  };
  const projectRecord = {
    id: "proj-1",
    workspaceId: "ws-1",
    name: "Project One",
    slug: "cccccccccccccccc",
    createdAt: now,
    updatedAt: now,
  };
  const teamRecord = {
    id: "team-1",
    name: "backend team",
    organizationId: "org-1",
    createdAt: now,
    updatedAt: now,
  };
  const workspaceGrant = {
    id: "grant-ws",
    teamId: "team-1",
    teamName: "backend team",
    role: "editor" as const,
    scopeType: "workspace" as const,
    scopeId: "ws-1",
  };
  const projectGrant = {
    id: "grant-project",
    teamId: "team-2",
    teamName: "data team",
    role: "viewer" as const,
    scopeType: "project" as const,
    scopeId: "proj-1",
  };

  it("renders the organization settings view", () => {
    const data: OrganizationSettingsData = {
      organization: org,
      role: "owner",
      canManageOrganization: true,
      canDeleteOrganization: true,
      isOrganizationOwner: true,
      members: [memberRecord],
      invitations: [],
      incomingTransfers: [],
      organizationTransfers: [],
    };
    renderWithToast(
      <OrganizationSettingsView data={data} currentUserId="user-1" />,
    );

    expect(
      screen.getByRole("heading", { name: "Organization settings" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Organization details" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Members" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Invitations" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Delete organization" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Workspaces" })).toHaveAttribute(
      "href",
      "/dashboard",
    );
    expect(screen.getAllByText("Acme").length).toBeGreaterThan(0);
  });

  it("opens the invite member dialog from organization settings", () => {
    const data: OrganizationSettingsData = {
      organization: org,
      role: "owner",
      canManageOrganization: true,
      canDeleteOrganization: true,
      isOrganizationOwner: true,
      members: [memberRecord],
      invitations: [],
      incomingTransfers: [],
      organizationTransfers: [],
    };
    renderWithToast(
      <OrganizationSettingsView data={data} currentUserId="user-1" />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Invite member" }));
    const dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByLabelText("Email")).toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: "Send invitation" }),
    ).toBeInTheDocument();
  });

  it("renders the workspace detail view with links to projects", () => {
    const data: WorkspaceDetailData = {
      organization: org,
      role: "owner",
      isOrganizationOwner: true,
      canManageOrganization: true,
      canManageTeams: true,
      members: [memberRecord],
      teams: [teamRecord],
      workspace: workspaceRecord,
      isWorkspaceAdmin: false,
      workspaceAdmins: [],
      grants: [workspaceGrant],
      projects: [{ project: projectRecord, grants: [projectGrant] }],
    };
    renderWithToast(<WorkspaceDetailView data={data} currentUserId="user-1" />);

    expect(
      screen.getByRole("heading", { name: "Assigned WS" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Workspace admins" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Workspace-wide grants" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Projects" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Team registry" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Project One" })).toHaveAttribute(
      "href",
      "/dashboard/projects/proj-1",
    );
    expect(screen.getByRole("link", { name: "Workspaces" })).toHaveAttribute(
      "href",
      "/dashboard",
    );
    expect(
      screen.queryByRole("link", { name: "Open workspace" }),
    ).not.toBeInTheDocument();
  });

  it("lets a workspace admin open their self-removal dialog from workspace detail", async () => {
    const data: WorkspaceDetailData = {
      organization: org,
      role: "member",
      isOrganizationOwner: false,
      canManageOrganization: false,
      canManageTeams: true,
      members: [],
      teams: [teamRecord],
      workspace: workspaceRecord,
      isWorkspaceAdmin: true,
      workspaceAdmins: [
        {
          id: "wa-1",
          userId: "user-1",
          name: "Ada Lovelace",
          email: "ada@example.com",
        },
      ],
      grants: [],
      projects: [],
    };
    renderWithToast(<WorkspaceDetailView data={data} currentUserId="user-1" />);

    expect(
      screen.queryByRole("button", { name: "Assign admin" }),
    ).not.toBeInTheDocument();

    fireEvent.keyDown(
      screen.getByRole("button", { name: "Actions for Ada Lovelace" }),
      { key: "ArrowDown" },
    );
    fireEvent.click(
      await screen.findByRole("menuitem", {
        name: "Remove my workspace admin assignment",
      }),
    );
    const dialog = await screen.findByRole("alertdialog");
    expect(
      within(dialog).getByRole("heading", {
        name: "Remove your workspace admin assignment?",
      }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: "Remove assignment" }),
    ).toBeInTheDocument();
  });

  it("opens the project grant dialog with workspace-aware role choices", async () => {
    const data: ProjectDetailData = {
      organization: org,
      workspace: workspaceRecord,
      project: projectRecord,
      workspaceGrants: [workspaceGrant],
      projectGrants: [],
      teams: [teamRecord],
    };
    renderWithToast(<ProjectDetailView data={data} />);

    fireEvent.click(screen.getByRole("button", { name: "Add project grant" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByLabelText("Team")).toHaveValue("team-1");
    expect(
      within(dialog).getByLabelText("Project-specific role"),
    ).toBeDisabled();
    expect(
      within(dialog).getByText(
        /already has editor access through the workspace-wide grant/,
      ),
    ).toBeInTheDocument();
  });

  it("renders the project detail view with inherited and project-specific access", () => {
    const data: ProjectDetailData = {
      organization: org,
      workspace: workspaceRecord,
      project: projectRecord,
      workspaceGrants: [workspaceGrant],
      projectGrants: [projectGrant],
      teams: [teamRecord],
    };
    renderWithToast(<ProjectDetailView data={data} />);

    expect(
      screen.getByRole("heading", { name: "Project One" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Effective access").length).toBeGreaterThan(0);
    expect(
      screen.getAllByText("Inherited from workspace").length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText("Project-specific grants").length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByText("Project One").length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: "Assigned WS" })).toHaveAttribute(
      "href",
      "/dashboard/workspaces/ws-1",
    );
    expect(
      screen.queryByRole("link", { name: "Open project" }),
    ).not.toBeInTheDocument();
  });

  it("shows effective access and no-effect warnings on project detail", () => {
    const noEffectGrant = {
      id: "grant-no-effect",
      teamId: "team-1",
      teamName: "backend team",
      role: "viewer" as const,
      scopeType: "project" as const,
      scopeId: "proj-1",
    };
    const data: ProjectDetailData = {
      organization: org,
      workspace: workspaceRecord,
      project: projectRecord,
      workspaceGrants: [workspaceGrant],
      projectGrants: [noEffectGrant],
      teams: [teamRecord],
    };
    renderWithToast(<ProjectDetailView data={data} />);

    expect(
      screen.getByText(
        "workspace-wide grant already gives editor; project-specific grant has no effect",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText("No effect: workspace-wide grant already gives editor."),
    ).toBeInTheDocument();
  });
});

describe("DashboardView", () => {
  it("shows the zero-organization create/join empty state", async () => {
    getDashboardDataMock.mockResolvedValue(makeData(null, []));
    renderWithToast(await DashboardView());

    expect(
      screen.getByRole("heading", { name: "Create or join an organization" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Organization name")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Create organization" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/open an invitation link/)).toBeInTheDocument();
    expect(
      screen.queryByLabelText("Active organization"),
    ).not.toBeInTheDocument();
  });

  it("renders the workspaces catalog and workspace creation for owners", async () => {
    const active = makeActive();
    getDashboardDataMock.mockResolvedValue(makeData(active));
    renderWithToast(await DashboardView());

    expect(
      screen.getByRole("heading", { name: "Workspaces" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Acme")).toBeInTheDocument();
    expect(screen.getByText("Owner")).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Organization members" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Team registry" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Invite by email")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "New workspace" }));
    const dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByLabelText("Workspace name")).toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: "Create workspace" }),
    ).toBeInTheDocument();
  });

  it("shows a plain organization member an empty resource state and leave action", async () => {
    const active = makeActive({
      role: "member",
      canManageOrganization: false,
      canDeleteOrganization: false,
      canManageTeams: false,
      isOrganizationOwner: false,
    });
    getDashboardDataMock.mockResolvedValue(makeData(active));
    renderWithToast(await DashboardView());

    expect(
      screen.getByRole("heading", { name: "No resource access yet" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/workspace-admin/).length).toBeGreaterThan(0);
    expect(
      screen.queryByRole("heading", { name: "Invitations" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Team registry" }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Leave organization" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(
      within(dialog).getByRole("button", { name: "Leave organization" }),
    ).toBeInTheDocument();
  });

  it("renders workspace rows with metadata and management actions", async () => {
    const now = new Date("2026-12-28T00:00:00Z");
    const active = makeActive({
      workspaces: [
        {
          workspace: {
            id: "ws-1",
            organizationId: "org-1",
            name: "first workspace",
            slug: "aaaaaaaaaaaaaaaa",
            createdAt: now,
            updatedAt: now,
          },
          isWorkspaceAdmin: false,
          workspaceAdmins: [],
          grants: [],
          projects: [
            {
              project: {
                id: "proj-1",
                workspaceId: "ws-1",
                name: "first project",
                slug: "bbbbbbbbbbbbbbbb",
                createdAt: now,
                updatedAt: now,
              },
              grants: [],
            },
            {
              project: {
                id: "proj-2",
                workspaceId: "ws-1",
                name: "second project",
                slug: "cccccccccccccccc",
                createdAt: now,
                updatedAt: now,
              },
              grants: [],
            },
          ],
        },
      ],
    });
    getDashboardDataMock.mockResolvedValue(makeData(active));
    renderWithToast(await DashboardView());

    expect(
      screen.getByRole("link", { name: "first workspace" }),
    ).toHaveAttribute("href", "/dashboard/workspaces/ws-1");
    expect(screen.getByText("aaaaaaaaaaaaaaaa")).toBeInTheDocument();
    expect(screen.getByText(/2 projects/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Actions for first workspace" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Effective access")).not.toBeInTheDocument();
    expect(
      screen.queryByText("Project-specific grants"),
    ).not.toBeInTheDocument();
  });

  it("shows a workspace admin only their assigned workspaces without organization management", async () => {
    const active = makeActive({
      role: "member",
      canManageOrganization: false,
      canDeleteOrganization: false,
      canManageTeams: true,
      isOrganizationOwner: false,
      workspaces: [
        {
          workspace: {
            id: "ws-1",
            organizationId: "org-1",
            name: "Assigned WS",
            slug: "1111222233334444",
            createdAt: new Date("2026-12-28T00:00:00Z"),
            updatedAt: new Date("2026-12-28T00:00:00Z"),
          },
          isWorkspaceAdmin: true,
          workspaceAdmins: [
            {
              id: "wa-1",
              userId: "user-1",
              name: "Ada Lovelace",
              email: "ada@example.com",
            },
          ],
          projects: [
            {
              project: {
                id: "proj-1",
                workspaceId: "ws-1",
                name: "Project One",
                slug: "5555666677778888",
                createdAt: new Date("2026-12-28T00:00:00Z"),
                updatedAt: new Date("2026-12-28T00:00:00Z"),
              },
              grants: [
                {
                  id: "grant-1",
                  teamId: "team-1",
                  teamName: "Agents",
                  role: "viewer",
                  scopeType: "project",
                  scopeId: "proj-1",
                },
              ],
            },
          ],
          grants: [],
        },
      ],
      teams: [
        {
          id: "team-1",
          name: "Agents",
          organizationId: "org-1",
          createdAt: new Date("2026-12-28T00:00:00Z"),
          updatedAt: new Date("2026-12-28T00:00:00Z"),
        },
      ],
    });
    getDashboardDataMock.mockResolvedValue(makeData(active));
    renderWithToast(await DashboardView());

    expect(screen.getByRole("link", { name: "Assigned WS" })).toHaveAttribute(
      "href",
      "/dashboard/workspaces/ws-1",
    );
    expect(screen.getByText("Workspace admin")).toBeInTheDocument();
    expect(screen.getByText(/1 project/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Actions for Assigned WS" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Teams are shared across the organization/),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Agents")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "No resource access yet" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Organization members" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText(/Assign workspace admin/),
    ).not.toBeInTheDocument();
  });
});
