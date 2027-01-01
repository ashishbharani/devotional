/* One lazily loaded search service for every public entry point. */
(() => {
  'use strict';
  const script = document.currentScript;
  const base = new URL('../', script.src);

  // Match the same published catalogue-location contract as Favourites.
  function catalogueHref(value, base) {
    const fallback = new URL("find/", base).href;
    try {
      const url = new URL(value, base);
      if (url.origin !== base.origin || url.protocol !== base.protocol ||
          url.username || url.password || url.search || !url.pathname.startsWith(base.pathname)) return fallback;
      const path = url.pathname.slice(base.pathname.length);
      // Published catalogue directories, their legacy index.html links and
      // numbered parts. No encoded path separators, sibling apps or redirects.
      if (!/^categories\/[a-z0-9-]+(?:\/[a-z0-9-]+(?:\/part-[1-9]\d*)?)?(?:\/(?:index\.html)?)?$/i.test(path)) return fallback;
      if (url.hash && !/^[a-z0-9_-]+$/i.test(decodeURIComponent(url.hash.slice(1)))) return fallback;
      return url.href;
    } catch (_) { return fallback; }
  }

  let loading, worker, serial = 0;
  const pending = new Map();
  function stopWorker(error) {
    const active = worker;
    worker = null;
    active?.terminate();
    for (const request of pending.values()) {
      clearTimeout(request.timer);
      request.reject(error);
    }
    pending.clear();
  }
  const call = message => new Promise((resolve, reject) => {
    if (!worker) { reject(new Error('Search worker unavailable')); return; }
    const id = ++serial;
    const timer = setTimeout(() => stopWorker(new Error('Search worker did not respond')), message.type === 'init' ? 9000 : 5000);
    pending.set(id, { resolve, reject, timer });
    try { worker.postMessage({ ...message, id }); }
    catch (error) { stopWorker(error); }
  });
  async function fetchPair(cache, indexName) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 55000);
    const json = async name => {
      const response = await fetch(new URL('assets/' + name, base), {signal:controller.signal, cache});
      if (!response.ok) throw new Error('Search index unavailable (' + response.status + ')');
      const raw = await response.text();
      return { value: JSON.parse(raw), raw };
    };
    try {
      const [works, index] = await Promise.all([json('works-index.json'), json(indexName)]);
      if (!crypto.subtle) throw new Error('Search integrity verification requires HTTPS');
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(works.raw));
      const actual = [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, '0')).join('');
      return actual === index.value.compactDigest ? {compact: works.value, index: index.value} : null;
    } finally {
      clearTimeout(timeout);
      controller.abort();
    }
  }
  async function matchingPair(indexName) {
    // A release may briefly mix old/new cached responses. Reload once and
    // never combine different canonical catalogue identities.
    const pair = await fetchPair('default', indexName) || await fetchPair('reload', indexName);
    if (!pair) throw new Error('Search assets are from different versions; retry shortly');
    return pair;
  }
  async function prepare(pair) {
    const {compact, index} = pair;
    let enginePromise;
    const localEngine = () => {
      if (!enginePromise) enginePromise = Promise.all([
        import(new URL('javascripts/search-core.mjs', base)),
        import(new URL('javascripts/search-transport.mjs', base)),
      ]).then(async ([{SearchEngine}, {expandSearchIndex}]) => new SearchEngine(compact, await expandSearchIndex(compact,index)))
        .catch(error => { enginePromise = null; throw error; });
      return enginePromise;
    };
    const fallbackSearch = async (query, filters) => (await localEngine()).search(query, filters);
    if (typeof Worker !== 'undefined') {
      try {
        const active = worker = new Worker(new URL('javascripts/search-worker.mjs', base), { type: 'module' });
        active.onmessage = ({ data }) => {
          if (worker !== active) return;
          const request = pending.get(data?.id);
          if (!request) return;
          pending.delete(data.id);
          clearTimeout(request.timer);
          data.error ? request.reject(new Error(data.error)) : request.resolve(data.result);
        };
        active.onerror = active.onmessageerror = () => {
          if (worker === active) stopWorker(new Error('Search worker could not respond'));
        };
        await call({ type: 'init', compact, index });
      } catch (error) { stopWorker(error); }
    }
    // Validate the reconstruction before reporting readiness even when a
    // worker cannot start. The full canonical pair is a bounded compatibility
    // fallback for corrupt or unavailable compact transports.
    if (!worker) await localEngine();
    const search = async (query, filters) => {
      if (worker) {
        try { return await call({ type: 'search', query, filters }); }
        catch { /* Keep the typed request and finish with the local engine. */ }
      }
      return fallbackSearch(query, filters);
    };
    return {compact,index,search,base};
  }
  async function load() {
    if (!loading) loading = (async () => {
      try { return await prepare(await matchingPair('universal-search-lite.json')); }
      catch (_) { return prepare(await matchingPair('universal-search.json')); }
    })().catch(error => { loading = null; throw error; });
    return loading;
  }
  window.abpSearch = { load, base };
  function initOverlay() {
    const input = document.querySelector('[data-md-component="search-query"]');
    const output = document.querySelector('.md-search__output');
    if (!input || !output || input.dataset.universalReady) return;
    input.dataset.universalReady = '1';
    const region = document.createElement('div');
    region.className = 'abp-universal-overlay';
    region.setAttribute('aria-label', 'Universal devotional search');
    output.prepend(region);
    let timer, sequence = 0;
    input.addEventListener('input', () => {
      clearTimeout(timer);
      const current = ++sequence, query = input.value.trim();
      region.replaceChildren();
      if (query.length < 2) return;
      // The exact typed query stays usable if the optional suggestions are slow
      // or unavailable. Replacing it on completion would also lose keyboard focus.
      const all = document.createElement('a');
      const url = new URL('find/', base);
      url.searchParams.set('w', query);
      all.href = url.href;
      all.textContent = 'Search the catalogue for “' + query + '”';
      const suggestions = document.createElement('div');
      region.append(all, suggestions);
      timer = setTimeout(async () => {
        try {
          const service = await load(), result = await service.search(query, {});
          if (current !== sequence) return;
          for (const hit of result.hits.slice(0, 5)) {
            const work = service.compact.works[hit.index], place = service.compact.places[work[5]];
            const a = document.createElement('a');
            a.href = catalogueHref(place[0], base);
            if (hit.titleSpellingRecovery) {
              const label = document.createElement('span');
              label.textContent = 'Possible work-title match (one-letter spelling difference; review title)';
              label.setAttribute('data-i18n', 'findPossibleTitle');
              window.abpI18n?.setMessageText?.(label, 'findPossibleTitle');
              a.append(label, ': ', work[0] + ' — ' + place[2]);
            } else a.textContent = work[0] + ' — ' + place[2];
            suggestions.append(a);
          }
        } catch {
          if (current === sequence) suggestions.textContent = 'Quick suggestions are unavailable. You can still open Find.';
        }
      }, 160);
    });
  }
  function init() {
    initOverlay();
  }
  if (window.document$?.subscribe) window.document$.subscribe(init);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
