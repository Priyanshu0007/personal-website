/**
 * The Firebase SDK (and the gtag script it pulls in) is loaded on demand,
 * never in the first bundle: the first event loads it, and page views wait
 * for the visitor's first interaction (see FirebaseAnalytics).
 */
let firebase: Promise<typeof import("@/lib/firebase")> | null = null;

export function loadFirebase(): Promise<typeof import("@/lib/firebase")> {
  firebase ??= import("@/lib/firebase");
  return firebase;
}

/** Logs an event to Firebase Analytics, loading the SDK first if needed. */
export function trackEvent(
  eventName: string,
  eventParams?: Record<string, unknown>
): Promise<void> {
  return loadFirebase()
    .then((module) => module.trackEvent(eventName, eventParams))
    .catch(() => {
      // Blocked by a content blocker or offline: analytics is best-effort.
    });
}

// Define a structured object containing all event names to avoid typos
export const AnalyticsEvents = {
  // Navigation
  NAV_LINK_CLICK: "nav_link_click",
  FOOTER_LINK_CLICK: "footer_link_click",
  SOCIAL_LINK_CLICK: "social_link_click",
  THEME_TOGGLE: "theme_toggle",

  // Content interaction
  PROJECT_VIEW: "project_view",
  PROJECT_SOURCE_CLICK: "project_source_click",
  PROJECT_DEMO_CLICK: "project_demo_click",
  BLOG_VIEW: "blog_view",
  HOBBY_VIEW: "hobby_view",

  // Resumes
  RESUME_VIEW: "resume_view",
  RESUME_DOWNLOAD: "resume_download",

  // Forms
  CONTACT_FORM_SUBMIT: "contact_form_submit",
  CONTACT_FORM_ERROR: "contact_form_error",

  // Misc UI
  CAROUSEL_NEXT: "carousel_next",
  CAROUSEL_PREV: "carousel_prev",

  // Errors
  ERROR_OCCURRED: "error_occurred",
} as const;

declare global {
  interface Window {
    clarity?: (...args: unknown[]) => void;
  }
}

// Helper function with strict typing for the event name
export const trackUserAction = (
  eventName: (typeof AnalyticsEvents)[keyof typeof AnalyticsEvents],
  params?: Record<string, string | number | boolean>
) => {
  // Track with Firebase
  void trackEvent(eventName, params);

  // Track with MS Clarity
  if (typeof window !== "undefined" && window.clarity) {
    // Fire the custom event
    window.clarity("event", eventName);

    // If there are additional parameters, set them as custom tags
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        window.clarity!("set", key, value.toString());
      });
    }
  }
};
