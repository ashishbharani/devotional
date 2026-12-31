/* HDC service worker: shell-only precache plus pages visited by the reader.
 * Legacy udhc-* cache names are a compatibility protocol, not display branding. */
const VERSION = "__UDHC_VERSION__";
const SHELL_CACHE = `udhc-shell-${VERSION}`;
const RUNTIME_CACHE = `udhc-runtime-${VERSION}`;
const SHELL = __UDHC_SHELL__;
const PRACTICE_GRAPH = __HDC_PRACTICE_GRAPH__;
// Independent account-generation cache, never contains user records.
const ACCOUNT_BUNDLES = __HDC_ACCOUNT_BUNDLES__;
const ACCOUNT_CACHE = "hdc-immutable-firebase-account-v1";
const immutableAccountPath = /^javascripts\/firebase-account-(?:config|core)-([0-9a-f]{64})\.js$/;
const GRAPH_CACHE = "hdc-immutable-practice-graphs-v1";
const READER_BOOKS = new Set(__UDHC_READER_BOOKS__);
const scopeUrl = new URL(self.registration.scope);
const inScope = (url) => url.origin === scopeUrl.origin && url.pathname.startsWith(scopeUrl.pathname);
const shellUrls = () => SHELL.map((path) => new URL(path, scopeUrl).href);

self.addEventListener("install", (event) => {
  // Never seed a new translation/engine version with still-fresh old HTTP-cache assets.
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    await cache.addAll(shellUrls().map((url) => new Request(url, {
      cache: "reload", integrity: PRACTICE_GRAPH[new URL(url).pathname.slice(scopeUrl.pathname.length)] || ACCOUNT_BUNDLES[new URL(url).pathname.slice(scopeUrl.pathname.length)] || ""
    })));
    // Preserve exact immutable versions for already-open tabs, including
    // after activation and rollback. Never store user records here.
    if (Object.keys(PRACTICE_GRAPH).length) {
      try {
        const retained = await caches.open(GRAPH_CACHE);
        for (const path of Object.keys(PRACTICE_GRAPH)) {
          const url = new URL(path, scopeUrl).href;
          const response = await cache.match(url);
          if (response) await retained.put(url, response);
        }
      } catch (_) { console.warn("HDC could not retain old practice assets; current shell is intact."); }
    }
    // The immutable config and core must retain their exact bytes across
    // mixed old/new controllers, offline reload and a separately approved rollback.
    // Do not activate a partial pair if caching or verification failed.
    if (Object.keys(ACCOUNT_BUNDLES).length) {
      const entries = await Promise.all(Object.keys(ACCOUNT_BUNDLES).map(async path => {
        const url = new URL(path, scopeUrl).href;
        const response = await cache.match(url);
        if (!(await verifyAccountResponse(path, response))) throw Error("Exact account shell asset missing or invalid");
        return {url,response};
      }));
      const retained = await caches.open(ACCOUNT_CACHE);
      for (const {url,response} of entries) await retained.put(url, response.clone());
    }
    await self.skipWaiting();
  })());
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

const graphInflight = new Map();
const GRAPH_MEMBERS = ["abp-local-state.js", "abp-practice-loader.js", "abp-practice.js", "abp-journeys.js"];
async function verifyUnknownGraph(directory) {
  const expected = directory.split("/").at(-1).slice("practice-".length);
  const entries = await Promise.all(GRAPH_MEMBERS.map(async (name) => {
    const url = new URL(directory + "/" + name, scopeUrl).href;
    const response = await fetch(url, {cache: "reload", credentials: "same-origin"});
    if (!response.ok || response.type !== "basic") throw Error("Practice graph unavailable");
    const bytes = await response.clone().arrayBuffer();
    if (bytes.byteLength > 256 * 1024) throw Error("Practice graph member exceeds budget");
    return {name, url, response, hash: new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))};
  }));
  const encoded = entries.map(({name,hash}) => [new TextEncoder().encode(name), new Uint8Array([0]), hash]).flat();
  const joined = new Uint8Array(encoded.reduce((total, item) => total + item.length, 0));
  let offset = 0;
  for (const item of encoded) { joined.set(item, offset); offset += item.length; }
  const actual = [...new Uint8Array(await crypto.subtle.digest("SHA-256", joined))].map(n => n.toString(16).padStart(2,"0")).join("");
  if (actual !== expected) throw Error("Practice graph integrity mismatch");
  try {
    const retained = await caches.open(GRAPH_CACHE);
    for (const entry of entries) await retained.put(entry.url, entry.response.clone());
  } catch (_) { /* online verified responses remain available */ }
  return new Map(entries.map(entry => [entry.url, entry.response]));
}

