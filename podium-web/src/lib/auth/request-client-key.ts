import { headers } from "next/headers";

export async function getRequestClientKey(): Promise<string> {
  try {
    const requestHeaders = await headers();
    const direct =
      requestHeaders.get("cf-connecting-ip") ?? requestHeaders.get("x-real-ip");
    if (direct?.trim()) return direct.trim();

    const forwarded = requestHeaders.get("x-forwarded-for");
    if (forwarded) {
      const parts = forwarded
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean);
      const last = parts.at(-1);
      if (last) return last;
    }
  } catch {
    // Headers are unavailable outside a request context.
  }

  return "local";
}
