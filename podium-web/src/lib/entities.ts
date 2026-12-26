export const MAX_ENTITY_NAME_LENGTH = 80;

export class EntityValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EntityValidationError";
  }
}

export function normalizeEntityName(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

export function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/g, "");
}

export function validateEntityName(value: unknown): {
  name: string;
  slug: string;
} {
  if (typeof value !== "string") {
    throw new EntityValidationError("Name is required.");
  }

  const name = normalizeEntityName(value);
  if (!name) {
    throw new EntityValidationError("Name is required.");
  }

  if (name.length > MAX_ENTITY_NAME_LENGTH) {
    throw new EntityValidationError(
      `Name must be ${MAX_ENTITY_NAME_LENGTH} characters or fewer.`,
    );
  }

  const slug = slugify(name);
  if (!slug) {
    throw new EntityValidationError(
      "Name must include at least one letter or number.",
    );
  }

  return { name, slug };
}
