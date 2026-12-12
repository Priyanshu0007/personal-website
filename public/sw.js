// Service Worker for PWA - offline fallback without serving stale pages.
//
// Pages, RSC payloads and other same-origin GETs are network-first: the
// network answer is shown and cached, and the cache is only used offline.
// (Cache-first here froze every visited page at the version first seen, so
// returning visitors never got a new deploy.) Only Next's content-hashed
// build files under /_next/static/ are cache-first, since their URL changes
// whenever their content does.
//
// Bump CACHE_NAME whenever this strategy changes: activation deletes every
// other cache, including pages cached by earlier versions.
const CACHE_NAME = "portfolio-v4";
const STATIC_ASSETS = ["/", "/icon.svg", "/manifest.webmanifest"];

// Install event - cache the app shell
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS);
    })
  );
  self.skipWaiting();
});

// Activate event - clean up old caches
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      );
    })
  );
  self.clients.claim();
});

function cacheCopy(request, response) {
  if (!response || response.status !== 200 || response.type !== "basic") {
    return;
  }
  const copy = response.clone();
  caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
}

async function networkFirst(request) {
  try {
    const response = await fetch(request);
    cacheCopy(request, response);
    return response;
  } catch (error) {
    const cached = await caches.match(request);
    if (cached) return cached;
    // Offline on a page never visited: fall back to the cached home page.
    if (request.mode === "navigate") {
      const shell = await caches.match("/");
      if (shell) return shell;
    }
    throw error;
  }
}

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  cacheCopy(request, response);
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  // Skip non-GET requests
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  // Other origins (CDN images, analytics) and API routes go straight out.
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  event.respondWith(
    url.pathname.startsWith("/_next/static/")
      ? cacheFirst(request)
      : networkFirst(request)
  );
});

// Handle messages from the client
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});
