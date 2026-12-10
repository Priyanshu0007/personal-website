/**
 * envConfig validates process.env when the module loads, so every test
 * stubs the environment first and then imports a fresh copy of the module.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

async function loadEnvConfig() {
  vi.resetModules();
  return (await import("@/utils/envConfig")).envConfig;
}

describe("utils/envConfig", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  describe("on the server (no window)", () => {
    it("exposes values from process.env in a structured shape", async () => {
      vi.stubEnv("DATABASE_URL", "postgres://db");
      vi.stubEnv("RESEND_API_KEY", "re_123");
      vi.stubEnv(
        "NEXT_PUBLIC_RESUME_URL",
        "https://cdn.jsdelivr.net/resume.pdf"
      );
      vi.stubEnv("NEXT_PUBLIC_FIREBASE_API_KEY", "fb-key");
      vi.stubEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID", "fb-project");

      const envConfig = await loadEnvConfig();

      expect(envConfig.databaseUrl).toBe("postgres://db");
      expect(envConfig.resendApiKey).toBe("re_123");
      expect(envConfig.resumeUrl).toBe("https://cdn.jsdelivr.net/resume.pdf");
      expect(envConfig.firebase.apiKey).toBe("fb-key");
      expect(envConfig.firebase.projectId).toBe("fb-project");
    });

    it("applies defaults for optional variables", async () => {
      vi.stubEnv("DATABASE_URL", "postgres://db");
      vi.stubEnv("RESEND_API_KEY", "re_123");
      vi.stubEnv("RESEND_FROM_EMAIL", undefined);
      vi.stubEnv("CONTACT_EMAIL_TO", undefined);
      vi.stubEnv("NEXTAUTH_SECRET", undefined);
      vi.stubEnv("NEXT_PUBLIC_RESUME_URL", undefined);

      const envConfig = await loadEnvConfig();

      expect(envConfig.resendFromEmail).toBe("onboarding@resend.dev");
      expect(envConfig.contactEmailTo).toBe("");
      expect(envConfig.nextAuthSecret).toBe("");
      expect(envConfig.resumeUrl).toBe("");
    });

    it("exposes all seven Firebase keys", async () => {
      const envConfig = await loadEnvConfig();
      expect(Object.keys(envConfig.firebase).sort()).toEqual(
        [
          "apiKey",
          "appId",
          "authDomain",
          "measurementId",
          "messagingSenderId",
          "projectId",
          "storageBucket",
        ].sort()
      );
    });

    it("throws when DATABASE_URL is missing", async () => {
      vi.stubEnv("DATABASE_URL", undefined);
      await expect(loadEnvConfig()).rejects.toThrow(
        /DATABASE_URL environment variable is missing/
      );
    });

    it("throws when DATABASE_URL is empty", async () => {
      vi.stubEnv("DATABASE_URL", "");
      await expect(loadEnvConfig()).rejects.toThrow(
        /DATABASE_URL cannot be empty/
      );
    });

    it("throws when RESEND_API_KEY is missing", async () => {
      vi.stubEnv("RESEND_API_KEY", undefined);
      await expect(loadEnvConfig()).rejects.toThrow(
        /RESEND_API_KEY environment variable is missing/
      );
    });

    it("reports every invalid variable at once and logs them", async () => {
      vi.stubEnv("DATABASE_URL", "");
      vi.stubEnv("RESEND_API_KEY", "");

      await expect(loadEnvConfig()).rejects.toThrow(
        /DATABASE_URL[\s\S]*RESEND_API_KEY/
      );
      expect(console.error).toHaveBeenCalledWith(
        expect.stringContaining("Environment variable validation error")
      );
    });
  });

  describe("in the browser (window defined)", () => {
    it("does not require server-only secrets", async () => {
      vi.stubGlobal("window", {});
      vi.stubEnv("DATABASE_URL", undefined);
      vi.stubEnv("RESEND_API_KEY", undefined);

      const envConfig = await loadEnvConfig();

      expect(envConfig.databaseUrl).toBe("");
      expect(envConfig.resendApiKey).toBe("");
    });
  });
});
