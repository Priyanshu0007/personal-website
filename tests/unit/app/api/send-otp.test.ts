/**
 * Unit tests for POST /api/auth/send-otp. The database and Resend are mocked.
 * The full OTP login flow against a real database is in
 * tests/integration/auth/otp-login.test.ts.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { dbMock } from "@/tests/mocks/db";
import { resendSend } from "@/tests/mocks/resend";
import { allowedAdmins, otps } from "@/db/schema";
import { jsonRequest, readJson } from "@/tests/helpers/http";
import { POST } from "@/app/api/auth/send-otp/route";

vi.mock("@/db", () =>
  import("@/tests/mocks/db").then((m) => ({ db: m.dbMock.db }))
);
vi.mock("resend", () => import("@/tests/mocks/resend"));
vi.mock("drizzle-orm", async (importOriginal) =>
  (await import("@/tests/mocks/db")).withInspectableOperators(
    await importOriginal()
  )
);

const ADMIN = { email: "admin@test.dev", name: "Admin" };
const NOW = new Date("2026-01-01T10:00:00.000Z");

function sendOtp(email: string) {
  return POST(jsonRequest("/api/auth/send-otp", { email }));
}

beforeEach(() => {
  dbMock.reset();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
});

describe("POST /api/auth/send-otp", () => {
  describe("allow-list", () => {
    it("responds 403 for an email that is not an admin", async () => {
      dbMock.queueResult("select", []);

      const res = await sendOtp("stranger@test.dev");

      expect(res.status).toBe(403);
      expect(await readJson(res)).toEqual({ error: "Email not authorized" });
      expect(dbMock.lastChain("select").from).toHaveBeenCalledWith(
        allowedAdmins
      );
      expect(dbMock.lastChain("select").where).toHaveBeenCalledWith({
        op: "eq",
        column: allowedAdmins.email,
        value: "stranger@test.dev",
      });
    });

    it("never creates an OTP or sends an email for unknown addresses", async () => {
      dbMock.queueResult("select", []);
      await sendOtp("stranger@test.dev");

      expect(dbMock.db.insert).not.toHaveBeenCalled();
      expect(dbMock.db.delete).not.toHaveBeenCalled();
      expect(resendSend).not.toHaveBeenCalled();
    });
  });

  describe("for an allowed admin", () => {
    beforeEach(() => {
      dbMock.queueResult("select", [ADMIN]);
    });

    it("responds 200 { ok: true }", async () => {
      const res = await sendOtp(ADMIN.email);
      expect(res.status).toBe(200);
      expect(await readJson(res)).toEqual({ ok: true });
    });

    it("replaces any previous OTPs for that email (delete, then insert)", async () => {
      await sendOtp(ADMIN.email);

      expect(dbMock.db.delete).toHaveBeenCalledWith(otps);
      expect(dbMock.lastChain("delete").where).toHaveBeenCalledWith({
        op: "eq",
        column: otps.email,
        value: ADMIN.email,
      });
      expect(dbMock.db.insert).toHaveBeenCalledWith(otps);

      const deleteOrder = dbMock.db.delete.mock.invocationCallOrder[0] ?? 0;
      const insertOrder = dbMock.db.insert.mock.invocationCallOrder[0] ?? 0;
      expect(deleteOrder).toBeLessThan(insertOrder);
    });

    it("stores a 6-digit code that expires in exactly 5 minutes", async () => {
      await sendOtp(ADMIN.email);

      const stored = dbMock.lastChain("insert").values.mock.calls[0]?.[0];
      expect(stored.email).toBe(ADMIN.email);
      expect(stored.code).toMatch(/^\d{6}$/);
      expect(stored.expiresAt).toEqual(new Date(NOW.getTime() + 5 * 60 * 1000));
    });

    it.each([
      [0, "100000"],
      [0.5, "550000"],
      [0.9999999, "999999"],
    ])(
      "derives the code from Math.random()=%f → %s (always 6 digits)",
      async (random, code) => {
        vi.spyOn(Math, "random").mockReturnValue(random);
        await sendOtp(ADMIN.email);
        expect(dbMock.lastChain("insert").values.mock.calls[0]?.[0].code).toBe(
          code
        );
      }
    );

    it("emails the same code to the admin", async () => {
      vi.spyOn(Math, "random").mockReturnValue(0.123456);
      await sendOtp(ADMIN.email);

      expect(resendSend).toHaveBeenCalledTimes(1);
      const email = resendSend.mock.calls[0]?.[0];
      expect(email).toMatchObject({
        from: "noreply@test.dev",
        to: ADMIN.email,
        subject: "Your admin login OTP",
      });
      expect(email?.html).toContain("211110");
      expect(email?.html).toContain("expires in 5 minutes");
    });
  });

  describe("failures", () => {
    it("responds 500 'Failed to send OTP' when the email provider throws", async () => {
      dbMock.queueResult("select", [ADMIN]);
      resendSend.mockRejectedValueOnce(new Error("SMTP down"));

      const res = await sendOtp(ADMIN.email);

      expect(res.status).toBe(500);
      expect(await readJson(res)).toEqual({ error: "Failed to send OTP" });
      expect(console.error).toHaveBeenCalledWith(
        "send-otp error:",
        expect.any(Error)
      );
    });

    it("explains a missing table (Postgres 42P01) during OTP storage", async () => {
      dbMock.queueResult("select", [ADMIN]);
      dbMock.queueError(
        "delete",
        Object.assign(new Error("relation does not exist"), { code: "42P01" })
      );

      const res = await sendOtp(ADMIN.email);

      expect(res.status).toBe(500);
      expect(await readJson(res)).toEqual({
        error: "Database not initialized – allowed_admins table missing",
      });
    });

    it("rejects (500 from Next) when the allow-list lookup itself fails", async () => {
      dbMock.queueError("select", new Error("connection refused"));
      await expect(sendOtp(ADMIN.email)).rejects.toThrow("connection refused");
    });

    it("rejects malformed JSON bodies", async () => {
      const req = jsonRequest("/api/auth/send-otp", null, {
        body: "{not json",
      });
      await expect(POST(req)).rejects.toThrow();
    });
  });
});
