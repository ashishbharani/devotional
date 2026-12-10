/* Forms are ready at render time, even when the full search indexes are unavailable. */
(() => {
 'use strict';
 let cleanup = () => {}, activeRoot;
 function init() {
  const root = document.querySelector('[data-discovery]');
  if (root && root === activeRoot) return;
  cleanup();
  if (!root) return;
  const controller = new AbortController(), {signal} = controller;
  activeRoot = root;
  cleanup = () => { controller.abort(); activeRoot = null; };
  const form = root.querySelector('form'), status = root.querySelector('[data-discovery-status]');
  const names = ['w', 'category', 'language', 'form'];
  const field = name => form.elements.namedItem(name);
  const path = location.pathname;
  const current = () => root.isConnected && !signal.aborted && location.pathname === path;
  function sync() {
   if (!current()) return;
   const url = new URL(location.href);
   for (const name of names) {
    const value = field(name).value;
    if (value) url.searchParams.set(name, value);
    else url.searchParams.delete(name);
   }
   if (url.href !== location.href) history.replaceState(history.state, '', url);
  }
  function restore() {
   if (!current()) return;
   const params = new URLSearchParams(location.search);
   field('w').value = params.get('w') || '';
   let ignored = false;
   for (const name of names.slice(1)) {
    const select = field(name), value = params.get(name) || '';
    select.value = [...select.options].some(o => o.value === value) ? value : '';
    if (value && select.value !== value) ignored = true;
   }
   status.hidden = !ignored;
   status.textContent = ignored ? 'Unsupported filter values were ignored.' : '';
   if (ignored) sync();
  }
  for (const type of ['input', 'change', 'submit']) form.addEventListener(type, sync, {signal});
  window.addEventListener('popstate', restore, {signal});
  restore();
 }
 window.addEventListener('pagehide', () => cleanup());
 window.addEventListener('pageshow', init);
 if (window.document$?.subscribe) window.document$.subscribe(init);
 else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, {once:true});
 else init();
})();
