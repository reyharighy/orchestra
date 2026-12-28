import { describe, expect, it } from "vitest";

import {
  AuthValidationError,
  MAX_EMAIL_LENGTH,
  MAX_PASSWORD_LENGTH,
  MAX_PROFILE_NAME_LENGTH,
  MIN_PASSWORD_LENGTH,
  derivePlaceholderName,
  getEmailError,
  getPasswordError,
  getPasswordRequirementStatus,
  getPasswordRequirements,
  getProfileNameError,
  isPasswordValid,
  normalizeEmail,
  normalizeProfileName,
  validateEmail,
  validatePassword,
  validateProfileName,
} from "../src/lib/auth/credentials";
import {
  canAdministerProject,
  canAdministerWorkspace,
  canAssignWorkspaceAdmins,
  canCreateWorkspace,
  canDeleteOrganization,
  canManageOrganizationAdmins,
  canManageOrganizationInvitations,
  canManageOrganizationMembers,
  canManageTeamsInOrganization,
  canProject,
  canRemoveWorkspaceAdmin,
  canWorkspace,
  getEffectiveProjectGrantRole,
  getEffectiveWorkspaceGrantRole,
  getHumanProjectRole,
  getProjectGrantAccessSummary,
  getHumanWorkspaceRole,
  getPrimaryOrgRole,
  highestGrantRole,
  isOrgManagerRole,
  isOrgOwner,
  parseGrantRole,
  parseOrgRole,
  parseOrgRoles,
} from "../src/lib/auth/permissions";
import {
  EntityValidationError,
  MAX_ENTITY_NAME_LENGTH,
  generateImmutableSlug,
  normalizeEntityName,
  validateEntityName,
} from "../src/lib/entities";
import { getSafeReturnPath } from "../src/lib/safe-redirect";

describe("email credentials", () => {
  it("normalizes email addresses", () => {
    expect(normalizeEmail("  User.Name+Tag@Example.COM  ")).toBe(
      "user.name+tag@example.com",
    );
    expect(normalizeEmail(null)).toBe("");
    expect(normalizeEmail(42)).toBe("");
  });

  it("validates email addresses", () => {
    expect(getEmailError("user@example.com")).toBeNull();
    expect(getEmailError("  USER@EXAMPLE.COM ")).toBeNull();
    expect(getEmailError("")).toBe("Enter your email address.");
    expect(getEmailError("not-an-email")).toBe("Enter a valid email address.");
    expect(getEmailError("user@example")).toBe("Enter a valid email address.");
    expect(getEmailError("user @example.com")).toBe(
      "Enter a valid email address.",
    );
    expect(getEmailError(`${"a".repeat(MAX_EMAIL_LENGTH)}@x.io`)).toBe(
      "Email address is too long.",
    );
  });

  it("returns a normalized email or throws a validation error", () => {
    expect(validateEmail("  User@Example.com ")).toBe("user@example.com");
    expect(() => validateEmail("  ")).toThrow(AuthValidationError);
  });
});

