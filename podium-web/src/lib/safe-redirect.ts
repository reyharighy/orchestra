export function getSafeReturnPath(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const path = value.trim();
  if (!path.startsWith("/") || path.startsWith("//")) return null;
  if (path.includes("\\") || /[\u0000-\u001f\u007f]/.test(path)) return null;
  if (path.startsWith("/api/") || path === "/api") return null;
  return path;
}
