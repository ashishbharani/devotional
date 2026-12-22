/* Load local Reader and Journey controls only on pages that can use them. */
(() => {
  'use strict';
  const entry = document.currentScript;
  const base = entry.src;
  const expected = new URL(base).pathname.split('/').at(-2);
  const integrity = {'abp-practice.js': entry.dataset.practiceIntegrity, 'abp-journeys.js': entry.dataset.journeysIntegrity};
  function notice(root) {
    if (!root || root.querySelector('[data-practice-version-notice]')) return;
    const status = document.createElement('p');
    status.dataset.practiceVersionNotice = '';
    status.setAttribute('role','status');
    status.textContent = 'These controls could not load safely. Reconnect and reopen this page to use them. Existing saved records have not been changed.';
    root.prepend(status);
  }
  globalThis.hdcPracticeVersionCompatible = root => {
    const marker = root?.dataset.hdcPracticeGraph;
    const ok = !marker || expected === marker;
    if (!ok) notice(root);
    return ok;
  };
  const modules = [
    {path:'abp-practice.js', where:'[data-reader], [data-sanctuary], [data-reader-hub-resume], [data-reader-verse-index], [data-reader-level-guide], [data-recording-shelf-audio]'},
    {path:'abp-journeys.js', where:'[data-journey], [data-saved-shelf]'},
  ];
  const requested = new Set();
  function maybeLoadTools() {
    for (const {path, where} of modules) {
      const root = document.querySelector(where);
      if (!root || !globalThis.hdcPracticeVersionCompatible(root) || requested.has(path)) continue;
      if (/^practice-[0-9a-f]{64}$/.test(expected) && !globalThis.hdcLocalState) { notice(root); continue; }
      requested.add(path);
      const script = document.createElement('script');
      script.src = new URL(path, base).href;
      if (integrity[path]) {
        script.integrity = integrity[path];
        script.crossOrigin = 'anonymous';
      }
      script.addEventListener('error', () => {
        requested.delete(path);
        script.remove();
        notice(document.querySelector(where));
      }, {once: true});
      document.head.append(script);
    }
  }
  document.addEventListener('DOMContentLoaded', maybeLoadTools, {once: true});
  window.addEventListener('pageshow', maybeLoadTools);
  window.document$?.subscribe?.(maybeLoadTools);
  maybeLoadTools();
})();
