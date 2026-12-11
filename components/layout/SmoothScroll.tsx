"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import Lenis from "lenis";

let instance: Lenis | null = null;

/** The running Lenis instance, or null where smooth scrolling is off. */
export function getLenis(): Lenis | null {
  return instance;
}

/** Routes that keep native scrolling. */
function isExcluded(pathname: string): boolean {
  return pathname === "/admin" || pathname.startsWith("/admin/");
}

/**
 * Site-wide smooth scrolling. Lenis drives the native scroll position, so
 * Framer Motion's useScroll, IntersectionObserver and `position: sticky` all
 * keep working. Off under prefers-reduced-motion and on /admin; elements
 * marked `data-lenis-prevent` (the PDF viewer) scroll natively.
 */
export default function SmoothScroll() {
  const pathname = usePathname();
  const excluded = isExcluded(pathname);

  useEffect(() => {
    if (excluded) return;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");

    const start = () => {
      if (instance || query.matches) return;
      instance = new Lenis({
        autoRaf: true,
        lerp: 0.1,
        // In-page anchors (#work, #contact) glide, offset for the fixed nav.
        anchors: { offset: -88 },
      });
    };
    const stop = () => {
      instance?.destroy();
      instance = null;
    };
    const onChange = () => (query.matches ? stop() : start());

    start();
    query.addEventListener("change", onChange);
    return () => {
      query.removeEventListener("change", onChange);
      stop();
    };
  }, [excluded]);

  return null;
}
