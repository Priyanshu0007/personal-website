/**
 * Integration: an admin signs in through the real <LoginForm />.
 *
 *   - `fetch("/api/auth/send-otp")` is routed to the real Route Handler.
 *   - `signIn("credentials")` is routed to the real NextAuth `authorize()`.
 *   - Both use a real in-memory Postgres; only Resend (email) is mocked.
 *
 * The admin "reads" the code from the email captured by the Resend mock.
 */
import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import LoginForm from "@/app/admin/login/LoginForm";
import { POST as sendOtpRoute } from "@/app/api/auth/send-otp/route";
import { authOptions } from "@/lib/auth";
import { getTestDb, seedAdmin, type TestDb } from "@/tests/helpers/test-db";
import { mockRouter } from "@/tests/mocks/next-navigation";
import { resendSend } from "@/tests/mocks/resend";
import { renderWithUser } from "@/tests/helpers/render";
import { jsonRequest } from "@/tests/helpers/http";

vi.mock("@/db", () =>
  import("@/tests/helpers/test-db").then((m) => m.mockDbModule())
);
vi.mock("resend", () => import("@/tests/mocks/resend"));

// signIn("credentials", ...) → the real authorize() from authOptions.
vi.mock("next-auth/react", () => ({
  signIn: async (
    _provider: string,
    credentials: { email: string; otp: string }
  ) => {
    const { authOptions: options } = await import("@/lib/auth");
    const provider = options.providers[0] as unknown as {
      options: { authorize: (c: unknown) => Promise<unknown> };
    };
    const user = await provider.options.authorize(credentials);
    return user
      ? { ok: true, error: undefined }
      : { ok: false, error: "CredentialsSignin" };
  },
}));

const ADMIN = { email: "admin@test.dev", name: "Site Admin" };

let testDb: TestDb;

function codeFromLastEmail(): string {
  const html = String(resendSend.mock.calls.at(-1)?.[0]?.html ?? "");
  const code = html.match(/\b(\d{6})\b/)?.[1];
  if (!code) throw new Error("no OTP email captured");
  return code;
}

beforeAll(async () => {
  testDb = await getTestDb();
});

beforeEach(async () => {
  await testDb.reset();
  await seedAdmin(testDb.db, ADMIN);
  // Route the browser's fetch to the real route handler.
  vi.stubGlobal("fetch", async (input: string, init: RequestInit) => {
    if (input !== "/api/auth/send-otp")
      throw new Error(`Unexpected fetch: ${input}`);
    return sendOtpRoute(jsonRequest(input, JSON.parse(String(init.body))));
  });
  expect(authOptions.pages?.signIn).toBe("/admin/login");
});

describe("Admin login flow", () => {
  it("signs in with the emailed one-time code and lands on /admin", async () => {
    const { user } = renderWithUser(<LoginForm />);

    await user.type(
      screen.getByPlaceholderText("admin@example.com"),
      ADMIN.email
    );
    await user.click(screen.getByRole("button", { name: "Request OTP" }));
    await screen.findByRole("heading", { name: "Verify" });

    expect(resendSend).toHaveBeenCalledWith(
      expect.objectContaining({ to: ADMIN.email })
    );
    await user.type(
      screen.getByPlaceholderText("Enter 6-digit code"),
      codeFromLastEmail()
    );
    await user.click(screen.getByRole("button", { name: "Verify & Login" }));

    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith("/admin"));
    expect(mockRouter.refresh).toHaveBeenCalled();
  });

  it("blocks an email that is not on the allow-list", async () => {
    const { user } = renderWithUser(<LoginForm />);

    await user.type(
      screen.getByPlaceholderText("admin@example.com"),
      "intruder@evil.dev"
    );
    await user.click(screen.getByRole("button", { name: "Request OTP" }));

    expect(await screen.findByText("Email not authorized")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Sign In" })
    ).toBeInTheDocument();
    expect(resendSend).not.toHaveBeenCalled();
  });

  it("rejects a wrong code and accepts the right one on retry", async () => {
    const { user } = renderWithUser(<LoginForm />);

    await user.type(
      screen.getByPlaceholderText("admin@example.com"),
      ADMIN.email
    );
    await user.click(screen.getByRole("button", { name: "Request OTP" }));
    await screen.findByRole("heading", { name: "Verify" });
    const realCode = codeFromLastEmail();
    const wrongCode = realCode === "000000" ? "111111" : "000000";

    const otp = screen.getByPlaceholderText("Enter 6-digit code");
    await user.type(otp, wrongCode);
    await user.click(screen.getByRole("button", { name: "Verify & Login" }));
    expect(
      await screen.findByText("Invalid OTP or expired. Please try again.")
    ).toBeInTheDocument();
    expect(mockRouter.push).not.toHaveBeenCalled();

    await user.clear(otp);
    await user.type(otp, realCode);
    await user.click(screen.getByRole("button", { name: "Verify & Login" }));
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith("/admin"));
  });

  it("requesting a new code (Change Email → Request OTP) invalidates the old one", async () => {
    const { user } = renderWithUser(<LoginForm />);
    const requestCode = async () => {
      await user.click(screen.getByRole("button", { name: "Request OTP" }));
      await screen.findByRole("heading", { name: "Verify" });
      return codeFromLastEmail();
    };

    await user.type(
      screen.getByPlaceholderText("admin@example.com"),
      ADMIN.email
    );
    vi.spyOn(Math, "random").mockReturnValueOnce(0.1).mockReturnValueOnce(0.9);
    const oldCode = await requestCode();
    await user.click(screen.getByRole("button", { name: "← Change Email" }));
    const newCode = await requestCode();
    expect(newCode).not.toBe(oldCode);

    await user.type(screen.getByPlaceholderText("Enter 6-digit code"), oldCode);
    await user.click(screen.getByRole("button", { name: "Verify & Login" }));

    expect(await screen.findByText(/Invalid OTP/)).toBeInTheDocument();
  });
});
