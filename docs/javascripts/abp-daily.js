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
      const record = saved && typeof saved === 'object' && !Array.isArray(saved) && !Object.hasOwn(saved, 'schema');
      let target, label = 'Continue reading';
      if (record && typeof saved.lastReadingPath === 'string' &&
          typeof saved.lastPassage === 'string' && /^[-a-z0-9]{1,80}$/.test(saved.lastPassage)) {
        const { lastReadingPath:path, lastPassage:id, passages } = saved;
        const flags = id === 'gita-2-47' ? saved :
          passages && typeof passages === 'object' && !Array.isArray(passages) && Object.hasOwn(passages,id) ? passages[id] : null;
        if (path.startsWith(base.pathname) &&
            /^[-a-z0-9]+\/chapter-[1-9]\d*\/(?:part-[1-9]\d*\/)?$/.test(path.slice(base.pathname.length)) &&
            (flags?.bookmark === true || flags?.read === true)) {
          target = path + '#' + id;
          if (id === 'gita-2-47') label = 'Continue reading: Bhagavad Gita 2.47';
        }
      }
      if (!target && record && (saved.bookmark === true || saved.read === true)) {
        target = new URL('bhagavad-gita/chapter-2/#gita-2-47', base).href;
        label = 'Continue reading: Bhagavad Gita 2.47';
      }
      reader.hidden = !target;
      link.setAttribute('href', target || base.href);
      link.textContent = label;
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
