/* One lazily loaded search service for every public entry point. */
(() => {
  'use strict';
  const script = document.currentScript;
  const base = new URL('../', script.src);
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
  async function fetchPair(cache) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 55000);
    const json = async name => {
      const response = await fetch(new URL('assets/' + name, base), {signal:controller.signal, cache});
      if (!response.ok) throw new Error('Search index unavailable (' + response.status + ')');
      const raw = await response.text();
      return { value: JSON.parse(raw), raw };
    };
    try {
      const [works, index] = await Promise.all([json('works-index.json'), json('universal-search.json')]);
      if (!crypto.subtle) throw new Error('Search integrity verification requires HTTPS');
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(works.raw));
      const actual = [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, '0')).join('');
      return actual === index.value.compactDigest ? {compact: works.value, index: index.value} : null;
    } finally {
      clearTimeout(timeout);
      controller.abort();
    }
  }
  async function load() {
    if (!loading) loading = (async () => {
      // A release can briefly mix old and new cached responses. Retry both
      // together once, but never search against an unmatched catalogue.
      const pair = await fetchPair('default') || await fetchPair('reload');
      if (!pair) throw new Error('Search assets are from different versions; retry shortly');
      const {compact, index} = pair;
      let enginePromise;
      const fallbackSearch = async (query, filters) => {
        if (!enginePromise) enginePromise = import(new URL('javascripts/search-core.mjs', base))
          .then(({SearchEngine}) => new SearchEngine(compact, index))
          .catch(error => { enginePromise = null; throw error; });
        return (await enginePromise).search(query, filters);
      };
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
      const search = async (query, filters) => {
        if (worker) {
          try { return await call({ type: 'search', query, filters }); }
          catch { /* Keep the typed request and finish with the local engine. */ }
        }
        return fallbackSearch(query, filters);
      };
      return { compact, index, search, base };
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
      if (query.length < 2) { region.replaceChildren(); return; }
      timer = setTimeout(async () => {
        try {
          const service = await load(), result = await service.search(query, {});
          if (current !== sequence) return;
          region.replaceChildren();
          const all = document.createElement('a');
          const url = new URL('find/', base); url.searchParams.set('w', query);
          all.href = url.href; all.textContent = 'Universal catalogue search — ' + result.hits.length.toLocaleString() + ' works';
          region.append(all);
          for (const hit of result.hits.slice(0, 5)) {
            const work = service.compact.works[hit.index], place = service.compact.places[work[5]];
            const a = document.createElement('a');
            a.href = new URL(place[0], base).href;
            a.textContent = work[0] + ' — ' + place[2];
            region.append(a);
          }
        } catch { if (current === sequence) region.textContent = 'Universal search unavailable. Use Find a Work to retry.'; }
      }, 160);
    });
  }
  function init() {
    initOverlay();
    document.querySelectorAll('[data-universal-search-form]').forEach(form => {
      if (form.dataset.ready) return;
      form.dataset.ready = '1';
      form.action = new URL('find/', base).href;
      form.addEventListener('submit', event => {
        event.preventDefault();
        const url = new URL('find/', base);
        const input = form.querySelector('input');
        url.searchParams.set('w', input.value.trim());
        location.assign(url.href);
      });
    });
  }
  if (window.document$?.subscribe) window.document$.subscribe(init);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
