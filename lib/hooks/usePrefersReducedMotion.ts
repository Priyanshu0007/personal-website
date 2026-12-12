"use client";

import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void) {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

/**
 * `prefers-reduced-motion`, safe to branch markup on. Framer's
 * `useReducedMotion` reads the media query during hydration while the server
 * rendered without it, so markup that depends on it fails to hydrate. This
 * reports `false` for the server render and the hydration pass, then the
 * real value (and any later change).
 */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false
  );
}
