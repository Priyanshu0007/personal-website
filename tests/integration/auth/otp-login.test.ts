/**
 * Integration: the admin OTP login flow, end to end on the server.
 *
 *   POST /api/auth/send-otp  →  OTP stored in Postgres + emailed (Resend mocked)
 *   NextAuth authorize()     →  OTP checked against Postgres, then consumed
 *
 * Only the email provider is mocked; the database is a real in-memory Postgres.
 */
import {
  describe,
  it,
  expect,
  vi,
  beforeAll,
  beforeEach,
  afterEach,
} from "vitest";
import { otps } from "@/db/schema";
import { POST as sendOtp } from "@/app/api/auth/send-otp/route";
import { authOptions } from "@/lib/auth";
import {
  getTestDb,
  seedAdmin,
  seedOtp,
  type TestDb,
} from "@/tests/helpers/test-db";
import { jsonRequest, readJson } from "@/tests/helpers/http";
import { resendSend } from "@/tests/mocks/resend";

vi.mock("@/db", () =>
  import("@/tests/helpers/test-db").then((m) => m.mockDbModule())
);
vi.mock("resend", () => import("@/tests/mocks/resend"));

type Authorize = (c: { email: string; otp: string }) => Promise<unknown>;
const authorize = (
  authOptions.providers[0] as unknown as { options: { authorize: Authorize } }
).options.authorize;

const ADMIN = { email: "admin@test.dev", name: "Portfolio Admin" };

let testDb: TestDb;

const storedOtps = () => testDb.db.select().from(otps);

/** Pulls the 6-digit code out of the email "sent" through the Resend mock. */
function codeFromLastEmail(): string {
  const html = String(resendSend.mock.calls.at(-1)?.[0]?.html ?? "");
  const code = html.match(/\b(\d{6})\b/)?.[1];
  if (!code) throw new Error("no OTP found in email");
  return code;
}

beforeAll(async () => {
  testDb = await getTestDb();
});

beforeEach(async () => {
  await testDb.reset();
  await seedAdmin(testDb.db, ADMIN);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
});

describe("OTP login flow", () => {
  it("lets an allowed admin request a code and sign in with it", async () => {
    const res = await sendOtp(
      jsonRequest("/api/auth/send-otp", { email: ADMIN.email })
    );
    expect(res.status).toBe(200);

    const code = codeFromLastEmail();
    const [stored] = await storedOtps();
    expect(stored).toMatchObject({ email: ADMIN.email, code });

    await expect(authorize({ email: ADMIN.email, otp: code })).resolves.toEqual(
      {
        id: ADMIN.email,
        name: ADMIN.name,
        email: ADMIN.email,
      }
    );
  });

  it("consumes the code: it cannot be used twice", async () => {
    await sendOtp(jsonRequest("/api/auth/send-otp", { email: ADMIN.email }));
    const code = codeFromLastEmail();

    await expect(
      authorize({ email: ADMIN.email, otp: code })
    ).resolves.not.toBeNull();
    await expect(storedOtps()).resolves.toHaveLength(0);
    await expect(
      authorize({ email: ADMIN.email, otp: code })
    ).resolves.toBeNull();
  });

  it("invalidates the previous code when a new one is requested", async () => {
    vi.spyOn(Math, "random").mockReturnValueOnce(0.1).mockReturnValueOnce(0.2);

    await sendOtp(jsonRequest("/api/auth/send-otp", { email: ADMIN.email }));
    const first = codeFromLastEmail();
    await sendOtp(jsonRequest("/api/auth/send-otp", { email: ADMIN.email }));
    const second = codeFromLastEmail();

    expect(first).not.toBe(second);
    await expect(storedOtps()).resolves.toHaveLength(1);
    await expect(
      authorize({ email: ADMIN.email, otp: first })
    ).resolves.toBeNull();
    await expect(
      authorize({ email: ADMIN.email, otp: second })
    ).resolves.not.toBeNull();
  });

  it("rejects a wrong code and keeps the real one valid", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5); // → 550000
    await sendOtp(jsonRequest("/api/auth/send-otp", { email: ADMIN.email }));

    await expect(
      authorize({ email: ADMIN.email, otp: "123456" })
    ).resolves.toBeNull();
    await expect(storedOtps()).resolves.toHaveLength(1);
    await expect(
      authorize({ email: ADMIN.email, otp: "550000" })
    ).resolves.not.toBeNull();
  });

  it("rejects a code once its 5-minute window has passed", async () => {
    await seedOtp(testDb.db, {
      email: ADMIN.email,
      code: "424242",
      expiresAt: new Date(Date.now() - 1000),
    });

    await expect(
      authorize({ email: ADMIN.email, otp: "424242" })
    ).resolves.toBeNull();
  });

  it("does not let one admin's code sign in as another email", async () => {
    await seedAdmin(testDb.db, { email: "other@test.dev", name: "Other" });
    await sendOtp(jsonRequest("/api/auth/send-otp", { email: ADMIN.email }));
    const code = codeFromLastEmail();

    await expect(
      authorize({ email: "other@test.dev", otp: code })
    ).resolves.toBeNull();
  });

  it("refuses non-admins: 403, nothing stored, no email sent", async () => {
    const res = await sendOtp(
      jsonRequest("/api/auth/send-otp", { email: "intruder@evil.dev" })
    );

    expect(res.status).toBe(403);
    expect(await readJson(res)).toEqual({ error: "Email not authorized" });
    await expect(storedOtps()).resolves.toHaveLength(0);
    expect(resendSend).not.toHaveBeenCalled();
  });

  it("refuses to authorize a non-admin even with a planted OTP row", async () => {
    await seedOtp(testDb.db, {
      email: "intruder@evil.dev",
      code: "111111",
      expiresAt: new Date(Date.now() + 60_000),
    });
    await expect(
      authorize({ email: "intruder@evil.dev", otp: "111111" })
    ).resolves.toBeNull();
  });

  it("stores the code even when the email fails, but reports the failure", async () => {
    resendSend.mockRejectedValueOnce(new Error("SMTP down"));

    const res = await sendOtp(
      jsonRequest("/api/auth/send-otp", { email: ADMIN.email })
    );

    expect(res.status).toBe(500);
    expect(await readJson(res)).toEqual({ error: "Failed to send OTP" });
    await expect(storedOtps()).resolves.toHaveLength(1);
  });
});
