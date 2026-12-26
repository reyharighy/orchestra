import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { proxy } from "../src/proxy";

function request(path: string, options: { cookie?: string } = {}) {
  return new NextRequest(`https://podium.test${path}`, {
    headers: options.cookie ? { cookie: options.cookie } : undefined,
  });
}

const SESSION_COOKIE = "better-auth.session_token=test-session";
const SECURE_SESSION_COOKIE = "__Secure-better-auth.session_token=test-session";

describe("proxy", () => {
  it("redirects unauthenticated dashboard and profile requests to sign-in", () => {
    for (const path of [
      "/dashboard",
      "/dashboard/anything",
      "/profile",
      "/profile/set-password",
    ]) {
      const response = proxy(request(path));
      expect(response.status).toBe(307);
      expect(response.headers.get("location")).toBe(
        "https://podium.test/sign-in-or-create",
      );
    }
  });

  it("does not redirect sign-in based on cookie presence alone", () => {
    for (const cookie of [SESSION_COOKIE, SECURE_SESSION_COOKIE]) {
      const response = proxy(request("/sign-in-or-create", { cookie }));
      expect(response.status).toBe(200);
      expect(response.headers.get("x-middleware-next")).toBe("1");
    }
  });

  it("allows authenticated requests to protected routes", () => {
    for (const path of ["/dashboard", "/profile", "/profile/set-password"]) {
      const response = proxy(request(path, { cookie: SESSION_COOKIE }));
      expect(response.status).toBe(200);
      expect(response.headers.get("x-middleware-next")).toBe("1");
    }
  });

  it("allows unauthenticated requests to sign-in", () => {
    const response = proxy(request("/sign-in-or-create"));
    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });
});
