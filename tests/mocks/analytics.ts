/**
 * Test double for `@/lib/analytics`.
 *
 * Keeps the real `AnalyticsEvents` constants (so tests assert on the same
 * event names the app uses) and replaces `trackUserAction` with a spy.
 *
 *   vi.mock("@/lib/analytics", () => import("@/tests/mocks/analytics"));
 *   import { trackUserAction } from "@/tests/mocks/analytics";
 *   import { AnalyticsEvents } from "@/lib/analytics";
 */
import { vi } from "vitest";

// The real module is loaded only for its constants. With the test env, the
// Firebase config is empty, so the real `@/lib/firebase` never starts analytics.
const actual =
  await vi.importActual<typeof import("@/lib/analytics")>("@/lib/analytics");

export const AnalyticsEvents = actual.AnalyticsEvents;

export const trackUserAction = vi.fn(
  (
    _eventName: (typeof actual.AnalyticsEvents)[keyof typeof actual.AnalyticsEvents],
    _params?: Record<string, string | number | boolean>
  ) => {}
);
