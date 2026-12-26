export function getOAuthProviderIds(
  accounts: Array<{ providerId: string }>,
): string[] {
  return Array.from(
    new Set(
      accounts
        .map((row) => row.providerId)
        .filter((providerId) => providerId !== "credential"),
    ),
  ).sort();
}
