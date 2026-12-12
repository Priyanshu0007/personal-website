"use client";

import { useEffect } from "react";
import { envConfig } from "@/utils/envConfig";
import { onFirstInteraction } from "@/lib/interaction";

type ClarityQueue = ((...args: unknown[]) => void) & { q?: unknown[][] };

/**
 * Microsoft Clarity. The `window.clarity` queue exists from the start, so
 * events tracked early are kept, but the tag itself (and the third-party
 * cookies it sets) only loads on the visitor's first interaction: it is a
 * long task on phones and has nothing to record before then.
 */
export default function MsClarity() {
  const clarityId = envConfig.clarityProjectId;

  useEffect(() => {
    if (!clarityId) return;
    const queue: ClarityQueue =
      window.clarity ??
      function clarity(...args: unknown[]) {
        (queue.q ??= []).push(args);
      };
    window.clarity = queue;

    return onFirstInteraction(() => {
      if (document.getElementById("ms-clarity")) return;
      const script = document.createElement("script");
      script.id = "ms-clarity";
      script.async = true;
      script.src = `https://www.clarity.ms/tag/${clarityId}`;
      document.head.appendChild(script);
    });
  }, [clarityId]);

  return null;
}
