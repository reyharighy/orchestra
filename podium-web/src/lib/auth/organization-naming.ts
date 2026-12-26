export function getPersonalOrganizationDisplayName(user: {
  name?: string | null;
  email?: string | null;
}): string {
  const name = user.name?.trim();
  if (name) return name;
  const email = user.email?.trim();
  if (email) return email;
  return "Personal";
}

export function buildPersonalOrganizationName(user: {
  name?: string | null;
  email?: string | null;
}): string {
  return `${getPersonalOrganizationDisplayName(user)}'s Organization`;
}

export function isPersonalOrganizationMetadata(
  metadata: string | null | undefined,
): boolean {
  if (!metadata) return false;
  try {
    const parsed = JSON.parse(metadata) as { personal?: unknown };
    return parsed.personal === true;
  } catch {
    return false;
  }
}
