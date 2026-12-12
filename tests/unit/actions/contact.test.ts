import { describe, it, expect, vi } from "vitest";
import { sendContactEmail } from "@/actions/contact";
import { resendSend, resendConstructor } from "@/tests/mocks/resend";
import { toFormData } from "@/tests/helpers/form-data";

vi.mock("resend", () => import("@/tests/mocks/resend"));

const INITIAL_STATE = { success: false, error: null };

const validForm = () =>
  toFormData({
    name: "Grace Hopper",
    email: "grace@example.com",
    message: "Let's build a compiler together!",
  });

describe("actions/contact › sendContactEmail", () => {
  it("creates the Resend client with the configured API key", async () => {
    vi.resetModules();
    await import("@/actions/contact");
    expect(resendConstructor).toHaveBeenCalledWith("re_test_key");
  });

  describe("happy path", () => {
    it("sends the email and returns success", async () => {
      await expect(
        sendContactEmail(INITIAL_STATE, validForm())
      ).resolves.toEqual({
        success: true,
        error: null,
      });
      expect(resendSend).toHaveBeenCalledTimes(1);
    });

    it("sends from/to the configured addresses with a helpful subject", async () => {
      await sendContactEmail(INITIAL_STATE, validForm());

      expect(resendSend).toHaveBeenCalledWith(
        expect.objectContaining({
          from: "noreply@test.dev",
          to: "owner@test.dev",
          subject: "New Contact Form Submission from Grace Hopper",
        })
      );
    });

    it("sets reply-to to the visitor so the owner can answer directly", async () => {
      await sendContactEmail(INITIAL_STATE, validForm());
      expect(resendSend).toHaveBeenCalledWith(
        expect.objectContaining({ replyTo: "grace@example.com" })
      );
    });

    it("includes name, email and message in the plain-text body", async () => {
      await sendContactEmail(INITIAL_STATE, validForm());
      const payload = resendSend.mock.calls[0]?.[0];
      expect(payload?.text).toBe(
        "Name: Grace Hopper\nEmail: grace@example.com\n\nMessage:\nLet's build a compiler together!"
      );
    });

    it("ignores the previous state", async () => {
      const result = await sendContactEmail(
        { success: false, error: "old error" },
        validForm()
      );
      expect(result).toEqual({ success: true, error: null });
    });
  });

  describe("validation", () => {
    it.each([
      [{ name: "G" }, "Name must be at least 2 characters."],
      [{ email: "not-an-email" }, "Invalid email address."],
      [{ message: "short" }, "Message must be at least 10 characters."],
    ])("returns the validation message for %j", async (override, message) => {
      const form = toFormData({
        name: "Grace Hopper",
        email: "grace@example.com",
        message: "Let's build a compiler together!",
        ...override,
      });

      await expect(sendContactEmail(INITIAL_STATE, form)).resolves.toEqual({
        success: false,
        error: message,
      });
      expect(resendSend).not.toHaveBeenCalled();
    });

    it("reports the FIRST issue when several fields are invalid", async () => {
      const form = toFormData({ name: "", email: "", message: "" });
      const result = await sendContactEmail(INITIAL_STATE, form);
      expect(result).toEqual({
        success: false,
        error: "Name must be at least 2 characters.",
      });
    });

    it("rejects a submission with missing fields", async () => {
      const result = await sendContactEmail(INITIAL_STATE, new FormData());
      expect(result.success).toBe(false);
      expect(result.error).toEqual(expect.any(String));
      expect(resendSend).not.toHaveBeenCalled();
    });
  });

  describe("failures", () => {
    it("returns Resend's error message when the API reports an error", async () => {
      resendSend.mockResolvedValueOnce({
        data: null,
        error: { name: "rate_limit_exceeded", message: "Too many requests" },
      });

      await expect(
        sendContactEmail(INITIAL_STATE, validForm())
      ).resolves.toEqual({
        success: false,
        error: "Too many requests",
      });
    });

    it("returns the thrown error's message when the SDK throws", async () => {
      resendSend.mockRejectedValueOnce(new Error("Network unreachable"));

      await expect(
        sendContactEmail(INITIAL_STATE, validForm())
      ).resolves.toEqual({
        success: false,
        error: "Network unreachable",
      });
    });

    it("returns a generic message for non-Error throws", async () => {
      resendSend.mockRejectedValueOnce("¯\\_(ツ)_/¯");

      await expect(
        sendContactEmail(INITIAL_STATE, validForm())
      ).resolves.toEqual({
        success: false,
        error: "An unexpected error occurred",
      });
    });
  });
});
