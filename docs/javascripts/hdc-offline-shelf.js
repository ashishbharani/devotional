/* User-saved Sanskrit text lives in a cache scoped to this site's path. */
(() => {
  'use strict';
  const base = new URL('../', document.currentScript.src);
  const cacheName = `dhc-offline-shelf-v1:${base.pathname}`;
  const chapterAsset = number => new URL(`assets/reader-offline/bhagavad-gita-chapter-${number}.txt`, base).href;
  const chapters = new Map(Array.from({length: 18}, (_, i) => [chapterAsset(i + 1), i + 1]));
  const caption = number => `Bhagavad Gita chapter ${number}`;
  let activeRoot;
  let listeners;

  // A cached response header is not evidence that its current body is intact.
  async function verifiedBytes(response, digest, size) {
    if (!response || !/^[a-f0-9]{64}$/.test(digest || '')) return null;
    const bytes = await response.arrayBuffer();
    if (!bytes.byteLength || (size !== undefined && bytes.byteLength !== size)) return null;
    const fingerprint = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), b => b.toString(16).padStart(2, '0')).join('');
    return fingerprint === digest ? bytes : null;
  }

  function chapterButton(text, action, number) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = text;
    button.setAttribute('aria-label', `${text} ${caption(number)}`);
    button.dataset.offlineAction = action;
    button.dataset.offlineChapter = String(number);
    return button;
  }

  function reader(root, signal) {
    const save = root.querySelector('[data-save-offline]');
    const status = root.querySelector('[data-offline-save-status]');
    if (!save || !status) return;
    const chapter = save.dataset.offlineChapter;
    // A previously cached chapter may still contain the former download link.
    // Accept only the same canonical allowlisted URL, then remove that affordance.
    const legacy = root.querySelector('a[download]');
    const legacyNumber = legacy && chapters.get(legacy.href);
    if (legacyNumber) {
      legacy.remove();
      if (chapter === undefined) save.dataset.offlineChapter = String(legacyNumber);
    }
    const number = chapter === undefined ? legacyNumber :
      /^(?:[1-9]|1[0-8])$/.test(chapter) ? Number(chapter) : null;
    const url = number && chapterAsset(number);
    const size = Number(save.dataset.size);
    const digest = save.dataset.sha256;
    if (!number || chapters.get(url) !== number || !Number.isInteger(size) || size <= 0 || !/^[a-f0-9]{64}$/.test(digest)) return;
    save.hidden = false;
    save.addEventListener('click', async () => {
      if (save.disabled) return;
      save.disabled = true;
      status.textContent = 'Saving chapter…';
      try {
        const saved = await caches.match(url, {cacheName});
        if (saved?.headers.get('X-DHC-SHA256') !== digest || !await verifiedBytes(saved, digest, size)) {
          const response = await fetch(url, {cache: 'no-store', redirect: 'error'});
          if (!response.ok) throw new Error('Chapter download failed');
          const bytes = await verifiedBytes(response, digest, size);
          if (!bytes) throw new Error('Chapter content mismatch');
          const cache = await caches.open(cacheName);
          await cache.put(url, new Response(bytes, {headers: {'Content-Type': 'text/plain; charset=utf-8', 'X-DHC-SHA256': digest}}));
        }
        const stored = await caches.match(url, {cacheName});
        if (stored?.headers.get('X-DHC-SHA256') !== digest || !await verifiedBytes(stored, digest, size))
          throw new Error('Chapter was cleared or damaged during save');
        status.textContent = `${caption(number)} is saved on your Offline Shelf.`;
      } catch (_) {
        status.textContent = 'The chapter could not be saved. Check your connection or browser storage and try again.';
      } finally { save.disabled = false; }
    }, {signal});
  }

  function shelf(root, signal) {
    const get = selector => root.querySelector(selector);
    const list = get('[data-offline-items]');
    const inventory = get('[data-offline-inventory]');
    const status = get('[data-offline-action]');
    const clear = get('[data-offline-clear]');
    const consent = get('[data-offline-consent]');
    const clearButton = get('[data-offline-clear-confirm]');
    const reading = get('[data-offline-reading]');
    const title = get('[data-offline-reading-title]');
    const text = get('[data-offline-text]');
    const listHeading = get('#offline-shelf-items');
    let rendered = '';
    let run = 0;
    let selection = 0;
    let busy = false;

    function closeChapter() {
      const number = selection;
      selection = 0;
      reading.hidden = true;
      text.textContent = '';
      return list.querySelector(`[data-offline-action="open"][data-offline-chapter="${number}"]`);
    }

    async function refresh() {
      const request = ++run;
      try {
        const cache = await caches.open(cacheName);
        const rows = await Promise.all((await cache.keys()).filter(entry => chapters.has(entry.url)).map(async entry => {
          const response = await cache.match(entry);
          return response ? [chapters.get(entry.url), (await response.blob()).size] : null;
        }));
        if (signal.aborted || request !== run) return;
        const saved = rows.filter(Boolean).sort(([a], [b]) => a - b);
        const snapshot = JSON.stringify(saved);
        if (rendered === snapshot) return;
        const active = document.activeElement;
        const focus = list.contains(active) ? active.dataset : null;
        const closingSelection = selection && !saved.some(([number]) => number === selection);
        const orphanedFocus = (closingSelection && reading.contains(active)) || (!saved.length && clear.contains(active));
        rendered = snapshot;
        list.replaceChildren();
        for (const [number, size] of saved) {
          const li = document.createElement('li');
          const controls = document.createElement('div');
          controls.className = 'hdc-practice-controls';
          controls.append(chapterButton('Open', 'open', number), chapterButton('Remove', 'remove', number));
          li.append(`${caption(number)} · ${size.toLocaleString()} bytes`, controls);
          list.append(li);
        }
        const size = saved.reduce((total, [, bytes]) => total + bytes, 0);
        inventory.textContent = saved.length ? `${saved.length} ${saved.length === 1 ? 'chapter' : 'chapters'} stored · ${size.toLocaleString()} bytes total.` : 'Your Offline Shelf is empty.';
        clear.hidden = !saved.length;
        if (closingSelection) closeChapter();
        if (focus) (list.querySelector(`[data-offline-action="${focus.offlineAction}"][data-offline-chapter="${focus.offlineChapter}"]`) || listHeading).focus();
        else if (orphanedFocus) listHeading.focus();
      } catch (_) {
        if (signal.aborted || request !== run) return;
        const active = document.activeElement;
        const orphanedFocus = list.contains(active) || reading.contains(active) || clear.contains(active);
        rendered = '';
        list.replaceChildren();
        clear.hidden = true;
        closeChapter();
        if (orphanedFocus) listHeading.focus();
        inventory.textContent = 'Browser storage is unavailable.';
      }
    }

    list.addEventListener('click', async event => {
      const button = event.target.closest('[data-offline-chapter]');
      if (!button || busy) return;
      const number = Number(button.dataset.offlineChapter);
      const url = chapterAsset(number);
      if (!chapters.has(url)) return;
      busy = true;
      try {
        const cache = await caches.open(cacheName);
        if (button.dataset.offlineAction === 'open') {
          const response = await cache.match(url);
          if (!response) throw new Error('Chapter no longer stored');
          const bytes = await verifiedBytes(response, response.headers.get('X-DHC-SHA256'));
          if (signal.aborted) return;
          if (!bytes) {
            status.textContent = 'This saved chapter could not be verified. Re-save it online or remove this copy.';
            return;
          }
          const content = new TextDecoder().decode(bytes);
          selection = number;
          title.textContent = caption(number);
          text.textContent = content;
          reading.hidden = false;
          title.focus();
          status.textContent = '';
        } else {
          await cache.delete(url);
          status.textContent = `${caption(number)} removed from this shelf.`;
        }
      } catch (_) { status.textContent = 'The chapter could not be opened or removed. Refresh the shelf and try again.'; }
      finally { busy = false; await refresh(); }
    }, {signal});
    get('[data-offline-close]').addEventListener('click', () => (closeChapter() || listHeading).focus(), {signal});
    consent.addEventListener('change', () => { clearButton.disabled = !consent.checked; }, {signal});
    clearButton.addEventListener('click', async () => {
      if (!consent.checked || busy) return;
      busy = true;
      consent.checked = false;
      clearButton.disabled = true;
      listHeading.focus();
      try {
        await caches.delete(cacheName);
        status.textContent = 'All stored chapters were cleared.';
      } catch (_) { status.textContent = 'Browser storage could not clear the shelf.'; }
      finally { busy = false; await refresh(); }
    }, {signal});
    window.addEventListener('focus', refresh, {signal});
    window.addEventListener('pageshow', refresh, {signal});
    root.hidden = false;
    refresh();
  }

  function init() {
    const root = document.querySelector('[data-offline-shelf],[data-offline-save]');
    if (root === activeRoot) return;
    listeners?.abort();
    activeRoot = root;
    if (!root) return;
    listeners = new AbortController();
    if (root.hasAttribute('data-offline-shelf')) shelf(root, listeners.signal);
    else reader(root, listeners.signal);
  }

  if (window.document$?.subscribe) window.document$.subscribe(init);
  else document.addEventListener('DOMContentLoaded', init, {once: true});
  window.addEventListener('pageshow', init);
})();
