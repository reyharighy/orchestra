import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function tokenMatches(storedHash: string, token: string): boolean {
  const expected = Buffer.from(storedHash, "utf8");
  const actual = Buffer.from(hashToken(token), "utf8");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export type TokenValidationStatus =
  "valid" | "invalid" | "expired" | "already_registered";
