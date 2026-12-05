/* Read-only enhancement: keep the existing Japa store and counter authoritative. */
(() => {
  'use strict';
  // Saved paths are written by the existing Reader. Accept only an
  // origin-relative chapter route within this homepage's own Pages scope.
  // Never use a saved value as HTML, an arbitrary link or a query string.
  function readingTarget(saved, homepage) {
    if (!saved || typeof saved !== 'object' || Array.isArray(saved) || Object.hasOwn(saved, 'schema')) return null;
    const legacy = saved.bookmark === true || saved.read === true;
    const id = saved.lastPassage, path = saved.lastReadingPath;
    const flags = id === 'gita-2-47' ? saved :
      saved.passages && typeof saved.passages === 'object' && !Array.isArray(saved.passages) && Object.hasOwn(saved.passages, id)
        ? saved.passages[id] : null;
    const base = homepage.replace(/index\.html$/, '').replace(/\/?$/, '/');
    if (typeof id === 'string' && /^[-a-z0-9]{1,80}$/.test(id) &&
        (flags?.bookmark === true || flags?.read === true) &&
        typeof path === 'string' && path.startsWith(base) &&
        /^reader\/[-a-z0-9]+\/chapter-[1-9]\d*\/(?:part-[1-9]\d*\/)?$/.test(path.slice(base.length))) {
      return { href: path + '#' + id, label: id === 'gita-2-47' ? 'Continue reading: Bhagavad Gita 2.47' : 'Continue saved reading' };
    }
    // Preserve the original scalar bookmark/read schema without migration.
    return legacy ? { href: 'reader/bhagavad-gita/chapter-2/#gita-2-47', label: 'Continue reading: Bhagavad Gita 2.47' } : null;
  }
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
      const target = readingTarget(saved, location.pathname);
      const link = reader.querySelector('a');
      reader.hidden = !target;
      if (link) {
        link.setAttribute('href', target?.href || 'reader/bhagavad-gita/chapter-2/#gita-2-47');
        link.textContent = target?.label || 'Continue reading: Bhagavad Gita 2.47';
      }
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
