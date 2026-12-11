"use client";

import { useEffect } from "react";
import ScrollPreserver from "@/components/ui/ScrollPreserver";

/**
 * Registers the service worker for PWA offline support in production.
 *
 * In development it unregisters any worker instead: one left behind by a
 * production build on the same origin (e.g. `next start` on localhost:3000)
 * would otherwise keep answering requests and hide the dev server's changes.
 */
function ServiceWorkerRegistration() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production") {
      void navigator.serviceWorker
        .getRegistrations?.()
        .then((registrations) =>
          registrations.forEach(
            (registration) => void registration.unregister()
          )
        );
      return;
    }
    navigator.serviceWorker
      .register("/sw.js")
      .then((registration) => {
        console.log("Service Worker registered:", registration.scope);
      })
      .catch((error) => {
        console.error("Service Worker registration failed:", error);
      });
  }, []);

  return null;
}

export default function ClientEnhancements() {
  return (
    <>
      <ServiceWorkerRegistration />
      <ScrollPreserver />
    </>
  );
}
