const PUBLIC_CACHE = "direskill-public-v6";
const SESSION_CACHE = "direskill-session-v1";
const ASSET_CACHE = "direskill-assets-v6";

const PUBLIC_SHELL_ROUTES = [
  "/",
  "/login",
  "/register/client",
  "/register/worker",
];

const ASSETS_TO_CACHE = [
  "/offline.html",
  "/site.webmanifest",
  "/icon-192.png",
  "/icon-512.png",
  "/apple-touch-icon.png",
  "/icon-192.svg",
  "/icon-512.svg",
  "/noise.svg",
  "/direskill_icon.png",
  "/images/direskill_hero_railway.jpg",
];

const LEGACY_CACHES = new Set(["direskill-v5", "direskill-v4", "direskill-v3"]);

function isPublicShellPath(pathname) {
  return (
    PUBLIC_SHELL_ROUTES.includes(pathname) ||
    pathname === "/community/feed" ||
    pathname === "/terms" ||
    pathname === "/privacy"
  );
}

function isUserDashboardPath(pathname) {
  return pathname.startsWith("/client/") || pathname === "/client" || pathname.startsWith("/worker/") || pathname === "/worker";
}

function isNeverCachedPath(pathname, search) {
  return (
    pathname === "/sw.js" ||
    pathname.startsWith("/api/") ||
    pathname.startsWith("/auth/") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/_next/webpack-hmr") ||
    search.includes("logout=1") ||
    search.includes("_next_data")
  );
}

async function cacheNextAssetsFromHtml(htmlText, origin) {
  try {
    const assetMatches = htmlText.match(/(?:src|href)=["'](\/_next\/static\/[^"'?#]+)["']/g) || [];
    const urls = Array.from(
      new Set(
        assetMatches
          .map((m) => m.replace(/^(?:src|href)=["']/, "").replace(/["']$/, ""))
          .filter((u) => u.startsWith("/_next/static/"))
      )
    );
    if (urls.length === 0) return;
    const cache = await caches.open(ASSET_CACHE);
    await Promise.all(
      urls.slice(0, 40).map(async (assetPath) => {
        const existing = await cache.match(assetPath);
        if (existing) return;
        const res = await fetch(`${origin}${assetPath}`, { credentials: "same-origin" }).catch(() => null);
        if (res && res.status === 200 && res.type === "basic") {
          await cache.put(assetPath, res.clone()).catch(() => {});
        }
      })
    );
  } catch {
    // Non-blocking warm-up
  }
}

async function warmPublicShell(origin) {
  const publicCache = await caches.open(PUBLIC_CACHE);
  const assetCache = await caches.open(ASSET_CACHE);

  await Promise.all(
    ASSETS_TO_CACHE.map(async (assetPath) => {
      try {
        const res = await fetch(`${origin}${assetPath}`, { credentials: "same-origin" });
        if (res && res.status === 200) {
          await assetCache.put(assetPath, res.clone());
        }
      } catch {
        // Skip optional assets that fail
      }
    })
  );

  await Promise.all(
    PUBLIC_SHELL_ROUTES.map(async (routePath) => {
      try {
        const res = await fetch(`${origin}${routePath}`, {
          credentials: "omit",
          cache: "no-store",
        });
        if (res && res.status === 200 && !res.redirected) {
          const cloneForAssets = res.clone();
          await publicCache.put(routePath, res.clone());
          const html = await cloneForAssets.text().catch(() => "");
          if (html) {
            await cacheNextAssetsFromHtml(html, origin);
          }
        }
      } catch {
        // Non-blocking
      }
    })
  );
}

// 1. Install - Precache core assets & public app shell routes
self.addEventListener("install", (event) => {
  event.waitUntil(warmPublicShell(self.location.origin));
  self.skipWaiting();
});

// 2. Activate - Clean legacy caches and claim active clients
self.addEventListener("activate", (event) => {
  const keep = new Set([PUBLIC_CACHE, SESSION_CACHE, ASSET_CACHE]);
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) =>
        Promise.all(
          cacheNames.map((name) => {
            if (!keep.has(name) || LEGACY_CACHES.has(name)) {
              return caches.delete(name);
            }
            return undefined;
          })
        )
      )
      .then(() => self.clients.claim())
  );
});

// 3. Messages from client (sign-out cache purge, public shell warm-up)
self.addEventListener("message", (event) => {
  const payload = event.data;
  if (!payload || typeof payload !== "object") return;

  if (payload.type === "CLEAR_USER_CACHE") {
    event.waitUntil(caches.delete(SESSION_CACHE).catch(() => false));
    return;
  }

  if (payload.type === "WARM_PUBLIC_SHELL") {
    event.waitUntil(warmPublicShell(self.location.origin));
  }
});

