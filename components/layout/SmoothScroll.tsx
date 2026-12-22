"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { cancelFrame, frame } from "framer-motion";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { isIntroPlaying } from "@/lib/intro";

let instance: Lenis | null = null;

/** The running Lenis instance, or null where smooth scrolling is off. */
export function getLenis(): Lenis | null {
  return instance;
}

/** Routes that keep native scrolling. */
function isExcluded(pathname: string): boolean {
  return pathname === "/admin" || pathname.startsWith("/admin/");
}

/** Advances Lenis inside Framer Motion's frame loop. */
function step({ timestamp }: { timestamp: number }) {
  instance?.raf(timestamp);
}

/**
 * Site-wide smooth scrolling. Lenis drives the native scroll position, so
 * Framer Motion's useScroll, IntersectionObserver and `position: sticky` all
 * keep working. Off under prefers-reduced-motion and on /admin; elements
 * marked `data-lenis-prevent` (modals, admin forms) scroll natively.
 *
 * - Nested scrollers (the PDF viewer on /resume) scroll natively while they
 *   have room in the wheel's direction and hand the wheel back to the page
 *   at their edges (`allowNestedScroll`). Don't mark such a scroller
 *   `data-lenis-prevent`: Lenis's CSS gives it `overscroll-behavior:
 *   contain`, so the page stops scrolling under the pointer.
 *
 * - Lenis steps in Framer Motion's frame loop (not its own rAF), so the
 *   scroll position and every scroll-linked transform update in the same
 *   frame instead of trailing each other by one, which reads as jitter.
 * - It is paused while the landing intro holds the page
 *   (`<html data-intro="play">`), and runs again as soon as the loader starts
 *   to leave; otherwise wheel input during the loader piles up
 *   and the page jumps when the loader leaves.
 */
export default function SmoothScroll() {
  const pathname = usePathname();
  const excluded = isExcluded(pathname);

  useEffect(() => {
    if (excluded) return;
    const html = document.documentElement;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");

    const syncIntro = () => {
      if (!instance) return;
      if (isIntroPlaying()) instance.stop();
      else instance.start();
    };
    const start = () => {
      if (instance || query.matches) return;
      instance = new Lenis({
        autoRaf: false,
        // 0.1 trailed the wheel noticeably; this settles in ~150ms.
        lerp: 0.16,
        // In-page anchors (#work, #contact) glide, offset for the fixed nav.
        anchors: { offset: -88 },
        allowNestedScroll: true,
      });
      frame.update(step, true);
      syncIntro();
    };
    const stop = () => {
      cancelFrame(step);
      instance?.destroy();
      instance = null;
    };
    const onChange = () => (query.matches ? stop() : start());

    const intro = new MutationObserver(syncIntro);
    intro.observe(html, { attributes: true, attributeFilter: ["data-intro"] });

    start();
    query.addEventListener("change", onChange);
    return () => {
      intro.disconnect();
      query.removeEventListener("change", onChange);
      stop();
    };
  }, [excluded]);

  return null;
}
