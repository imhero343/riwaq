const STATIC_CACHE = "riwaq-static-v1";
const PAGES_CACHE = "riwaq-pages-v1";
const OFFLINE_BOOKS_CACHE = "riwaq-offline-books-v1";
const OFFLINE_MEDIA_CACHE = "riwaq-offline-media-v1";

const PRECACHE_URLS = [
  "/offline",
  "/downloads",
  "/icon.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) =>
        Promise.all(
          PRECACHE_URLS.map((u) => cache.add(u).catch(() => null))
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  const allowed = new Set([
    STATIC_CACHE,
    PAGES_CACHE,
    OFFLINE_BOOKS_CACHE,
    OFFLINE_MEDIA_CACHE,
  ]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => (!allowed.has(key) ? caches.delete(key) : null))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept Admin, Auth API, or Range requests (let PDF byte-range stream directly when online)
  if (
    url.pathname.startsWith("/admin") ||
    url.pathname.startsWith("/api/admin") ||
    url.pathname.startsWith("/api/auth") ||
    // Personal pages (phone number, profile) are never cached on the device.
    url.pathname.startsWith("/api/account") ||
    url.pathname.startsWith("/api/annotations") ||
    url.pathname.startsWith("/api/shares") ||
    url.pathname.startsWith("/api/classes") ||
    url.pathname.startsWith("/api/institution") ||
    url.pathname === "/account" ||
    url.pathname.startsWith("/account/") ||
    url.pathname === "/login" ||
    url.pathname === "/register"
  ) {
    return;
  }

  // Handle Range requests cleanly: try network first, fallback to cached PDF/media if saved offline
  if (request.headers.has("range")) {
    event.respondWith(
      fetch(request).catch(async () => {
        const mediaCache = await caches.open(OFFLINE_MEDIA_CACHE);
        const cachedMedia = await mediaCache.match(url.pathname);
        if (cachedMedia) return cachedMedia;

        const offlineCache = await caches.open(OFFLINE_BOOKS_CACHE);
        const cached = await offlineCache.match(url.pathname);
        if (cached) return cached;
        return new Response("Offline", { status: 503 });
      })
    );
    return;
  }

  // 1. Static Next.js chunks & icons -> Cache First
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/icon.svg"
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(STATIC_CACHE).then((c) => c.put(request, clone));
          }
          return response;
        });
      })
    );
    return;
  }

  // 2. Uploaded books / covers / PDFs -> Check Offline Saved Books first when offline, Network first when online
  if (
    url.pathname.startsWith("/uploads/") ||
    url.pathname.startsWith("/api/files/")
  ) {
    event.respondWith(
      caches.open(OFFLINE_BOOKS_CACHE).then(async (offlineCache) => {
        const savedOffline = await offlineCache.match(request);
        if (savedOffline) return savedOffline;
        try {
          return await fetch(request);
        } catch {
          const fallback = await offlineCache.match(url.pathname);
          return fallback || new Response("Offline", { status: 503 });
        }
      })
    );
    return;
  }

  // 3. HTML Navigation (Home, Tree, Sciences, Book Study Mode) -> Network First, fallback to Cached Page, then /offline
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(PAGES_CACHE).then((c) => c.put(request, clone));
          }
          return response;
        })
        .catch(async () => {
          const offlineBookPage = await caches
            .open(OFFLINE_BOOKS_CACHE)
            .then((c) => c.match(request));
          if (offlineBookPage) return offlineBookPage;

          const cachedPage = await caches
            .open(PAGES_CACHE)
            .then((c) => c.match(request));
          if (cachedPage) return cachedPage;

          const offlineFallback = await caches.match("/offline");
          return offlineFallback || new Response("Offline", { status: 503 });
        })
    );
  }
});