async function matchCachedPage(pathname, originalRequest) {
  const sessionCache = await caches.open(SESSION_CACHE);
  const publicCache = await caches.open(PUBLIC_CACHE);

  if (isUserDashboardPath(pathname)) {
    const exactSession =
      (await sessionCache.match(originalRequest)) ||
      (await sessionCache.match(pathname));
    if (exactSession) return exactSession;

    const fallbackDashboard = pathname.startsWith("/worker")
      ? "/worker/dashboard"
      : "/client/dashboard";
    const dashMatch = await sessionCache.match(fallbackDashboard);
    if (dashMatch) return dashMatch;
  }

  if (pathname === "/") {
    const sessionHome = await sessionCache.match("/");
    if (sessionHome) return sessionHome;
  }

  const publicMatch =
    (await publicCache.match(originalRequest)) ||
    (await publicCache.match(pathname));
  if (publicMatch) return publicMatch;

  const assetCache = await caches.open(ASSET_CACHE);
  const offlinePage = (await assetCache.match("/offline.html")) || (await publicCache.match("/offline.html"));
  if (offlinePage) return offlinePage;

  return new Response("Network unavailable. Reconnect to load this page.", {
    status: 503,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

// 4. Fetch Strategy
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (isNeverCachedPath(url.pathname, url.search)) return;

  // Handle Next.js full HTML page navigations (and browser reload / PWA launch)
  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request)
        .then(async (networkResponse) => {
          const isCacheableHtml =
            networkResponse &&
            networkResponse.status === 200 &&
            networkResponse.type === "basic" &&
            !networkResponse.redirected;

          if (isCacheableHtml) {
            const clone = networkResponse.clone();
            const cloneForAssets = networkResponse.clone();
            if (isUserDashboardPath(url.pathname)) {
              caches.open(SESSION_CACHE).then((c) => c.put(url.pathname, clone)).catch(() => {});
            } else if (url.pathname === "/") {
              // Cache authenticated "/" into session cache vs guest "/" into public cache
              const htmlText = await cloneForAssets.text().catch(() => "");
              const looksSignedIn = htmlText.includes('"/worker/dashboard"') || htmlText.includes('"/client/dashboard"');
              const targetCache = looksSignedIn ? SESSION_CACHE : PUBLIC_CACHE;
              caches.open(targetCache).then((c) => c.put("/", clone)).catch(() => {});
              if (htmlText) {
                void cacheNextAssetsFromHtml(htmlText, url.origin);
              }
              return networkResponse;
            } else if (isPublicShellPath(url.pathname)) {
              caches.open(PUBLIC_CACHE).then((c) => c.put(url.pathname, clone)).catch(() => {});
            }
            cloneForAssets
              .text()
              .then((html) => html && cacheNextAssetsFromHtml(html, url.origin))
              .catch(() => {});
          } else if (isUserDashboardPath(url.pathname) && networkResponse?.redirected) {
            caches
              .open(SESSION_CACHE)
              .then((c) => c.delete(url.pathname))
              .catch(() => {});
          }

          return networkResponse;
        })
        .catch(() => matchCachedPage(url.pathname, event.request))
    );
    return;
  }

  // Never serve offline.html for _rsc soft navigation fetches; let Next.js fall back or cache RSC shells safely
  if (url.searchParams.has("_rsc") || event.request.headers.get("RSC") === "1") {
    if (!isPublicShellPath(url.pathname) && !isUserDashboardPath(url.pathname)) {
      return;
    }
    const targetCacheName = isUserDashboardPath(url.pathname) ? SESSION_CACHE : PUBLIC_CACHE;
    const rscKey = `${url.pathname}?_rsc_cached=1`;
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200 && !networkResponse.redirected) {
            const clone = networkResponse.clone();
            caches.open(targetCacheName).then((c) => c.put(rscKey, clone)).catch(() => {});
          }
          return networkResponse;
        })
        .catch(async () => {
          const c = await caches.open(targetCacheName);
          const hit = await c.match(rscKey);
          if (hit) return hit;
          return new Response(null, { status: 503 });
        })
    );
    return;
  }

  // Static assets (_next/static, icons, images, CSS, JS, fonts)
  const isStaticAsset =
    url.pathname.startsWith("/_next/static/") ||
    ASSETS_TO_CACHE.includes(url.pathname) ||
    /\.(?:png|jpg|jpeg|svg|webp|ico|woff2?|css|js|webmanifest)$/i.test(url.pathname);

  if (!isStaticAsset) return;

  event.respondWith(
    caches.open(ASSET_CACHE).then((cache) =>
      cache.match(event.request).then((cachedResponse) => {
        const fetchPromise = fetch(event.request)
          .then((networkResponse) => {
            if (
              networkResponse &&
              networkResponse.status === 200 &&
              networkResponse.type === "basic"
            ) {
              cache.put(event.request, networkResponse.clone()).catch(() => {});
            }
            return networkResponse;
          })
          .catch(() => cachedResponse || new Response(null, { status: 408 }));

        return cachedResponse || fetchPromise;
      })
    )
  );
});
