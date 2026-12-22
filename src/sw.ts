/// <reference lib="webworker" />

export {};

type ManifestEntry = string | { url: string; revision?: string | null };

declare global {
  interface ServiceWorkerGlobalScope {
    __WB_MANIFEST?: ManifestEntry[];
  }
  interface Window {
    __WB_MANIFEST?: ManifestEntry[];
  }
}

const sw = self as unknown as ServiceWorkerGlobalScope;

const CACHE_VERSION = 'v1';
const PRECACHE_NAME = `mrfqr-precache-${CACHE_VERSION}`;
const PAGES_CACHE_NAME = `mrfqr-pages-${CACHE_VERSION}`;
const API_CACHE_NAME = `mrfqr-api-${CACHE_VERSION}`;
const ASSETS_CACHE_NAME = `mrfqr-assets-${CACHE_VERSION}`;
const FONTS_CACHE_NAME = `mrfqr-fonts-${CACHE_VERSION}`;

const ACTIVE_CACHES = new Set([
  PRECACHE_NAME,
  PAGES_CACHE_NAME,
  API_CACHE_NAME,
  ASSETS_CACHE_NAME,
  FONTS_CACHE_NAME,
]);

const OFFLINE_URL = '/offline.html';
const CORE_SHELL_URLS = [
  OFFLINE_URL,
  '/assets/aistudio/favicon-64_f1e1167b.png',
  '/apple-touch-icon.png',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
];

const PUBLIC_API_PREFIXES = [
  '/api/catalog',
  '/api/public/config',
  '/api/public/bio/',
  '/api/public/sales/',
];

const PRIVATE_OR_DYNAMIC_PREFIXES = [
  '/api/auth/',
  '/api/admin/',
  '/api/pdfs/',
  '/api/wallet',
  '/api/user/',
  '/api/serial-orders',
  '/api/bio/',
  '/api/passkeys/',
  '/api/health',
  '/r/',
];

const DEV_BYPASS_PREFIXES = [
  '/@vite',
  '/@fs/',
  '/@id/',
  '/@react-refresh',
  '/@vite-plugin-pwa/',
  '/src/',
  '/node_modules/',
  '/__aistudio_internal',
];

function getManifestUrls(): string[] {
  const injected = self.__WB_MANIFEST;
  const entries = Array.isArray(injected) ? injected : [];
  const urls = new Set<string>(CORE_SHELL_URLS);
  for (const entry of entries) {
    const raw = typeof entry === 'string' ? entry : entry?.url;
    if (!raw) continue;
    const normalized = raw.startsWith('/') ? raw : `/${raw}`;
    // Skip oversized marketing screenshots from precache to keep install fast
    if (/^\/store-(feature|screenshot)-/i.test(normalized)) continue;
    urls.add(normalized);
  }
  return Array.from(urls);
}

async function trimCache(cacheName: string, maxEntries: number): Promise<void> {
  try {
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    if (keys.length <= maxEntries) return;
    const excess = keys.length - maxEntries;
    for (let i = 0; i < excess; i += 1) {
      await cache.delete(keys[i]);
    }
  } catch {
    // Non-fatal cache trim failure
  }
}

function jsonOfflineResponse(message = 'You are currently offline. Please check your connection and try again.'): Response {
  return new Response(
    JSON.stringify({
      error: 'offline',
      offline: true,
      message,
    }),
    {
      status: 503,
      statusText: 'Service Unavailable',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-MRFQR-Offline': '1',
      },
    }
  );
}

