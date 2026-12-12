"use client";

import { useEffect, useState, Suspense } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { trackEvent } from "@/lib/analytics";
import { onFirstInteraction } from "@/lib/interaction";

/**
 * Page views wait for the visitor's first interaction, or this long, before
 * the Firebase SDK (and Google's gtag script) loads: neither is needed for
 * the first paint, and together they were the heaviest scripts on the page.
 */
export const PAGE_VIEW_DELAY_MS = 8000;

function AnalyticsTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [ready, setReady] = useState(false);

  useEffect(
    () => onFirstInteraction(() => setReady(true), PAGE_VIEW_DELAY_MS),
    []
  );

  useEffect(() => {
    if (!ready || !pathname) return;
    const url =
      pathname +
      (searchParams?.toString() ? `?${searchParams.toString()}` : "");

    // Track the page view whenever the route changes
    void trackEvent("page_view", {
      page_path: url,
      page_location: window.location.href,
      page_title: document.title,
    });
  }, [ready, pathname, searchParams]);

  return null;
}

export default function FirebaseAnalytics() {
  return (
    <Suspense fallback={null}>
      <AnalyticsTracker />
    </Suspense>
  );
}
