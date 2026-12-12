import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  AnalyticsEvents,
  trackEvent as trackFirebaseEvent,
  trackUserAction,
} from "@/lib/analytics";
import { trackEvent } from "@/tests/mocks/firebase";

vi.mock("@/lib/firebase", () => import("@/tests/mocks/firebase"));

describe("lib/analytics", () => {
  describe("AnalyticsEvents", () => {
    it("uses unique event names", () => {
      const names = Object.values(AnalyticsEvents);
      expect(new Set(names).size).toBe(names.length);
    });

    it("uses snake_case names that fit GA4 limits (≤ 40 chars)", () => {
      for (const name of Object.values(AnalyticsEvents)) {
        expect(name).toMatch(/^[a-z][a-z0-9_]*$/);
        expect(name.length).toBeLessThanOrEqual(40);
      }
    });

    it("maps each SCREAMING_CASE key to its snake_case value", () => {
      for (const [key, value] of Object.entries(AnalyticsEvents)) {
        expect(value).toBe(key.toLowerCase());
      }
    });
  });

  describe("trackUserAction", () => {
    describe("in Node (no window)", () => {
      it("forwards the event and params to Firebase", async () => {
        trackUserAction(AnalyticsEvents.PROJECT_VIEW, { project_slug: "abc" });
        await vi.waitFor(() =>
          expect(trackEvent).toHaveBeenCalledWith("project_view", {
            project_slug: "abc",
          })
        );
      });

      it("forwards events without params", async () => {
        trackUserAction(AnalyticsEvents.RESUME_VIEW);
        await vi.waitFor(() =>
          expect(trackEvent).toHaveBeenCalledWith("resume_view", undefined)
        );
      });
    });

    describe("in the browser", () => {
      let clarity: ReturnType<typeof vi.fn>;

      beforeEach(() => {
        clarity = vi.fn();
        vi.stubGlobal("window", { clarity });
      });

      it("fires a Clarity custom event", () => {
        trackUserAction(AnalyticsEvents.THEME_TOGGLE);
        expect(clarity).toHaveBeenCalledWith("event", "theme_toggle");
      });

      it("sets every param as a Clarity tag, stringifying values", () => {
        trackUserAction(AnalyticsEvents.CONTACT_FORM_ERROR, {
          error_message: "Boom",
          attempt: 3,
          is_mobile: true,
        });

        expect(clarity).toHaveBeenNthCalledWith(
          1,
          "event",
          "contact_form_error"
        );
        expect(clarity).toHaveBeenCalledWith("set", "error_message", "Boom");
        expect(clarity).toHaveBeenCalledWith("set", "attempt", "3");
        expect(clarity).toHaveBeenCalledWith("set", "is_mobile", "true");
        expect(clarity).toHaveBeenCalledTimes(4);
      });

      it("still tracks with Firebase alongside Clarity", async () => {
        trackUserAction(AnalyticsEvents.BLOG_VIEW, { platform: "Medium" });
        await vi.waitFor(() =>
          expect(trackEvent).toHaveBeenCalledWith("blog_view", {
            platform: "Medium",
          })
        );
      });

      it("skips Clarity when the script has not loaded", async () => {
        vi.stubGlobal("window", {});
        expect(() =>
          trackUserAction(AnalyticsEvents.NAV_LINK_CLICK)
        ).not.toThrow();
        await vi.waitFor(() =>
          expect(trackEvent).toHaveBeenCalledWith("nav_link_click", undefined)
        );
      });
    });
  });

  describe("trackEvent", () => {
    it("loads Firebase on demand and logs through it", async () => {
      await trackFirebaseEvent("page_view", { page_path: "/" });
      expect(trackEvent).toHaveBeenCalledWith("page_view", { page_path: "/" });
    });

    it("swallows a Firebase failure: analytics is best-effort", async () => {
      trackEvent.mockRejectedValueOnce(new Error("blocked"));
      await expect(trackFirebaseEvent("page_view")).resolves.toBeUndefined();
    });
  });
});