function isBypassPath(pathname: string): boolean {
  if (pathname === '/sw.js' || pathname === '/dev-sw.js') return true;
  return DEV_BYPASS_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function isPublicReadApi(pathname: string): boolean {
  return PUBLIC_API_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function isPrivateOrDynamicPath(pathname: string): boolean {
  return PRIVATE_OR_DYNAMIC_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function isFontRequest(url: URL): boolean {
  return (
    url.hostname === 'fonts.googleapis.com' ||
    url.hostname === 'fonts.gstatic.com'
  );
}

function isStaticAsset(pathname: string): boolean {
  return /\.(?:js|mjs|css|png|jpg|jpeg|webp|gif|svg|ico|woff|woff2|ttf|webmanifest)$/i.test(pathname);
}

async function fetchWithTimeout(request: Request, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(request, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function handleNavigationRequest(event: FetchEvent, request: Request, url: URL): Promise<Response> {
  const isAdminRoute = /^\/admin(\/|$)/i.test(url.pathname);
  const isRedirectRoute = url.pathname.startsWith('/r/');

  // Never cache admin pages or dynamic PDF redirect routes
  if (isAdminRoute || isRedirectRoute) {
    try {
      const preloadResp = await event.preloadResponse;
      if (preloadResp) return preloadResp;
      return await fetch(request);
    } catch {
      const offlinePage = await caches.match(OFFLINE_URL);
      return offlinePage || new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
  }

  try {
    const preloadResp = await event.preloadResponse;
    if (preloadResp) {
      if (preloadResp.ok && preloadResp.type === 'basic') {
        const clone = preloadResp.clone();
        caches
          .open(PAGES_CACHE_NAME)
          .then((cache) => cache.put(request, clone).then(() => trimCache(PAGES_CACHE_NAME, 30)))
          .catch(() => {});
      }
      return preloadResp;
    }

    const networkResponse = await fetchWithTimeout(request, 4500);
    if (networkResponse.ok && networkResponse.type === 'basic') {
      const clone = networkResponse.clone();
      caches
        .open(PAGES_CACHE_NAME)
        .then((cache) => cache.put(request, clone).then(() => trimCache(PAGES_CACHE_NAME, 30)))
        .catch(() => {});
    }
    return networkResponse;
  } catch {
    // 1) Try exact cached route (e.g., /@mrfcorb, /about, /)
    const exactMatch = await caches.match(request, { ignoreSearch: false });
    if (exactMatch) return exactMatch;

    // 2) Try cached path without query string
    const pathMatch = await caches.match(url.pathname);
    if (pathMatch) return pathMatch;

    // 3) Serve dedicated offline fallback page with cached links list
    const offlinePage = await caches.match(OFFLINE_URL);
    if (offlinePage) return offlinePage;

    // 4) Last resort: cached home page shell
    const homeMatch = await caches.match('/');
    if (homeMatch) return homeMatch;

    return new Response('Offline — Please reconnect to continue.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
}

async function handlePublicApiRequest(request: Request): Promise<Response> {
  try {
    const networkResponse = await fetchWithTimeout(request, 4500);
    if (networkResponse.ok && networkResponse.type === 'basic') {
      const clone = networkResponse.clone();
      caches
        .open(API_CACHE_NAME)
        .then((cache) => cache.put(request, clone).then(() => trimCache(API_CACHE_NAME, 40)))
        .catch(() => {});
    }
    return networkResponse;
  } catch {
    const cached = await caches.match(request);
    if (cached) {
      const headers = new Headers(cached.headers);
      headers.set('X-MRFQR-Cache', 'offline-fallback');
      return new Response(cached.body, {
        status: cached.status,
        statusText: cached.statusText,
        headers,
      });
    }
    return jsonOfflineResponse();
  }
}

async function handleFontRequest(request: Request): Promise<Response> {
  const cached = await caches.match(request);
  if (cached) return cached;

  try {
    const networkResponse = await fetch(request);
    if (networkResponse.ok || networkResponse.type === 'opaque') {
      const clone = networkResponse.clone();
      caches
        .open(FONTS_CACHE_NAME)
        .then((cache) => cache.put(request, clone).then(() => trimCache(FONTS_CACHE_NAME, 30)))
        .catch(() => {});
    }
    return networkResponse;
  } catch {
    return new Response('', { status: 504, statusText: 'Font Unavailable Offline' });
  }
}

async function handleStaticAssetRequest(request: Request): Promise<Response> {
  const cached = await caches.match(request);
  const networkPromise = fetch(request)
    .then((networkResponse) => {
      if (networkResponse.ok && (networkResponse.type === 'basic' || networkResponse.type === 'cors')) {
        const clone = networkResponse.clone();
        caches
          .open(ASSETS_CACHE_NAME)
          .then((cache) => cache.put(request, clone).then(() => trimCache(ASSETS_CACHE_NAME, 120)))
          .catch(() => {});
      }
      return networkResponse;
    })
    .catch(() => null);

  if (cached) {
    // Return cached immediately and refresh in background
    void networkPromise;
    return cached;
  }

  const networkResponse = await networkPromise;
  if (networkResponse) return networkResponse;

  return new Response('', { status: 504, statusText: 'Asset Unavailable Offline' });
}

sw.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(PRECACHE_NAME);
      const urls = getManifestUrls();
      await Promise.allSettled(
        urls.map(async (url) => {
          try {
            const res = await fetch(url, { cache: 'reload' });
            if (res.ok) {
              await cache.put(url, res);
            }
          } catch {
            // Skip individual unreachable assets so install still succeeds
          }
        })
      );
      await sw.skipWaiting();
    })()
  );
});

sw.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => !ACTIVE_CACHES.has(key))
          .map((key) => caches.delete(key))
      );
      if (sw.registration.navigationPreload) {
        try {
          await sw.registration.navigationPreload.enable();
        } catch {
          // Ignore if navigation preload is unsupported or blocked
        }
      }
      await sw.clients.claim();
    })()
  );
});

