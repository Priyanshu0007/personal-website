"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { usePathname } from "next/navigation";

export default function ScrollPreserver() {
  const pathname = usePathname();

  // Determine if the current path is a list page that should preserve scroll
  const isScrollPreservedPage = pathname === "/" || pathname === "/projects";

  // Save scroll position on scroll
  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      "scrollRestoration" in window.history
    ) {
      window.history.scrollRestoration = "manual";
    }

    if (!isScrollPreservedPage) return;

    const handleScroll = () => {
      sessionStorage.setItem(`scroll-${pathname}`, window.scrollY.toString());
    };

    window.addEventListener("scroll", handleScroll, { passive: true });

    return () => {
      window.removeEventListener("scroll", handleScroll);
    };
  }, [pathname, isScrollPreservedPage]);

  // The pathname of the previous run, so we can tell a client-side navigation
  // from the first load (or React re-running the effect on the same page).
  const previousPathname = useRef<string | null>(null);

  // Restore scroll position on mount/navigation synchronously
  useLayoutEffect(() => {
    const navigated =
      previousPathname.current !== null &&
      previousPathname.current !== pathname;
    previousPathname.current = pathname;

    const savedScroll = isScrollPreservedPage
      ? sessionStorage.getItem(`scroll-${pathname}`)
      : null;

    // On the first load the browser has already placed the page: at the top,
    // at the URL's #hash, or wherever the user scrolled while it hydrated.
    // Only a saved position is worth applying then.
    if (!navigated && !savedScroll) return;

    // Temporarily disable smooth scrolling on html element to ensure 'instant' works
    const htmlElement = document.documentElement;
    const originalScrollBehavior = htmlElement.style.scrollBehavior;
    htmlElement.style.scrollBehavior = "auto";

    // List pages return to their saved position; detail pages and unvisited
    // list pages start at the top.
    window.scrollTo({
      top: savedScroll ? parseInt(savedScroll, 10) : 0,
      behavior: "instant",
    });

    // Restore smooth scrolling after the layout effect and paint
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        htmlElement.style.scrollBehavior = originalScrollBehavior;
      });
    });
  }, [pathname, isScrollPreservedPage]);

  return null;
}
