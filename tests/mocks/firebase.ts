/**
 * Test double for `@/lib/firebase` (our wrapper around the Firebase SDK).
 *
 *   vi.mock("@/lib/firebase", () => import("@/tests/mocks/firebase"));
 *   import { trackEvent } from "@/tests/mocks/firebase";
 */
import { vi } from "vitest";

export const app = { name: "[TEST]" };
export const analytics: Promise<unknown> | null = null;
export const trackEvent = vi.fn(
  async (_eventName: string, _eventParams?: Record<string, unknown>) => {}
);