sw.addEventListener('fetch', (event) => {
  const { request } = event;

  let url: URL;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Only handle http(s) requests
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Never intercept Vite internals, dev modules, or byte-range media/PDF requests
  if (url.origin === sw.location.origin && isBypassPath(url.pathname)) return;
  if (request.headers.has('range')) return;

  // Mutations: network-only with fast structured JSON offline fallback
  if (request.method !== 'GET') {
    if (url.origin === sw.location.origin && url.pathname.startsWith('/api/')) {
      event.respondWith(
        fetch(request).catch(() =>
          jsonOfflineResponse('Cannot save changes while offline. Reconnect and try again.')
        )
      );
    }
    return;
  }

  // Cross-origin Google Fonts: CacheFirst
  if (isFontRequest(url)) {
    event.respondWith(handleFontRequest(request));
    return;
  }

  // Ignore other cross-origin requests (analytics, third-party embeds, etc.)
  if (url.origin !== sw.location.origin) return;

  // HTML page navigations: NavigationPreload / NetworkFirst -> cached page -> offline.html
  if (request.mode === 'navigate') {
    event.respondWith(handleNavigationRequest(event, request, url));
    return;
  }

  // Private/auth/dynamic PDF routes: NetworkOnly (never leak into Cache Storage)
  if (isPrivateOrDynamicPath(url.pathname)) {
    if (url.pathname.startsWith('/api/')) {
      event.respondWith(fetch(request).catch(() => jsonOfflineResponse()));
    }
    return;
  }

  // Public read-only APIs: NetworkFirst with cached offline fallback
  if (isPublicReadApi(url.pathname)) {
    event.respondWith(handlePublicApiRequest(request));
    return;
  }

  // Static assets & icons: StaleWhileRevalidate
  if (isStaticAsset(url.pathname)) {
    event.respondWith(handleStaticAssetRequest(request));
  }
});

sw.addEventListener('message', (event) => {
  const data = event.data as { type?: string } | null;
  if (!data?.type) return;

  if (data.type === 'SKIP_WAITING') {
    void sw.skipWaiting();
    return;
  }

  if (data.type === 'CLEAR_USER_CACHES') {
    event.waitUntil(
      Promise.all([caches.delete(PAGES_CACHE_NAME), caches.delete(API_CACHE_NAME)])
    );
    return;
  }

  if (data.type === 'GET_CACHE_STATUS' && event.ports?.[0]) {
    const port = event.ports[0];
    event.waitUntil(
      (async () => {
        try {
          const [pages, apis, assets] = await Promise.all([
            caches.open(PAGES_CACHE_NAME).then((c) => c.keys()),
            caches.open(API_CACHE_NAME).then((c) => c.keys()),
            caches.open(ASSETS_CACHE_NAME).then((c) => c.keys()),
          ]);
          port.postMessage({
            type: 'CACHE_STATUS',
            pages: pages.length,
            apis: apis.length,
            assets: assets.length,
            version: CACHE_VERSION,
          });
        } catch {
          port.postMessage({ type: 'CACHE_STATUS', pages: 0, apis: 0, assets: 0, version: CACHE_VERSION });
        }
      })()
    );
  }
});
