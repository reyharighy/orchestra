import { describe, expect, it } from "vitest";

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