// Old SRI-tagged pages retain their exact content-addressed pair; a stale
// response from any cache is not a substitute for the selected generation.
async function verifyAccountResponse(path, response) {
  const match = immutableAccountPath.exec(path);
  if (!match || !response || !response.ok || response.type !== "basic") return false;
  const bytes = await response.clone().arrayBuffer();
  if (!bytes.byteLength || bytes.byteLength > 128 * 1024) return false;
  const actual = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
    .map(x => x.toString(16).padStart(2,"0")).join("");
  return actual === match[1];
}
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || !inScope(url)) return;
  const path = url.pathname.slice(scopeUrl.pathname.length);
  if (!url.search && immutableAccountPath.test(path)) {
    event.respondWith((async () => {
      try {
        let retained;
        const candidates = [];
        try { retained = await caches.open(ACCOUNT_CACHE); candidates.push(await retained.match(request)); } catch (_) {}
        try { candidates.push(await (await caches.open(SHELL_CACHE)).match(request)); } catch (_) {}
        for (const candidate of candidates) if (await verifyAccountResponse(path, candidate)) {
          try { if (retained) await retained.put(request,candidate.clone()); } catch (_) {}
          return candidate;
        }
        const response = await fetch(request, {cache:"reload", credentials:"same-origin"});
        if (!(await verifyAccountResponse(path, response))) return Response.error();
        try { if (retained) await retained.put(request,response.clone()); } catch (_) {}
        return response;
      } catch (_) { return Response.error(); }
    })());
    return;
  }
  if (!url.search && /^javascripts\/practice-[0-9a-f]{64}\/abp-(?:local-state|practice-loader|practice|journeys)\.js$/.test(path)) {
    event.respondWith((async () => {
      try {
        const cached = await (await caches.open(GRAPH_CACHE)).match(request)
          || await (await caches.open(SHELL_CACHE)).match(request);
        if (cached) return cached;
      } catch (_) { /* safe online fallback */ }
      // A server may have already moved to a later graph. Never substitute
      // an unqualified script or accept a response with no integrity proof.
      const integrity = PRACTICE_GRAPH[path] || request.integrity;
      if (integrity) return fetch(request, {cache: "reload", integrity}).catch(() => Response.error());
      // Chromium may omit the script integrity field from the FetchEvent.
      // For an unfamiliar release, authenticate the complete graph against its
      // content-addressed directory before returning any member.
      const directory = path.slice(0,path.lastIndexOf("/"));
      if (!graphInflight.has(directory)) {
        const pending = verifyUnknownGraph(directory).finally(() => graphInflight.delete(directory));
        graphInflight.set(directory,pending);
      }
      try {
        const graph = await graphInflight.get(directory);
        return graph.get(url.href)?.clone() || Response.error();
      } catch (_) { return Response.error(); }
    })());
    return;
  }
  // Full-text locale packs are optional, versioned with the site, and fetched
  // only when selected. Revalidate online; reuse that version's pack offline.
  if (url.pathname.includes("/assets/translations/") || url.pathname.includes("/assets/reader-translations/")) {
    event.respondWith(fetch(request, { cache: "reload" }).then((response) => remember(request, response))
      .catch(async () => (await safeMatch(request)) || Response.error()));
    return;
  }
  // Search postings and compact work rows must be a matching generated pair.
  if (/\/assets\/(?:works-index|universal-search(?:-lite)?|legacy-work-refs\/[0-9a-f]|exact-find\/[0-9a-f]{16}\/[0-9a-f]{2})\.json$/.test(url.pathname)) {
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
