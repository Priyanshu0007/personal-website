/**
 * Shared constants for the E2E environment.
 *
 * Imported by the Playwright config, the server launcher (`start-app.ts`),
 * the mock services, and the specs, so all of them agree on ports and URLs.
 */

/** Port of the Next.js production server under test. */
export const APP_PORT = Number(process.env.E2E_APP_PORT ?? 3100);
/** Port of the mock services (fake Neon SQL endpoint + fake Resend inbox). */
export const SERVICES_PORT = Number(process.env.E2E_SERVICES_PORT ?? 4010);

export const APP_URL = `http://localhost:${APP_PORT}`;
export const SERVICES_URL = `http://127.0.0.1:${SERVICES_PORT}`;

/**
 * The E2E build goes here (via NEXT_DIST_DIR) so it never replaces the
 * regular production build in `.next`. It is git-ignored because it sits
 * under `.next/`.
 */
export const E2E_DIST_DIR = ".next/e2e";

/** Recipient of contact-form emails (CONTACT_EMAIL_TO). */
export const OWNER_EMAIL = "owner@e2e.test";
/** Sender used by the app (RESEND_FROM_EMAIL). */
export const FROM_EMAIL = "noreply@e2e.test";

/** Fake Clarity project id, inlined into the client bundle at build time. */
export const CLARITY_PROJECT_ID = "e2eclarity";

/**
 * Resume PDF URL (NEXT_PUBLIC_RESUME_URL). The browser never reaches this
 * host: the network fixture serves a generated PDF for it.
 */
export const RESUME_URL = "https://assets.e2e.test/resume.pdf";

/** Admin used by the auth setup project, whose session the admin specs reuse. */
export const SESSION_ADMIN = { email: "admin@e2e.test", name: "E2E Admin" };

/**
 * Extra admins for the login specs. Each test uses its own address because
 * requesting a code deletes that address's previous codes, so parallel tests
 * sharing one address would invalidate each other's codes.
 */
export const LOGIN_ADMINS = [
  { email: "login-1@e2e.test", name: "Login One" },
  { email: "login-2@e2e.test", name: "Login Two" },
  { email: "login-3@e2e.test", name: "Login Three" },
  { email: "login-4@e2e.test", name: "Login Four" },
  { email: "login-5@e2e.test", name: "Login Five" },
  { email: "login-6@e2e.test", name: "Login Six" },
  { email: "login-7@e2e.test", name: "Login Seven" },
] as const;

/** Where the auth setup project saves the logged-in admin session. */
export const ADMIN_STORAGE_STATE = "tests/e2e/.auth/admin.json";
