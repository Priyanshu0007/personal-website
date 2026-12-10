import { describe, it, expect, vi } from "vitest";

const withAuth = vi.hoisted(() =>
  vi.fn((options: unknown) => ({ __proxy: true, options }))
);
vi.mock("next-auth/middleware", () => ({ withAuth }));

const proxyModule = await import("@/proxy");

describe("proxy (admin route protection)", () => {
  it("wraps the app with NextAuth's withAuth, using the custom login page", () => {
    // withAuth runs at import time (its call log is cleared before each test),
    // so assert on what it returned: our stub echoes the options it received.
    expect(proxyModule.default).toEqual({
      __proxy: true,
      options: { pages: { signIn: "/admin/login" } },
    });
  });

  it("only runs on the admin dashboard route", () => {
    expect(proxyModule.config.matcher).toEqual(["/admin"]);
  });

  it("does not match the login page (otherwise login would loop)", () => {
    expect(proxyModule.config.matcher).not.toContain("/admin/login");
    expect(proxyModule.config.matcher.some((m) => m.includes(":path"))).toBe(
      false
    );
  });
});
