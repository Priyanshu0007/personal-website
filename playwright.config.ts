import { defineConfig, devices } from "@playwright/test";
import { ADMIN_STORAGE_STATE, APP_URL } from "./tests/e2e/support/constants";

const CI = !!process.env.CI;

/**
 * E2E runs against a production build of the app (`next build` + `next start`)
 * whose external services are replaced by local mocks. See tests/e2e/README.md.
 *
 * Projects:
 *   setup    logs an admin in once and saves the session
 *   desktop  public site, SEO, API and analytics on desktop Chrome
 *   mobile   phone layout (Pixel 7)
 *   gpu      the live WebGPU scenes on phones, tablets and desktops, drawn
 *            by SwiftShader (a software adapter) so they run headless
 *   admin    dashboard CRUD with the saved session; runs after the public
 *            projects because it adds and removes content they read
 */
export default defineConfig({
  testDir: "./tests/e2e/specs",
  outputDir: "./test-results/e2e",
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 2 : 0,
  workers: CI ? 2 : undefined,
  timeout: 30_000,
  expect: { timeout: 10_000 },
  reporter: CI
    ? [["github"], ["html", { open: "never" }]]
    : [["list"], ["html", { open: "never" }]],

  use: {
    baseURL: APP_URL,
    locale: "en-US",
    timezoneId: "UTC",
    // Service workers would bypass the network stubs in the `network` fixture.
    serviceWorkers: "block",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },

  projects: [
    {
      name: "setup",
      testDir: "./tests/e2e/setup",
      testMatch: /.*\.setup\.ts/,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "desktop",
      testIgnore: ["**/admin/**", "**/mobile/**", "**/gpu/**"],
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: "mobile",
      testMatch: "**/mobile/**/*.spec.ts",
      use: { ...devices["Pixel 7"] },
    },
    {
      name: "gpu",
      testMatch: "**/gpu/**/*.spec.ts",
      // One page at a time: SwiftShader fails to open contexts for pages
      // rendering side by side, and can still refuse one when the machine
      // is busy. A density regression fails every attempt, so retries don't
      // hide it.
      fullyParallel: false,
      workers: 1,
      retries: 2,
      use: {
        ...devices["Desktop Chrome"],
        launchOptions: {
          args: ["--enable-unsafe-webgpu", "--use-webgpu-adapter=swiftshader"],
        },
      },
    },
    {
      name: "admin",
      testMatch: "**/admin/**/*.spec.ts",
      dependencies: ["setup", "desktop", "mobile"],
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 900 },
        storageState: ADMIN_STORAGE_STATE,
      },
    },
  ],

  webServer: {
    command: "npx tsx tests/e2e/support/start-app.ts",
    url: APP_URL,
    reuseExistingServer: !CI,
    // Includes `next build`.
    timeout: 300_000,
    stdout: "pipe",
    stderr: "pipe",
  },
});
