export function readEnv(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

export function getAppOrigin(): string {
  return (readEnv("BETTER_AUTH_URL") ?? "http://localhost:3100").replace(
    /\/+$/,
    "",
  );
}
