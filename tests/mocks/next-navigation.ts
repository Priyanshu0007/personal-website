/**
 * Test double for the client hooks of `next/navigation`.
 *
 * jsdom has no App Router, so `useRouter`, `usePathname`, `useSearchParams` and
 * `useSelectedLayoutSegment`
 * read from the in-memory state below. `router.push()` / `router.replace()`
 * update that state, so a component re-rendered after a navigation sees the
 * new URL.
 *
 * `notFound()` and `redirect()` are NOT mocked: the real implementations
 * throw the same errors Next.js throws, and tests can assert on them.
 *
 * Usage in a test:
 *   import { mockRouter, setPathname, setSearchParams } from "@/tests/mocks/next-navigation";
 *   setPathname("/projects");
 *   setSearchParams({ category: "react-js" });
 *   expect(mockRouter.push).toHaveBeenCalledWith("/projects?sort=oldest", { scroll: false });
 */
import { vi } from "vitest";

let currentPathname = "/";
let currentSearchParams = new URLSearchParams();

function applyHref(href: string) {
  const url = new URL(href, `http://localhost${currentPathname}`);
  currentPathname = url.pathname;
  currentSearchParams = new URLSearchParams(url.search);
}

// Next.js keeps `useSearchParams` in step with the native History API.
if (typeof window !== "undefined") {
  const pushState = window.history.pushState.bind(window.history);
  window.history.pushState = (state, unused, url) => {
    pushState(state, unused, url);
    if (url) applyHref(String(url));
  };
}

export const mockRouter = {
  push: vi.fn((href: string) => applyHref(href)),
  replace: vi.fn((href: string) => applyHref(href)),
  back: vi.fn(),
  forward: vi.fn(),
  refresh: vi.fn(),
  prefetch: vi.fn(),
};

export const useRouter = vi.fn(() => mockRouter);
export const usePathname = vi.fn(() => currentPathname);
export const useSearchParams = vi.fn(() => currentSearchParams);
/** The root layout's child segment: "/projects/x" → "projects", "/" → null. */
export const useSelectedLayoutSegment = vi.fn(
  () => currentPathname.split("/")[1] || null
);

export function setPathname(pathname: string) {
  currentPathname = pathname;
}

export function setSearchParams(
  params: string | Record<string, string> | URLSearchParams
) {
  currentSearchParams = new URLSearchParams(params);
}

export function getCurrentUrl() {
  const query = currentSearchParams.toString();
  return query ? `${currentPathname}?${query}` : currentPathname;
}

export function resetNavigationMocks() {
  currentPathname = "/";
  currentSearchParams = new URLSearchParams();
}
