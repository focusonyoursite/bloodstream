/* Bloodstream Web App service worker: bypass /api/* and /_vercel/*, atomic core shell install, network-first navigations. */
const CACHE_PREFIX = "bloodstream-app-";
const CACHE_NAME = CACHE_PREFIX + "v0.1.17"; // @bdle:version
const ASSET_QS = "?v=" + CACHE_NAME.slice(CACHE_PREFIX.length + 1);

const CORE_SHELL = [
  "./",
  "./index.html",
  "./app.css" + ASSET_QS,
  "./app.js" + ASSET_QS,
  "./i18n-app.js" + ASSET_QS,
  "./manifest.webmanifest",
  "../assets/tokens.css" + ASSET_QS,
  "../assets/theme-lang.js" + ASSET_QS,
  "../assets/community.js" + ASSET_QS
];

const OPTIONAL_ASSETS = [
  "../assets/fonts/outfit-500.woff2",
  "../assets/fonts/outfit-700.woff2",
  "../assets/fonts/ibm-plex-mono-400.woff2",
  "../assets/fonts/ibm-plex-mono-500.woff2",
  "../assets/fonts/ibm-plex-mono-600.woff2",
  "../assets/fonts/ibm-plex-mono-700.woff2",
  "../assets/brand/bloodstream-dark.svg",
  "../assets/brand/bloodstream-light.svg",
  "../assets/brand/bloodstream-lockup-dark.svg",
  "../assets/brand/bloodstream-lockup-light.svg",
  "../assets/brand/mark.svg",
  "../assets/brand/mark-light.svg",
  "../assets/brand/ai-hoort-erbij.svg",
  "../favicon.ico",
  "../assets/icons/favicon.svg",
  "../assets/icons/icon-192.png",
  "../assets/icons/icon-512.png",
  "../assets/icons/icon-maskable-512.png"
];

const SHELL_PATHNAMES = (function () {
  const paths = new Set();
  const list = CORE_SHELL.concat(OPTIONAL_ASSETS);
  for (let i = 0; i < list.length; i++) {
    try {
      paths.add(new URL(list[i], self.location.href).pathname);
    } catch (_) {}
  }
  return paths;
})();

const DOC_PATHNAMES = (function () {
  const paths = new Set();
  const docs = ["./", "./index.html"];
  for (let i = 0; i < docs.length; i++) {
    try {
      paths.add(new URL(docs[i], self.location.href).pathname);
    } catch (_) {}
  }
  return paths;
})();

function isBypassPath(pathname) {
  return (
    pathname.indexOf("/api/") === 0 ||
    pathname === "/api" ||
    pathname.indexOf("/_vercel/") === 0 ||
    pathname === "/_vercel"
  );
}

function isCacheableBasicResponse(res) {
  return Boolean(res && res.status === 200 && res.type === "basic");
}

function matchOfflineShell() {
  return caches.match("./index.html", { ignoreSearch: true }).then(function (shell) {
    if (shell) return shell;
    return caches.match("./", { ignoreSearch: true }).then(function (root) {
      return root || Response.error();
    });
  }).catch(function () {
    return Response.error();
  });
}

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      // Fail install if core shell precaching fails so skipWaiting never activates a broken shell.
      return cache.addAll(CORE_SHELL).then(function () {
        return Promise.all(
          OPTIONAL_ASSETS.map(function (assetUrl) {
            return cache.add(assetUrl).catch(function () {
              return null;
            });
          })
        );
      }).catch(function (err) {
        return caches.delete(CACHE_NAME).catch(function () {}).then(function () {
          throw err;
        });
      });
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

  // Bypass service worker for API calls and Vercel analytics endpoints.
  if (isBypassPath(url.pathname)) {
    return;
  }

  // Only handle same-origin static requests.
  if (url.origin !== self.location.origin) {
    return;
  }

  // Network-first for navigations with offline shell fallback (ignoring unique ?url= query strings).
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).then(function (res) {
        if (isCacheableBasicResponse(res) && DOC_PATHNAMES.has(url.pathname)) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then(function (cache) {
            cache.put("./index.html", clone).catch(function () {});
          }).catch(function () {});
        }
        return res;
      }).catch(function () {
        return matchOfflineShell();
      })
    );
    return;
  }

  const isShellAsset = SHELL_PATHNAMES.has(url.pathname);
  const stripQuery = (isShellAsset && !url.searchParams.has("v")) || url.searchParams.has("url");
  const cacheKey = stripQuery ? (url.origin + url.pathname) : req;

  event.respondWith(
    caches.match(cacheKey, { ignoreSearch: stripQuery }).then(function (cached) {
      if (cached) {
        return cached;
      }
      return fetch(req).then(function (res) {
        if (isCacheableBasicResponse(res)) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then(function (cache) {
            cache.put(cacheKey, clone).catch(function () {});
          }).catch(function () {});
        }
        return res;
      }).catch(function () {
        return Response.error();
      });
    }).catch(function () {
      return Response.error();
    })
  );
});
