/* Read-only enhancement: keep the existing Japa store and counter authoritative. */
(() => {
  'use strict';
  function render() {
    const resume = document.querySelector('[data-daily-resume]');
    const reader = document.querySelector('[data-daily-reader]');
    if (!resume && !reader) return;
    let count = 0;
    try {
      const value = JSON.parse(localStorage.getItem('abp-japa-state-v1') || 'null');
      if (Number.isSafeInteger(value?.count) && value.count > 0) count = value.count;
    } catch (_) { /* missing, malformed or blocked storage: neutral discovery */ }
    if (resume) {
      resume.hidden = count === 0;
      resume.querySelector('[data-daily-count]').textContent = count ? count.toLocaleString() : '';
    }
    if (reader) {
      let saved;
      try { saved = JSON.parse(localStorage.getItem('hdc-reader-v1') || 'null'); } catch (_) {}
      const link = reader.querySelector('a');
      const base = new URL(reader.dataset.readerHome, location.href);
      let target;
      if (typeof saved?.lastReadingPath === 'string' && /^[-a-z0-9]{1,80}$/.test(saved.lastPassage || '')) {
        const flags = saved.lastPassage === 'gita-2-47' ? saved : saved.passages?.[saved.lastPassage];
        try {
          const url = new URL(saved.lastReadingPath, location.origin);
          if (url.origin === base.origin && url.pathname.startsWith(base.pathname) && !url.search && !url.hash &&
              (flags?.bookmark === true || flags?.read === true)) {
            url.hash = saved.lastPassage;
            target = url;
          }
        } catch (_) { /* Ignore malformed saved paths. */ }
      }
      if (!target && (saved?.bookmark === true || saved?.read === true)) {
        target = new URL('bhagavad-gita/chapter-2/#gita-2-47', base);
      }
      reader.hidden = !target;
      if (target) link.href = target;
    }
  }
  window.addEventListener('storage', event => {
    if (['abp-japa-state-v1', 'hdc-reader-v1', null].includes(event.key)) render();
  });
  window.addEventListener('pageshow', render);
  if (window.document$?.subscribe) window.document$.subscribe(render);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render, {once:true});
  else render();
})();
