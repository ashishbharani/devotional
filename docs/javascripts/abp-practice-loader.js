/* Load local Reader and Journey controls only on pages that can use them. */
(() => {
  'use strict';
  const base = document.currentScript.src;
  const modules = [
    {path:'abp-practice.js', where:'[data-reader], [data-sanctuary], [data-reader-hub-resume], [data-reader-verse-index], [data-reader-level-guide], [data-recording-shelf-audio]'},
    {path:'abp-journeys.js', where:'[data-journey], [data-saved-shelf]'},
  ];
  const requested = new Set();
  function maybeLoadTools() {
    for (const {path, where} of modules) {
      if (requested.has(path) || !document.querySelector(where)) continue;
      requested.add(path);
      const script = document.createElement('script');
      script.src = new URL(path, base).href;
      script.addEventListener('error', () => {
        requested.delete(path);
        script.remove();
      }, {once: true});
      document.head.append(script);
    }
  }
  document.addEventListener('DOMContentLoaded', maybeLoadTools, {once: true});
  window.addEventListener('pageshow', maybeLoadTools);
  window.document$?.subscribe?.(maybeLoadTools);
  maybeLoadTools();
})();
