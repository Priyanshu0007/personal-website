/**
 * Unit tests for the NextAuth configuration and the OTP `authorize` step.
 * The database is a scripted mock. The full flow against a real database
 * is in tests/integration/auth/otp-login.test.ts.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { dbMock } from "@/tests/mocks/db";
import { allowedAdmins, otps } from "@/db/schema";

vi.mock("@/db", () =>
  import("@/tests/mocks/db").then((m) => ({ db: m.dbMock.db }))
);
vi.mock("drizzle-orm", async (importOriginal) =>
  (await import("@/tests/mocks/db")).withInspectableOperators(
    await importOriginal()
  )
);

const { authOptions } = await import("@/lib/auth");

type Credentials = { email?: string; otp?: string } | undefined;
type Authorize = (credentials: Credentials) => Promise<unknown>;

function getAuthorize(): Authorize {
  const provider = authOptions.providers[0] as unknown as {
    options: { authorize: Authorize };
  };
  return provider.options.authorize;
}

const ADMIN = { email: "admin@test.dev", name: "Admin User" };
const inFuture = () => new Date(Date.now() + 60_000);
const inPast = () => new Date(Date.now() - 60_000);

beforeEach(() => {
  dbMock.reset();
});

describe("lib/auth", () => {
  describe("authOptions", () => {
    it("configures a single credentials provider named OTP", () => {
      expect(authOptions.providers).toHaveLength(1);
      const provider = authOptions.providers[0] as unknown as {
        id: string;
        type: string;
        options: { name: string; credentials: Record<string, unknown> };
      };
      expect(provider.id).toBe("credentials");
      expect(provider.type).toBe("credentials");
      expect(provider.options.name).toBe("OTP");
      expect(Object.keys(provider.options.credentials)).toEqual([
        "email",
        "otp",
      ]);
    });

    it("sends unauthenticated users to the custom admin login page", () => {
      expect(authOptions.pages?.signIn).toBe("/admin/login");
    });

    it("uses stateless JWT sessions", () => {
      expect(authOptions.session?.strategy).toBe("jwt");
    });

    it("uses NEXTAUTH_SECRET from the environment", () => {
      expect(authOptions.secret).toBe("test-nextauth-secret");
    });

    it("falls back to a development secret when NEXTAUTH_SECRET is empty", async () => {
      vi.stubEnv("NEXTAUTH_SECRET", "");
      vi.resetModules();
      const fresh = await import("@/lib/auth");
      expect(fresh.authOptions.secret).toBe(
        "fallback_secret_for_development_only_12345"
      );
    });
  });

  describe("authorize()", () => {
    it.each<[string, Credentials]>([
      ["no credentials", undefined],
      ["a missing email", { otp: "123456" }],
      ["a missing otp", { email: ADMIN.email }],
      ["empty strings", { email: "", otp: "" }],
    ])(
      "rejects %s without touching the database",
      async (_label, credentials) => {
        await expect(getAuthorize()(credentials)).resolves.toBeNull();
        expect(dbMock.db.select).not.toHaveBeenCalled();
      }
    );

    it("rejects an email that is not on the allow-list", async () => {
      dbMock.queueResult("select", []);

      await expect(
        getAuthorize()({ email: "intruder@evil.dev", otp: "123456" })
      ).resolves.toBeNull();

      expect(dbMock.lastChain("select").from).toHaveBeenCalledWith(
        allowedAdmins
      );
      expect(dbMock.lastChain("select").where).toHaveBeenCalledWith({
        op: "eq",
        column: allowedAdmins.email,
        value: "intruder@evil.dev",
      });
      expect(dbMock.db.select).toHaveBeenCalledTimes(1);
    });

    it("rejects an OTP that does not match", async () => {
      dbMock.queueResult("select", [ADMIN], []);

      await expect(
        getAuthorize()({ email: ADMIN.email, otp: "000000" })
      ).resolves.toBeNull();

      const otpQuery = dbMock.lastChain("select");
      expect(otpQuery.from).toHaveBeenCalledWith(otps);
      expect(otpQuery.where).toHaveBeenCalledWith({
        op: "and",
        conditions: [
          { op: "eq", column: otps.email, value: ADMIN.email },
          { op: "eq", column: otps.code, value: "000000" },
        ],
      });
      expect(dbMock.db.delete).not.toHaveBeenCalled();
    });

    it("rejects an expired OTP and does not consume it", async () => {
      dbMock.queueResult(
        "select",
        [ADMIN],
        [{ email: ADMIN.email, code: "123456", expiresAt: inPast() }]
      );

      await expect(
        getAuthorize()({ email: ADMIN.email, otp: "123456" })
      ).resolves.toBeNull();
      expect(dbMock.db.delete).not.toHaveBeenCalled();
    });

    it("accepts a valid OTP and returns the session user", async () => {
      dbMock.queueResult(
        "select",
        [ADMIN],
        [{ email: ADMIN.email, code: "123456", expiresAt: inFuture() }]
      );

      await expect(
        getAuthorize()({ email: ADMIN.email, otp: "123456" })
      ).resolves.toEqual({
        id: ADMIN.email,
        name: ADMIN.name,
        email: ADMIN.email,
      });
    });

    it("consumes every OTP for that email after a successful login", async () => {
      dbMock.queueResult(
        "select",
        [ADMIN],
        [{ email: ADMIN.email, code: "123456", expiresAt: inFuture() }]
      );

      await getAuthorize()({ email: ADMIN.email, otp: "123456" });

      expect(dbMock.db.delete).toHaveBeenCalledWith(otps);
      expect(dbMock.lastChain("delete").where).toHaveBeenCalledWith({
        op: "eq",
        column: otps.email,
        value: ADMIN.email,
      });
    });

    it("propagates database failures (NextAuth reports a sign-in error)", async () => {
      dbMock.queueError("select", new Error("db down"));
      await expect(
        getAuthorize()({ email: ADMIN.email, otp: "123456" })
      ).rejects.toThrow("db down");
    });
  });
});
