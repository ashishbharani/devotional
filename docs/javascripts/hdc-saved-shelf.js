/* Read the existing local stores. Loading the shelf does not write to them. */
(() => {
  'use strict';
  const base = new URL('../', document.currentScript.src);
  const readerKey = 'hdc-reader-v1';
  const primary = 'gita-2-47';
  let index;
  let activeRoot;
  let listeners;

  function passageIndex() {
    index ??= fetch(new URL('assets/saved-passages.json', base)).then(response => {
      if (!response.ok) throw new Error('Passage index unavailable');
      return response.json();
    }).catch(error => { index = undefined; throw error; });
    return index;
  }
  globalThis.hdcSavedPassageIndex = passageIndex;

  function item(label, href, detail = '') {
    const li = document.createElement('li');
    if (href) {
      const link = document.createElement('a');
      link.href = href;
      link.textContent = label;
      li.append(link);
    } else {
      li.textContent = label;
    }
    if (detail) li.append(' · ' + detail);
    return li;
  }

  function favouriteLink(path) {
    // Reuse the same guarded navigation as Favourites. Keep the legacy guard
    // if a previously cached application script has not yet refreshed.
    if (typeof globalThis.abpFavourites?.catalogueHref === "function") {
      return globalThis.abpFavourites.catalogueHref(path);
    }
    try {
      const url = new URL(path, base);
      if (url.origin === base.origin && !url.username && !url.password &&
          url.pathname.startsWith(base.pathname + 'categories/')) return url.href;
    } catch (_) { /* An invalid record still has a safe discovery route. */ }
    return new URL('find/', base).href;
  }

  function init() {
    const root = document.querySelector('[data-saved-shelf]');
    if (root === activeRoot) return;
    listeners?.abort();
    activeRoot = root;
    if (!root) return;
    listeners = new AbortController();
    const {signal} = listeners;
    const get = selector => root.querySelector(selector);
    let bookmarkRun = 0;
    let favouriteRun = 0;

    async function bookmarks() {
      const run = ++bookmarkRun;
      const list = get('[data-shelf-bookmarks]');
      const status = get('[data-shelf-bookmark-status]');
      // A cross-tab change can remove the active link while its replacement
      // is being resolved. Keep focus in this section, without preserving stale data.
      const focused = document.activeElement;
      const heading = status.previousElementSibling;
      const restore = focused?.matches('a') && list.contains(focused) ? focused.href : null;
      if (restore && heading?.matches('h2')) {
        heading.tabIndex = -1;
        heading.focus();
      }
      list.replaceChildren();
      try {
        const raw = localStorage.getItem(readerKey);
        const reader = globalThis.hdcLocalState.createReader().check(raw);
        const ids = Object.keys(reader.passages || {}).filter(id => id !== primary && reader.passages[id].bookmark);
        const legacy = (raw === null || !Object.hasOwn(JSON.parse(raw), 'bookmark')) &&
          localStorage.getItem('dhc-preview-saved-verse') === 'bhagavad-gita-2.47';
        if (reader.bookmark || legacy) ids.unshift(primary);
        if (!ids.length) { status.textContent = 'No Reader bookmarks saved yet.'; return; }
        status.textContent = `${ids.length} saved. Finding passage links…`;
        const {routes, passages} = await passageIndex();
        if (signal.aborted || bookmarkRun !== run) return;
        const rows = ids.map(id => {
          const match = Object.hasOwn(passages, id) && passages[id];
          if (!match) return item(id, null, 'Passage unavailable in this edition');
          const [path, title] = routes[match[0]];
          const url = new URL(path, base);
          url.hash = id;
          const label = match[1].startsWith(title) ? match[1] : `${title} · ${match[1]}`;
          return item(label, url.href);
        });
        rows.forEach(row => list.append(row));
        if (restore && document.activeElement === heading) {
          [...list.querySelectorAll('a')].find(link => link.href === restore)?.focus();
        }
        status.textContent = `${ids.length} Reader ${ids.length === 1 ? 'bookmark' : 'bookmarks'}.`;
      } catch (_) {
        if (!signal.aborted && bookmarkRun === run) status.textContent = 'Reader bookmarks or passage links are unavailable. Try again when connected.';
      }
    }

    function routines() {
      const list = get('[data-shelf-routines]');
      const status = get('[data-shelf-routine-status]');
      const unavailable = [];
      list.replaceChildren();
      try {
        for (const {id, name, minutes} of globalThis.hdcSavedRoutines()) {
          const url = new URL('journeys/', base);
          url.hash = new URLSearchParams({routine: id}).toString();
          list.append(item(name, url.href, `${minutes} minutes`));
        }
      } catch (_) { unavailable.push('Saved routines are unavailable.'); }
      try {
        const count = globalThis.hdcDailyRoutineCount();
        if (count) list.append(item('Daily checklist', new URL('tools/my-devotional-routine/', base), `${count} ${count === 1 ? 'practice' : 'practices'}`));
      } catch (_) { unavailable.push('The daily checklist is unavailable.'); }
      status.textContent = unavailable.join(' ') || (list.children.length ? '' : 'No devotional routines saved yet.');
    }

    async function favourites(event) {
      const run = ++favouriteRun;
      const list = get('[data-shelf-favourites]');
      const status = get('[data-shelf-favourite-status]');
      if (event?.type === 'abp-favouritesscopechange') {
        list.replaceChildren();
        status.textContent = 'Loading favourites…';
      }
      try {
        const saved = await globalThis.abpFavourites.savedWorks();
        if (!saved || signal.aborted || run !== favouriteRun) return;
        list.replaceChildren();
        saved.sort((a, b) => b.savedAt - a.savedAt);
        for (const record of saved) list.append(item(record.title, favouriteLink(record.location), record.group));
        status.textContent = saved.length ? `${saved.length} favourite ${saved.length === 1 ? 'work' : 'works'}.` : 'No favourite works saved yet.';
      } catch (_) {
        if (signal.aborted || run !== favouriteRun) return;
        list.replaceChildren();
        status.textContent = 'Favourite works are unavailable in this browser.';
      }
    }

    document.addEventListener('abp-favouriteschange', favourites, {signal});
    document.addEventListener('abp-favouritesscopechange', favourites, {signal});
    document.addEventListener('hdc-reader-imported', bookmarks, {signal});
    document.addEventListener('hdc-routines-module-ready', routines, {signal});
    window.addEventListener('storage', event => {
      if (event.key === readerKey || event.key === 'dhc-preview-saved-verse' || event.key === null) bookmarks();
      if (['hdc-journey-routines-v1', 'dhc-devotional-routine-v1', null].includes(event.key)) routines();
    }, {signal});
    window.addEventListener('online', bookmarks, {signal});
    root.hidden = false;
    bookmarks();
    routines();
    favourites();
  }

  if (window.document$?.subscribe) window.document$.subscribe(init);
  else document.addEventListener('DOMContentLoaded', init, {once: true});
  window.addEventListener('pageshow', init);
})();
