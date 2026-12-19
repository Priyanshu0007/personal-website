import { defineConfig } from "vitest/config";
import path from "node:path";

/**
 * Vitest configuration.
 *
 * Tests are split into four projects, by layer and by runtime:
 *
 *   unit:node         tests/unit/**\/*.test.ts          (Node: lib, utils, actions, route handlers)
 *   unit:dom          tests/unit/**\/*.test.tsx         (jsdom + React Testing Library)
 *   integration:node  tests/integration/**\/*.test.ts   (Node + in-memory Postgres via PGlite)
 *   integration:dom   tests/integration/**\/*.test.tsx  (jsdom + RTL + in-memory Postgres)
 *
 * Rule of thumb: `.ts` test files run in Node, `.tsx` test files run in jsdom.
 * E2E tests (tests/e2e) belong to Playwright and are never picked up here.
 *
 * Run one layer with `npm run test:unit` / `npm run test:integration`.
 */

const NODE_SETUP = ["./tests/setup/global.setup.ts"];
const DOM_SETUP = [...NODE_SETUP, "./tests/setup/dom.setup.ts"];

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./"),
    },
  },
  oxc: {
    jsx: { runtime: "automatic" },
  },
  test: {
    globals: true,
    clearMocks: true,
    restoreMocks: true,
    unstubEnvs: true,
    unstubGlobals: true,
    // Deterministic env for every test run. Never put real secrets here.
    env: {
      NODE_ENV: "test",
      DATABASE_URL: "postgres://test:test@localhost:5432/portfolio_test",
      RESEND_API_KEY: "re_test_key",
      RESEND_FROM_EMAIL: "noreply@test.dev",
      CONTACT_EMAIL_TO: "owner@test.dev",
      NEXTAUTH_SECRET: "test-nextauth-secret",
      NEXT_PUBLIC_RESUME_URL: "",
      NEXT_PUBLIC_PROFILE_PIC_URL: "",
      NEXT_PUBLIC_CLARITY_PROJECT_ID: "",
      NEXT_PUBLIC_FIREBASE_API_KEY: "",
      NEXT_PUBLIC_FIREBASE_PROJECT_ID: "",
      // Reserved TLD: nothing can answer. Tests that render the open-source
      // section stub fetch; anything that forgets falls back to the snapshot.
      GITHUB_API_URL: "http://github.test",
      GITHUB_TOKEN: "",
    },
    coverage: {
      provider: "v8",
      reporter: ["text-summary", "html", "lcov"],
      reportsDirectory: "./coverage",
      include: [
        "actions/**/*.{ts,tsx}",
        "app/**/*.{ts,tsx}",
        "components/**/*.{ts,tsx}",
        "lib/**/*.{ts,tsx}",
        "utils/**/*.{ts,tsx}",
        "proxy.ts",
      ],
      exclude: [
        // Rendered by Next's OG image pipeline / embedpdf WASM engine: E2E territory.
        "app/**/opengraph-image.tsx",
        "app/resume/ResumeViewer.tsx",
        // Thin wrappers around the framework (fonts, providers, global layout).
        "app/layout.tsx",
        "app/api/auth/[...nextauth]/route.ts",
        // WebGPU scenes: jsdom has no GPU. Their components are tested
        // against mocked scenes; the scenes themselves run in tests/e2e/specs/gpu.
        "lib/gpu/*Scene.ts",
      ],
      // CI fails when coverage drops below these. Raise them as coverage
      // grows; don't lower them to make a change pass.
      thresholds: {
        statements: 95,
        branches: 85,
        functions: 95,
        lines: 96,
      },
    },
    projects: [
      {
        extends: true,
        test: {
          name: "unit:node",
          environment: "node",
          include: ["tests/unit/**/*.test.ts"],
          setupFiles: NODE_SETUP,
        },
      },
      {
        extends: true,
        test: {
          name: "unit:dom",
          environment: "jsdom",
          include: ["tests/unit/**/*.test.tsx"],
          setupFiles: DOM_SETUP,
        },
      },
      {
        extends: true,
        test: {
          name: "integration:node",
          environment: "node",
          include: ["tests/integration/**/*.test.ts"],
          setupFiles: NODE_SETUP,
          // PGlite boots a real Postgres in WASM; give it some headroom.
          testTimeout: 20_000,
          hookTimeout: 30_000,
        },
      },
      {
        extends: true,
        test: {
          name: "integration:dom",
          environment: "jsdom",
          include: ["tests/integration/**/*.test.tsx"],
          setupFiles: DOM_SETUP,
          testTimeout: 20_000,
          hookTimeout: 30_000,
        },
      },
    ],
  },
});
