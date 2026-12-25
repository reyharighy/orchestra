import { describe, expect, it } from "vitest";

import {
  EntityValidationError,
  MAX_ENTITY_NAME_LENGTH,
  normalizeEntityName,
  slugify,
  validateEntityName,
} from "../src/lib/entities";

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
