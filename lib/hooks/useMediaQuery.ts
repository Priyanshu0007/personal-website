"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * A phone on its side: too short to pin a full-screen scene and still have
 * room for its copy between the two bars (Safari leaves about 220px).
 * `globals.css` uses the same query, so keep the two in step.
 */
export const SHORT_LANDSCAPE =
  "(orientation: landscape) and (max-height: 500px)";

/**
 * A media query, safe to branch markup on: `false` for the server render and
 * the hydration pass, then the real value (and any later change).
 */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    [query]
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false
  );
}
