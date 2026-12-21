/* HDC service worker: shell-only precache plus pages visited by the reader.
 * Legacy udhc-* cache names are a compatibility protocol, not display branding. */
const VERSION = "__UDHC_VERSION__";
const SHELL_CACHE = `udhc-shell-${VERSION}`;
const RUNTIME_CACHE = `udhc-runtime-${VERSION}`;
const SHELL = __UDHC_SHELL__;
const READER_BOOKS = new Set(__UDHC_READER_BOOKS__);
const scopeUrl = new URL(self.registration.scope);
const inScope = (url) => url.origin === scopeUrl.origin && url.pathname.startsWith(scopeUrl.pathname);
const shellUrls = () => SHELL.map((path) => new URL(path, scopeUrl).href);

self.addEventListener("install", (event) => {
  // Never seed a new translation/engine version with still-fresh old HTTP-cache assets.
  event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.addAll(shellUrls().map((url) => new Request(url, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    const migratingPanchang = names.some((name) => name.startsWith("udhc-") && ![SHELL_CACHE, RUNTIME_CACHE].includes(name));
    await Promise.all(names.filter((name) =>
      (name.startsWith("udhc-") && ![SHELL_CACHE, RUNTIME_CACHE].includes(name)) || name.startsWith("abp-")
    ).map((name) => caches.delete(name)));
    await self.clients.claim();
    // Older deployed pages have no controllerchange handler. Reload only
    // Panchanga-bearing pages during an actual cache-version migration.
    if (migratingPanchang) {
      const clients = await self.clients.matchAll({ type: "window" });
      clients.filter((client) => {
        const path = new URL(client.url).pathname.slice(scopeUrl.pathname.length);
        return ["", "panchang/", "hindu-calendar/", "date-converter/"].includes(path);
      }).forEach((client) => {
        // Do not await navigation inside activate: its fetch can wait for this
        // activation to finish, otherwise both operations wait on each other.
        client.navigate(client.url).catch((error) => console.warn("Panchanga update reload failed", error));
      });
    }
  })());
});

// Read-only capability for an open Reader document. The value is part of
// these worker bytes, not a memory variable that changes on worker restart.
self.addEventListener("message", (event) => {
  if (event.data?.type !== "hdc-reader-version" || !event.ports?.length || !event.source?.url) return;
  if (!inScope(new URL(event.source.url))) return;
  event.ports[0].postMessage({ type: "hdc-reader-version", version: VERSION });
});

let warnedCacheWrite = false;
async function remember(request, response) {
  if (response && response.ok && response.type === "basic") {
    try {
      const cache = await caches.open(RUNTIME_CACHE);
      await cache.put(request, response.clone());
    } catch (_) {
      // A full or restricted cache must never replace a successful online response.
      if (!warnedCacheWrite) {
        warnedCacheWrite = true;
        console.warn("HDC could not save offline content; online response retained.");
      }
    }
  }
  return response;
}

async function safeMatch(request) {
  try { return await caches.match(request); }
  catch (_) { return undefined; }
}

async function networkFirst(request, allowOfflinePage = false) {
  try {
    return await remember(request, await fetch(request));
  } catch (error) {
    return (await safeMatch(request)) ||
      (allowOfflinePage && await safeMatch(new URL("offline/", scopeUrl).href)) ||
      Response.error();
  }
}

async function staleWhileRevalidate(request) {
  const cached = await safeMatch(request);
  const network = fetch(request).then((response) => remember(request, response)).catch(() => null);
  return cached || (await network) || Response.error();
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || !inScope(url)) return;
  // Full-text locale packs are optional, versioned with the site, and fetched
  // only when selected. Revalidate online; reuse that version's pack offline.
  if (url.pathname.includes("/assets/translations/") || url.pathname.includes("/assets/reader-translations/")) {
    event.respondWith(fetch(request, { cache: "reload" }).then((response) => remember(request, response))
      .catch(async () => (await safeMatch(request)) || Response.error()));
    return;
  }
  // Search postings and compact work rows must be a matching generated pair.
  if (/\/assets\/(?:works-index|universal-search|legacy-work-refs\/[0-9a-f]|exact-find\/[0-9a-f]{16}\/[0-9a-f]{2})\.json$/.test(url.pathname)) {
    event.respondWith(fetch(request).then((response) => remember(request, response))
      .catch(async () => (await safeMatch(request)) || Response.error()));
    return;
  }
  // Engine modules/data are loaded only on demand. Network first avoids
  // mixing a stale module with a new WASM; offline reuse is same-version only.
  if (url.pathname.includes("/assets/ephemeris/") || url.pathname.endsWith("/stylesheets/ephemeris.css")) {
    event.respondWith(fetch(request).then((response) => remember(request, response))
      .catch(async () => (await safeMatch(request)) || Response.error()));
    return;
  }
  // Material instant-navigation HTML requests also need to cache visited
  // book pages; they are not navigation-mode requests. Never prefetch books.
  const readerRoute = /^reader\/([a-z0-9-]+)\/(?:chapter-[1-9]\d*\/(?:part-[1-9]\d*\/)?)?(?:index\.html)?$/.exec(url.pathname.slice(scopeUrl.pathname.length));
  const readerHtml = readerRoute && READER_BOOKS.has(readerRoute[1]);
  if (request.mode === "navigate" || readerHtml) {
    event.respondWith(networkFirst(request, true));
    return;
  }
  // Material bootstraps instant navigation from this XML even while offline.
  // Use the existing asset strategy; never substitute the HTML offline page.
  if (url.pathname === `${scopeUrl.pathname}sitemap.xml`) {
    event.respondWith(staleWhileRevalidate(request));
    return;
  }
  // Navigation CSS and its coordinating JS must come from the same live release;
  // use the last cached response only when offline.
  if (/\/stylesheets\/(?:hdc-header|navigation)\.css$/.test(url.pathname) || url.pathname.endsWith('/javascripts/navigation.js')) {
    event.respondWith(networkFirst(request));
    return;
  }
  if (url.pathname.endsWith(".json") || /\.(?:css|m?js|svg|png|jpe?g|webp|woff2?)$/i.test(url.pathname)) {
    // Calculation modules are one versioned, precached set. Mixing a new
    // adapter with an old engine during background revalidation is unsafe.
    if (url.pathname.includes("/assets/panchang/")) {
      // The explicit loader retry uses a distinct module-map key, not a
      // different release. If this worker controls the page, retain its
      // original version-matched app bytes for the retry URL as well.
      const loadRetry = url.pathname.endsWith("/assets/panchang/panchang-app.mjs")
        && url.search === "?hdc-panchang-retry=1";
      const original = loadRetry ? new URL(url.pathname, url.origin) : null;
      event.respondWith(caches.open(SHELL_CACHE).then(async (cache) => {
        const cached = await cache.match(original?.href ?? request);
        if (!cached) return fetch(request);
        if (!loadRetry) return cached;
        // Keep the retry request's own module identity rather than returning
        // a cached response whose URL points at the failed original key.
        return new Response(cached.body, {status: cached.status, headers: cached.headers});
      }));
      return;
    }
    event.respondWith(staleWhileRevalidate(request));
  }
});
