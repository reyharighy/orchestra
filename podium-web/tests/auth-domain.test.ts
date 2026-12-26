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
  buildPersonalOrganizationName,
  getPersonalOrganizationDisplayName,
  isPersonalOrganizationMetadata,
} from "../src/lib/auth/organization-naming";
import {
  canCreateWorkspace,
  canProject,
  canWorkspace,
  getEffectiveProjectRole,
  getEffectiveWorkspaceRole,
  getPrimaryOrgRole,
  highestScopeRole,
  isOrgManagerRole,
  parseOrgRoles,
  parseScopeRole,
} from "../src/lib/auth/permissions";
import {
  EntityValidationError,
  MAX_ENTITY_NAME_LENGTH,
  normalizeEntityName,
  slugify,
  validateEntityName,
} from "../src/lib/entities";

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

describe("personal organization naming", () => {
  it("uses the current user name when present", () => {
    expect(
      getPersonalOrganizationDisplayName({
        name: "  Ada Lovelace ",
        email: "ada@example.com",
      }),
    ).toBe("Ada Lovelace");
    expect(
      buildPersonalOrganizationName({
        name: "Ada Lovelace",
        email: "ada@example.com",
      }),
    ).toBe("Ada Lovelace's Organization");
  });

  it("falls back to email when the name is missing or blank", () => {
    expect(
      getPersonalOrganizationDisplayName({
        name: "   ",
        email: "ada@example.com",
      }),
    ).toBe("ada@example.com");
    expect(
      buildPersonalOrganizationName({
        name: null,
        email: "ada@example.com",
      }),
    ).toBe("ada@example.com's Organization");
    expect(getPersonalOrganizationDisplayName({})).toBe("Personal");
  });

  it("recognizes personal organization metadata", () => {
    expect(isPersonalOrganizationMetadata('{"personal":true}')).toBe(true);
    expect(isPersonalOrganizationMetadata('{"personal":false}')).toBe(false);
    expect(isPersonalOrganizationMetadata("not-json")).toBe(false);
    expect(isPersonalOrganizationMetadata(null)).toBe(false);
  });
});

describe("organization roles", () => {
  it("parses single and combined roles", () => {
    expect(parseOrgRoles("owner")).toEqual(["owner"]);
    expect(parseOrgRoles("admin, member")).toEqual(["admin", "member"]);
    expect(parseOrgRoles("custom-role")).toEqual([]);
    expect(parseOrgRoles(null)).toEqual([]);
  });

  it("recognizes owners and admins as managers", () => {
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

  it("only allows workspace creation by organization managers", () => {
    expect(canCreateWorkspace("owner")).toBe(true);
    expect(canCreateWorkspace("admin")).toBe(true);
    expect(canCreateWorkspace("member")).toBe(false);
    expect(canCreateWorkspace(null)).toBe(false);
  });
});

describe("scope roles", () => {
  it("parses scope roles", () => {
    expect(parseScopeRole("admin")).toBe("admin");
    expect(parseScopeRole("editor")).toBe("editor");
    expect(parseScopeRole("viewer")).toBe("viewer");
    expect(parseScopeRole("owner")).toBeNull();
  });

  it("picks the highest role", () => {
    expect(highestScopeRole(["viewer", "editor", null])).toBe("editor");
    expect(highestScopeRole(["viewer", "admin", "editor"])).toBe("admin");
    expect(highestScopeRole([null, undefined])).toBeNull();
  });

  it("gives organization managers implicit admin access", () => {
    expect(getEffectiveWorkspaceRole("owner", [])).toBe("admin");
    expect(getEffectiveWorkspaceRole("admin", [])).toBe("admin");
    expect(getEffectiveWorkspaceRole("member", ["viewer"])).toBe("viewer");
    expect(getEffectiveWorkspaceRole("member", [])).toBeNull();
  });

  it("inherits workspace grants into projects and unions project grants", () => {
    expect(getEffectiveProjectRole("member", ["viewer"], [])).toBe("viewer");
    expect(getEffectiveProjectRole("member", ["viewer"], ["editor"])).toBe(
      "editor",
    );
    expect(getEffectiveProjectRole("member", ["admin"], ["viewer"])).toBe(
      "admin",
    );
    expect(getEffectiveProjectRole("member", [], ["viewer"])).toBe("viewer");
    expect(getEffectiveProjectRole("member", [], [])).toBeNull();
    expect(getEffectiveProjectRole("admin", [], [])).toBe("admin");
  });

  it("checks workspace actions by role", () => {
    expect(canWorkspace("admin", "create_project")).toBe(true);
    expect(canWorkspace("editor", "create_project")).toBe(true);
    expect(canWorkspace("editor", "delete")).toBe(false);
    expect(canWorkspace("viewer", "create_project")).toBe(false);
    expect(canWorkspace("viewer", "read")).toBe(true);
    expect(canWorkspace(null, "read")).toBe(false);
  });

  it("checks project actions by role", () => {
    expect(canProject("admin", "delete")).toBe(true);
    expect(canProject("editor", "update")).toBe(true);
    expect(canProject("editor", "delete")).toBe(false);
    expect(canProject("viewer", "update")).toBe(false);
    expect(canProject("viewer", "read")).toBe(true);
    expect(canProject(null, "read")).toBe(false);
  });
});

describe("slugify", () => {
  it("normalizes names into URL-safe slugs", () => {
    expect(slugify("  Research & Models  ")).toBe("research-models");
    expect(slugify("Café déjà vu")).toBe("cafe-deja-vu");
    expect(slugify("---")).toBe("");
    expect(slugify("A".repeat(100))).toHaveLength(48);
  });
});

describe("validateEntityName", () => {
  it("normalizes whitespace and returns a slug", () => {
    expect(validateEntityName("  My   Workspace \n")).toEqual({
      name: "My Workspace",
      slug: "my-workspace",
    });
  });

  it("rejects empty or non-string names", () => {
    expect(() => validateEntityName("   ")).toThrow(EntityValidationError);
    expect(() => validateEntityName(null)).toThrow("Name is required.");
  });

  it("rejects names without letters or numbers", () => {
    expect(() => validateEntityName("!!!")).toThrow(EntityValidationError);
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
