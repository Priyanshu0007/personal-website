/**
 * Unit tests for the two-step OTP <LoginForm />. `fetch` and `next-auth`
 * are mocked. The real send-otp route + authorize flow is in
 * tests/integration/flows/admin-login.test.tsx.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import LoginForm from "@/app/admin/login/LoginForm";
import { mockRouter } from "@/tests/mocks/next-navigation";
import { renderWithUser } from "@/tests/helpers/render";

const nextAuth = vi.hoisted(() => ({
  signIn: vi.fn(
    async (): Promise<{ ok: boolean; error?: string } | undefined> => ({
      ok: true,
    })
  ),
}));
vi.mock("next-auth/react", () => nextAuth);

const fetchMock = vi.fn<typeof fetch>();

const emailInput = () => screen.getByPlaceholderText("admin@example.com");
const otpInput = () => screen.getByPlaceholderText("Enter 6-digit code");

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function goToOtpStep(user: ReturnType<typeof renderWithUser>["user"]) {
  fetchMock.mockResolvedValueOnce(jsonResponse({ ok: true }));
  await user.type(emailInput(), "admin@test.dev");
  await user.click(screen.getByRole("button", { name: "Request OTP" }));
  await screen.findByRole("heading", { name: "Verify" });
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("<LoginForm />", () => {
  describe("step 1: email", () => {
    it("starts on the email step", () => {
      renderWithUser(<LoginForm />);
      expect(
        screen.getByRole("heading", { name: "Sign In" })
      ).toBeInTheDocument();
      expect(
        screen.getByText("Enter your email to receive a one-time code.")
      ).toBeInTheDocument();
      expect(emailInput()).toHaveAttribute("type", "email");
      expect(emailInput()).toBeRequired();
    });

    it("POSTs the email as JSON to /api/auth/send-otp", async () => {
      const { user } = renderWithUser(<LoginForm />);
      await goToOtpStep(user);

      expect(fetchMock).toHaveBeenCalledWith("/api/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "admin@test.dev" }),
      });
    });

    it("moves to the verification step when the OTP is sent", async () => {
      const { user } = renderWithUser(<LoginForm />);
      await goToOtpStep(user);

      expect(
        screen.getByText(/^Enter the 6-digit code sent to /)
      ).toBeInTheDocument();
      expect(otpInput()).toHaveAttribute("maxlength", "6");
      expect(otpInput()).toHaveAttribute("inputmode", "numeric");
    });

    it("shows the server's error (e.g. not authorised) and stays on step 1", async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ error: "Email not authorized" }, 403)
      );
      const { user } = renderWithUser(<LoginForm />);

      await user.type(emailInput(), "stranger@test.dev");
      await user.click(screen.getByRole("button", { name: "Request OTP" }));

      expect(
        await screen.findByText("Email not authorized")
      ).toBeInTheDocument();
      expect(
        screen.getByRole("heading", { name: "Sign In" })
      ).toBeInTheDocument();
    });

    it("falls back to a generic message when the error has no body", async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse({}, 500));
      const { user } = renderWithUser(<LoginForm />);

      await user.type(emailInput(), "admin@test.dev");
      await user.click(screen.getByRole("button", { name: "Request OTP" }));

      expect(await screen.findByText("Failed to send OTP")).toBeInTheDocument();
    });

    it("handles network failures gracefully", async () => {
      fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
      const { user } = renderWithUser(<LoginForm />);

      await user.type(emailInput(), "admin@test.dev");
      await user.click(screen.getByRole("button", { name: "Request OTP" }));

      expect(
        await screen.findByText(
          "An unexpected error occurred. Please try again."
        )
      ).toBeInTheDocument();
      expect(console.error).toHaveBeenCalled();
    });

    it("disables the form and shows 'Sending...' while waiting", async () => {
      let resolve: (r: Response) => void = () => {};
      fetchMock.mockImplementationOnce(() => new Promise((r) => (resolve = r)));
      const { user } = renderWithUser(<LoginForm />);

      await user.type(emailInput(), "admin@test.dev");
      await user.click(screen.getByRole("button", { name: "Request OTP" }));

      expect(screen.getByRole("button", { name: "Sending..." })).toBeDisabled();
      expect(emailInput()).toBeDisabled();

      resolve(jsonResponse({ ok: true }));
      await screen.findByRole("heading", { name: "Verify" });
    });

    it("does not call the API while the email is empty", async () => {
      const { user } = renderWithUser(<LoginForm />);
      await user.click(screen.getByRole("button", { name: "Request OTP" }));
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe("step 2: OTP", () => {
    it("signs in with the credentials provider without a full-page redirect", async () => {
      const { user } = renderWithUser(<LoginForm />);
      await goToOtpStep(user);

      await user.type(otpInput(), "123456");
      await user.click(screen.getByRole("button", { name: "Verify & Login" }));

      await waitFor(() =>
        expect(nextAuth.signIn).toHaveBeenCalledWith("credentials", {
          email: "admin@test.dev",
          otp: "123456",
          redirect: false,
        })
      );
    });

    it("goes to the dashboard and refreshes server data on success", async () => {
      const { user } = renderWithUser(<LoginForm />);
      await goToOtpStep(user);

      await user.type(otpInput(), "123456");
      await user.click(screen.getByRole("button", { name: "Verify & Login" }));

      await waitFor(() =>
        expect(mockRouter.push).toHaveBeenCalledWith("/admin")
      );
      expect(mockRouter.refresh).toHaveBeenCalled();
    });

    it.each([
      ["a failed sign-in", { ok: false, error: "CredentialsSignin" }],
      ["an undefined result", undefined],
    ])("shows an error for %s", async (_label, result) => {
      nextAuth.signIn.mockResolvedValueOnce(result);
      const { user } = renderWithUser(<LoginForm />);
      await goToOtpStep(user);

      await user.type(otpInput(), "000000");
      await user.click(screen.getByRole("button", { name: "Verify & Login" }));

      expect(
        await screen.findByText("Invalid OTP or expired. Please try again.")
      ).toBeInTheDocument();
      expect(mockRouter.push).not.toHaveBeenCalled();
    });

    it("limits the code to 6 characters", async () => {
      const { user } = renderWithUser(<LoginForm />);
      await goToOtpStep(user);
      await user.type(otpInput(), "123456789");
      expect(otpInput()).toHaveValue("123456");
    });

    it("lets the user go back, keeping the email and clearing errors", async () => {
      nextAuth.signIn.mockResolvedValueOnce({ ok: false });
      const { user } = renderWithUser(<LoginForm />);
      await goToOtpStep(user);
      await user.type(otpInput(), "000000");
      await user.click(screen.getByRole("button", { name: "Verify & Login" }));
      await screen.findByText(/Invalid OTP/);

      await user.click(screen.getByRole("button", { name: "Change email" }));

      expect(
        screen.getByRole("heading", { name: "Sign In" })
      ).toBeInTheDocument();
      expect(emailInput()).toHaveValue("admin@test.dev");
      expect(screen.queryByText(/Invalid OTP/)).not.toBeInTheDocument();
    });

    it("shows 'Verifying...' while signing in", async () => {
      let resolve: (v: { ok: boolean }) => void = () => {};
      nextAuth.signIn.mockImplementationOnce(
        () => new Promise((r) => (resolve = r))
      );
      const { user } = renderWithUser(<LoginForm />);
      await goToOtpStep(user);

      await user.type(otpInput(), "123456");
      await user.click(screen.getByRole("button", { name: "Verify & Login" }));

      expect(
        screen.getByRole("button", { name: "Verifying..." })
      ).toBeDisabled();
      resolve({ ok: true });
      await waitFor(() => expect(mockRouter.push).toHaveBeenCalled());
    });
  });
});
