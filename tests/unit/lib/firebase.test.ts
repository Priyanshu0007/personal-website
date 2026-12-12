/**
 * lib/firebase sets Firebase up when the module loads, so each test mocks
 * the SDK, stubs the environment and imports a fresh copy of the module.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const sdk = vi.hoisted(() => ({
  initializeApp: vi.fn((config: unknown) => ({ name: "[DEFAULT]", config })),
  getApps: vi.fn((): unknown[] => []),
  getAnalytics: vi.fn((app: unknown) => ({ app, kind: "analytics" })),
  isSupported: vi.fn(async () => true),
  logEvent: vi.fn(),
}));

vi.mock("firebase/app", () => ({
  initializeApp: sdk.initializeApp,
  getApps: sdk.getApps,
}));

vi.mock("firebase/analytics", () => ({
  getAnalytics: sdk.getAnalytics,
  isSupported: sdk.isSupported,
  logEvent: sdk.logEvent,
}));

async function loadFirebase() {
  vi.resetModules();
  return import("@/lib/firebase");
}

function withFirebaseConfig() {
  vi.stubEnv("NEXT_PUBLIC_FIREBASE_API_KEY", "fb-key");
  vi.stubEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID", "fb-project");
  vi.stubEnv("NEXT_PUBLIC_FIREBASE_APP_ID", "fb-app");
}

describe("lib/firebase", () => {
  beforeEach(() => {
    sdk.getApps.mockReturnValue([]);
    sdk.isSupported.mockResolvedValue(true);
  });

  describe("app initialisation", () => {
    it("initialises a new app from envConfig when none exists", async () => {
      withFirebaseConfig();
      const { app } = await loadFirebase();

      expect(sdk.initializeApp).toHaveBeenCalledTimes(1);
      expect(sdk.initializeApp).toHaveBeenCalledWith(
        expect.objectContaining({
          apiKey: "fb-key",
          projectId: "fb-project",
          appId: "fb-app",
        })
      );
      expect(app).toMatchObject({ name: "[DEFAULT]" });
    });

    it("reuses an existing app instead of initialising twice (HMR safety)", async () => {
      const existing = { name: "existing" };
      sdk.getApps.mockReturnValue([existing]);

      const { app } = await loadFirebase();

      expect(sdk.initializeApp).not.toHaveBeenCalled();
      expect(app).toBe(existing);
    });
  });

  describe("analytics", () => {
    it("is null on the server", async () => {
      withFirebaseConfig();
      const { analytics } = await loadFirebase();
      expect(analytics).toBeNull();
    });

    it("is null in the browser when Firebase is not configured", async () => {
      vi.stubGlobal("window", {});
      const { analytics } = await loadFirebase();
      expect(analytics).toBeNull();
    });

    it("resolves to an Analytics instance in a supported browser", async () => {
      vi.stubGlobal("window", {});
      withFirebaseConfig();
      const { analytics, app } = await loadFirebase();

      await expect(analytics).resolves.toEqual({ app, kind: "analytics" });
      expect(sdk.getAnalytics).toHaveBeenCalledWith(app);
    });

    it("resolves to null when the browser does not support Analytics", async () => {
      vi.stubGlobal("window", {});
      withFirebaseConfig();
      sdk.isSupported.mockResolvedValue(false);
      const { analytics } = await loadFirebase();

      await expect(analytics).resolves.toBeNull();
      expect(sdk.getAnalytics).not.toHaveBeenCalled();
    });
  });

  describe("trackEvent", () => {
    it("is a no-op on the server", async () => {
      const { trackEvent } = await loadFirebase();
      await trackEvent("page_view", { page_path: "/" });
      expect(sdk.logEvent).not.toHaveBeenCalled();
    });

    it("logs the event with its params in a configured browser", async () => {
      vi.stubGlobal("window", {});
      withFirebaseConfig();
      const { trackEvent } = await loadFirebase();

      await trackEvent("resume_download", { source: "resume_page" });

      expect(sdk.logEvent).toHaveBeenCalledWith(
        expect.objectContaining({ kind: "analytics" }),
        "resume_download",
        { source: "resume_page" }
      );
    });

    it("does not log when Analytics is unsupported", async () => {
      vi.stubGlobal("window", {});
      withFirebaseConfig();
      sdk.isSupported.mockResolvedValue(false);
      const { trackEvent } = await loadFirebase();

      await trackEvent("page_view");

      expect(sdk.logEvent).not.toHaveBeenCalled();
    });
  });
});
