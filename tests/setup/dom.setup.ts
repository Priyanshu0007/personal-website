/**
 * Runs before every jsdom test file (unit:dom and integration:dom projects).
 *
 * - Registers jest-dom matchers (`toBeInTheDocument`, `toHaveAttribute`, ...).
 * - Replaces Next.js client primitives (router, <Image>, <Link>) with
 *   lightweight test doubles. See tests/mocks/*.
 * - Polyfills browser APIs jsdom does not implement.
 * - Turns Framer Motion animations off so state changes apply immediately.
 */
import "@testing-library/jest-dom/vitest";
import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";
import { MotionGlobalConfig } from "framer-motion";
import { resetNavigationMocks } from "@/tests/mocks/next-navigation";

vi.mock("next/navigation", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/navigation")>();
  const mocks = await import("@/tests/mocks/next-navigation");
  return {
    ...actual,
    useRouter: mocks.useRouter,
    usePathname: mocks.usePathname,
    useSearchParams: mocks.useSearchParams,
    useSelectedLayoutSegment: mocks.useSelectedLayoutSegment,
  };
});
vi.mock("next/image", () => import("@/tests/mocks/next-image"));
vi.mock("next/link", () => import("@/tests/mocks/next-link"));

// ── Framer Motion ────────────────────────────────────────────────
MotionGlobalConfig.skipAnimations = true;

// ── Browser API polyfills ────────────────────────────────────────
if (!window.matchMedia) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: (query: string): MediaQueryList => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}

class NoopObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}

if (!("IntersectionObserver" in window)) {
  Object.defineProperty(window, "IntersectionObserver", {
    writable: true,
    configurable: true,
    value: NoopObserver,
  });
}

if (!("ResizeObserver" in window)) {
  Object.defineProperty(window, "ResizeObserver", {
    writable: true,
    configurable: true,
    value: NoopObserver,
  });
}

// jsdom only logs "Not implemented" for these, so make them silent no-ops.
// Tests that care about them use `vi.spyOn(window, "scrollTo")`.
window.scrollTo = (() => {}) as typeof window.scrollTo;
Element.prototype.scrollIntoView = () => {};

// ── Per-test cleanup ─────────────────────────────────────────────
afterEach(() => {
  cleanup();
  resetNavigationMocks();
  document.body.style.overflow = "";
  document.documentElement.className = "";
  document.documentElement.removeAttribute("style");
  try {
    window.localStorage.clear();
    window.sessionStorage.clear();
  } catch {
    // Storage can be unavailable in some jsdom configurations.
  }
});
