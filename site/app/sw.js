/* Bloodstream Web App service worker: bypass /api/*, cache-first for static app shell. */
const CACHE_PREFIX = "bloodstream-app-";
const CACHE_NAME = CACHE_PREFIX + "v3";

const APP_SHELL = [
  "./",
  "./index.html",
  "./app.css",
  "./app.js",
  "./i18n-app.js",
  "./manifest.webmanifest",
  "../assets/tokens.css",
  "../assets/theme-lang.js",
  "../assets/fonts/anton-400.woff2",
  "../assets/fonts/ibm-plex-mono-400.woff2",
  "../assets/fonts/ibm-plex-mono-500.woff2",
  "../assets/fonts/ibm-plex-mono-600.woff2",
  "../assets/fonts/ibm-plex-mono-700.woff2",
  "../assets/brand/mark.svg",
  "../assets/icons/favicon.svg",
  "../assets/icons/icon-192.png",
  "../assets/icons/icon-512.png",
  "../assets/icons/icon-maskable-512.png"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return Promise.all(
        APP_SHELL.map(function (assetUrl) {
          return cache.add(assetUrl).catch(function () {
            return null;
          });
        })
      );
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.map(function (key) {
          if (key.indexOf(CACHE_PREFIX) === 0 && key !== CACHE_NAME) {
            return caches.delete(key);
          }
          return null;
        })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener("fetch", function (event) {
  const req = event.request;
  if (req.method !== "GET") {
    return;
  }

  let url;
  try {
    url = new URL(req.url);
  } catch (_) {
    return;
  }

  // Bypass service worker for API calls so requests go directly to the daemon.
  if (url.pathname.indexOf("/api/") === 0 || url.pathname === "/api") {
    return;
  }

  // Only cache same-origin static assets.
  if (url.origin !== self.location.origin) {
    return;
  }

  event.respondWith(
    caches.match(req).then(function (cached) {
      if (cached) {
        return cached;
      }
      return fetch(req).then(function (res) {
        if (res && res.status === 200 && res.type === "basic") {
          const clone = res.clone();
          caches.open(CACHE_NAME).then(function (cache) {
            cache.put(req, clone).catch(function () {});
          });
        }
        return res;
      }).catch(function () {
        if (req.mode === "navigate") {
          return caches.match("./index.html");
        }
        return Response.error();
      });
    })
  );
});