describe("password validation", () => {
  const minPassword = "Pass0rd!";
  const maxPassword = `P0!${"a".repeat(MAX_PASSWORD_LENGTH - 3)}`;
  const otherPassword = "Different1!";

  it("requires a password within length limits", () => {
    expect(getPasswordError("")).toBe("Password is required.");
    expect(getPasswordError(null)).toBe("Password is required.");
    expect(getPasswordError("Short1!")).toBe(
      `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
    );
    expect(getPasswordError(`${maxPassword}a`)).toBe(
      `Password must be ${MAX_PASSWORD_LENGTH} characters or fewer.`,
    );
  });

  it("requires uppercase letters, numbers, and symbols", () => {
    expect(getPasswordError("pass0rd!")).toBe(
      "Password must include an uppercase letter.",
    );
    expect(getPasswordError("Password!")).toBe(
      "Password must include a number.",
    );
    expect(getPasswordError("Password1")).toBe(
      "Password must include a symbol.",
    );
  });

  it("accepts boundary lengths with required characters", () => {
    expect(minPassword).toHaveLength(MIN_PASSWORD_LENGTH);
    expect(getPasswordError(minPassword)).toBeNull();
    expect(maxPassword).toHaveLength(MAX_PASSWORD_LENGTH);
    expect(getPasswordError(maxPassword)).toBeNull();
  });

  it("tracks individual password requirements", () => {
    expect(getPasswordRequirementStatus("")).toEqual({
      length: false,
      uppercase: false,
      number: false,
      symbol: false,
    });
    expect(getPasswordRequirementStatus("Passw0rd")).toEqual({
      length: true,
      uppercase: true,
      number: true,
      symbol: false,
    });
    expect(getPasswordRequirements(minPassword)).toEqual([
      { id: "length", label: "8–128 characters", met: true },
      { id: "uppercase", label: "Uppercase letter", met: true },
      { id: "number", label: "Number", met: true },
      { id: "symbol", label: "Symbol", met: true },
    ]);
    expect(isPasswordValid(minPassword)).toBe(true);
    expect(isPasswordValid("Passw0rd")).toBe(false);
  });

  it("checks confirmation when provided", () => {
    expect(getPasswordError(minPassword, minPassword)).toBeNull();
    expect(getPasswordError(minPassword, otherPassword)).toBe(
      "Passwords do not match.",
    );
  });

  it("throws a validation error for invalid passwords", () => {
    expect(() => validatePassword("short")).toThrow(AuthValidationError);
    expect(() => validatePassword("password1!")).toThrow(AuthValidationError);
    expect(validatePassword(minPassword, minPassword)).toBe(minPassword);
  });
});

describe("profile names", () => {
  it("normalizes whitespace", () => {
    expect(normalizeProfileName("  Ada   Lovelace \n")).toBe("Ada Lovelace");
    expect(normalizeProfileName(123)).toBe("");
  });

  it("validates required and length constraints", () => {
    expect(getProfileNameError("   ")).toBe("Display name is required.");
    expect(getProfileNameError("x".repeat(MAX_PROFILE_NAME_LENGTH + 1))).toBe(
      `Display name must be ${MAX_PROFILE_NAME_LENGTH} characters or fewer.`,
    );
    expect(validateProfileName(" Ada  Lovelace ")).toBe("Ada Lovelace");
    expect(() => validateProfileName("")).toThrow(AuthValidationError);
  });
});

describe("placeholder names", () => {
  it("derives a readable name from the email local part", () => {
    expect(derivePlaceholderName("ada.lovelace@example.com")).toBe(
      "ada lovelace",
    );
    expect(derivePlaceholderName("first_last+tag@example.com")).toBe(
      "first last tag",
    );
    expect(derivePlaceholderName("@example.com")).toBe("User");
    expect(derivePlaceholderName("+_-.@example.com")).toBe("User");
    expect(
      derivePlaceholderName(`${"a".repeat(100)}@example.com`),
    ).toHaveLength(MAX_PROFILE_NAME_LENGTH);
  });
});

describe("organization roles", () => {
  it("parses single and combined roles", () => {
    expect(parseOrgRole("owner")).toBe("owner");
    expect(parseOrgRole(" admin ")).toBe("admin");
    expect(parseOrgRole("custom-role")).toBeNull();
    expect(parseOrgRole(null)).toBeNull();
    expect(parseOrgRoles("admin, member")).toEqual(["admin", "member"]);
    expect(parseOrgRoles("custom-role")).toEqual([]);
    expect(parseOrgRoles(null)).toEqual([]);
  });

  it("recognizes owners and admins as managers", () => {
    expect(isOrgOwner("owner")).toBe(true);
    expect(isOrgOwner("admin")).toBe(false);
    expect(isOrgManagerRole("owner")).toBe(true);
    expect(isOrgManagerRole("admin")).toBe(true);
    expect(isOrgManagerRole("member")).toBe(false);
    expect(isOrgManagerRole("admin,member")).toBe(true);
    expect(isOrgManagerRole(undefined)).toBe(false);
  });

  it("picks the primary role for display", () => {
    expect(getPrimaryOrgRole("member,owner")).toBe("owner");
    expect(getPrimaryOrgRole("member,admin")).toBe("admin");
    expect(getPrimaryOrgRole("member")).toBe("member");
    expect(getPrimaryOrgRole("unexpected")).toBeNull();
  });

  it("enforces role authority boundaries", () => {
    expect(canCreateWorkspace("owner")).toBe(true);
    expect(canCreateWorkspace("admin")).toBe(true);
    expect(canCreateWorkspace("member")).toBe(false);
    expect(canCreateWorkspace(null)).toBe(false);

    expect(canManageOrganizationInvitations("owner")).toBe(true);
    expect(canManageOrganizationInvitations("admin")).toBe(true);
    expect(canManageOrganizationInvitations("member")).toBe(false);

    expect(canManageOrganizationMembers("admin")).toBe(true);
    expect(canManageOrganizationAdmins("owner")).toBe(true);
    expect(canManageOrganizationAdmins("admin")).toBe(false);
    expect(canDeleteOrganization("owner")).toBe(true);
    expect(canDeleteOrganization("admin")).toBe(false);
    expect(canAssignWorkspaceAdmins("admin")).toBe(true);
    expect(canAssignWorkspaceAdmins("member")).toBe(false);
    expect(canRemoveWorkspaceAdmin("member", true)).toBe(true);
    expect(canRemoveWorkspaceAdmin("admin", false)).toBe(true);
    expect(canRemoveWorkspaceAdmin("member", false)).toBe(false);
  });

  it("grants delegated human access only through workspace-admin assignments", () => {
    expect(canAdministerWorkspace("owner", false)).toBe(true);
    expect(canAdministerWorkspace("admin", false)).toBe(true);
    expect(canAdministerWorkspace("member", true)).toBe(true);
    expect(canAdministerWorkspace("member", false)).toBe(false);
    expect(canAdministerProject("member", true)).toBe(true);
    expect(canAdministerProject("member", false)).toBe(false);
    expect(canManageTeamsInOrganization("admin", false)).toBe(true);
    expect(canManageTeamsInOrganization("member", true)).toBe(true);
    expect(canManageTeamsInOrganization("member", false)).toBe(false);
    expect(getHumanWorkspaceRole("member", true)).toBe("admin");
    expect(getHumanWorkspaceRole("member", false)).toBe("none");
    expect(getHumanProjectRole("owner", false)).toBe("admin");
    expect(getHumanProjectRole("member", false)).toBe("none");
  });
});

describe("grant roles and agent execution scope", () => {
  it("parses grant roles (editor/viewer only)", () => {
    expect(parseGrantRole("editor")).toBe("editor");
    expect(parseGrantRole("viewer")).toBe("viewer");
    expect(parseGrantRole("admin")).toBeNull();
    expect(parseGrantRole("owner")).toBeNull();
    expect(parseGrantRole(null)).toBeNull();
  });

  it("picks the highest grant role", () => {
    expect(highestGrantRole(["viewer", "editor", null])).toBe("editor");
    expect(highestGrantRole(["viewer", "editor"])).toBe("editor");
    expect(highestGrantRole([null, undefined])).toBeNull();
  });

  it("inherits workspace grants into projects and unions project grants", () => {
    expect(getEffectiveWorkspaceGrantRole(["viewer"])).toBe("viewer");
    expect(getEffectiveWorkspaceGrantRole([])).toBeNull();
    expect(getEffectiveProjectGrantRole(["viewer"], [])).toBe("viewer");
    expect(getEffectiveProjectGrantRole(["viewer"], ["editor"])).toBe("editor");
    expect(getEffectiveProjectGrantRole([], ["viewer"])).toBe("viewer");
    expect(getEffectiveProjectGrantRole([], [])).toBeNull();
  });

  it("summarizes effective project access sources and no-effect project grants", () => {
    expect(getProjectGrantAccessSummary(null, null)).toBeNull();
    expect(getProjectGrantAccessSummary("viewer", null)).toEqual({
      role: "viewer",
      source: "workspace",
      projectGrantHasNoEffect: false,
    });
    expect(getProjectGrantAccessSummary(null, "editor")).toEqual({
      role: "editor",
      source: "project",
      projectGrantHasNoEffect: false,
    });
    expect(getProjectGrantAccessSummary("viewer", "editor")).toEqual({
      role: "editor",
      source: "workspace_and_project",
      projectGrantHasNoEffect: false,
    });
    expect(getProjectGrantAccessSummary("editor", "viewer")).toEqual({
      role: "editor",
      source: "workspace_and_project",
      projectGrantHasNoEffect: true,
    });
    expect(getProjectGrantAccessSummary("editor", "editor")).toEqual({
      role: "editor",
      source: "workspace_and_project",
      projectGrantHasNoEffect: true,
    });
  });

  it("checks human workspace and project actions only for admin capability", () => {
    expect(canWorkspace("admin", "create_project")).toBe(true);
    expect(canWorkspace("admin", "manage_access")).toBe(true);
    expect(canWorkspace("none", "read")).toBe(false);
    expect(canWorkspace(null, "read")).toBe(false);

    expect(canProject("admin", "delete")).toBe(true);
    expect(canProject("admin", "manage_access")).toBe(true);
    expect(canProject("none", "read")).toBe(false);
    expect(canProject(null, "read")).toBe(false);
  });
});

describe("immutable slugs", () => {
  it("generates random non-name-based slugs", () => {
    const first = generateImmutableSlug();
    const second = generateImmutableSlug();
    expect(first).toMatch(/^[0-9a-f]{16}$/);
    expect(second).toMatch(/^[0-9a-f]{16}$/);
    expect(first).not.toBe(second);
  });
});

describe("validateEntityName", () => {
  it("normalizes whitespace and returns only the name", () => {
    expect(validateEntityName("  My   Workspace \n")).toEqual({
      name: "My Workspace",
    });
  });

  it("rejects empty or non-string names", () => {
    expect(() => validateEntityName("   ")).toThrow(EntityValidationError);
    expect(() => validateEntityName(null)).toThrow("Name is required.");
  });

  it("rejects names without letters or numbers", () => {
    expect(() => validateEntityName("!!!")).toThrow(EntityValidationError);
  });

  it("accepts Unicode-only names now that slugs are random identifiers", () => {
    expect(validateEntityName("研究開発")).toEqual({ name: "研究開発" });
    expect(validateEntityName("模型登録")).toEqual({ name: "模型登録" });
    expect(validateEntityName("Café déjà vu")).toEqual({
      name: "Café déjà vu",
    });
  });

  it("rejects names longer than the limit", () => {
    expect(() =>
      validateEntityName("a".repeat(MAX_ENTITY_NAME_LENGTH + 1)),
    ).toThrow(`Name must be ${MAX_ENTITY_NAME_LENGTH} characters or fewer.`);
  });

  it("normalizes names with tabs and repeated spaces", () => {
    expect(normalizeEntityName("  Alpha\t\tBeta  ")).toBe("Alpha Beta");
  });
});

describe("safe return paths", () => {
  it("accepts local paths and rejects external or unsafe values", () => {
    expect(getSafeReturnPath("/invitations/abc")).toBe("/invitations/abc");
    expect(getSafeReturnPath("/dashboard?tab=teams")).toBe(
      "/dashboard?tab=teams",
    );
    expect(getSafeReturnPath("https://evil.example")).toBeNull();
    expect(getSafeReturnPath("//evil.example")).toBeNull();
    expect(getSafeReturnPath("/\\evil.example")).toBeNull();
    expect(getSafeReturnPath("/api/auth/session")).toBeNull();
    expect(getSafeReturnPath(42)).toBeNull();
  });
});
