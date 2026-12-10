/**
 * Test double for the `resend` SDK. No email ever leaves the test process.
 *
 *   vi.mock("resend", () => import("@/tests/mocks/resend"));
 *   import { resendSend, resendConstructor } from "@/tests/mocks/resend";
 *
 *   resendSend.mockResolvedValueOnce({ data: null, error: { name: "x", message: "Quota exceeded" } });
 *   expect(resendSend).toHaveBeenCalledWith(expect.objectContaining({ to: "owner@test.dev" }));
 */
import { vi } from "vitest";

export type ResendSendResult = {
  data: { id: string } | null;
  error: { name: string; message: string } | null;
};

export const resendSend = vi.fn(
  async (_payload: Record<string, unknown>): Promise<ResendSendResult> => ({
    data: { id: "email_test_id" },
    error: null,
  })
);

export const resendConstructor = vi.fn();

export class Resend {
  emails = { send: resendSend };

  constructor(apiKey?: string) {
    resendConstructor(apiKey);
  }
}
