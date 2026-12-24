(() => {
  'use strict';
  function init() {
    const area = document.querySelector('[data-learning-path]');
    if (!area || area.dataset.learningReady || !globalThis.hdcLocalState) return;
    area.dataset.learningReady = 'true';
    const id = area.dataset.learningPath;
    const marks = [...area.querySelectorAll('[data-learning-mark]')];
    const ids = marks.map(mark => mark.dataset.learningMark);
    const status = area.querySelector('[data-learning-status]');
    const next = area.querySelector('[data-learning-next]');
    const nextRow = area.querySelector('[data-learning-next-row]');
    const consent = area.querySelector('[data-learning-consent]');
    const save = area.querySelector('[data-learning-save]');
    const reload = area.querySelector('[data-learning-reload]');
    const eraseConsent = area.querySelector('[data-learning-erase-consent]');
    const erase = area.querySelector('[data-learning-erase]');
    const valid = value => Object.keys(value).length === 2 && value.schema === 1 &&
      Array.isArray(value.completed) && value.completed.length <= ids.length &&
      new Set(value.completed).size === value.completed.length &&
      value.completed.every(mark => ids.includes(mark));
    const record = hdcLocalState.create({
      key: 'hdc-learning-paths-v1-' + id, defaults: {schema: 1, completed: []}, validate: valid
    });
    let available = false;
    function updateButtons() {
      save.disabled = !available || !consent.checked;
      erase.disabled = !available || !eraseConsent.checked;
    }
    function show(value, message) {
      marks.forEach(mark => { mark.checked = value.completed.includes(mark.dataset.learningMark); });
      const pending = ids.find(id => !value.completed.includes(id));
      nextRow.hidden = !pending;
      if (pending) next.setAttribute('href', '#lesson-' + pending);
      else next.removeAttribute('href');
      status.textContent = message + ' ' + value.completed.length + ' of ' + ids.length + ' sessions marked completed.';
    }
    function load() {
      try {
        const value = record.reload();
        available = true;
        show(value, 'Saved progress loaded.');
      } catch (_) {
        available = false;
        status.textContent = 'Saved progress is unavailable or unsupported. Existing data has not been changed. All learning links remain usable.';
      }
      consent.checked = false;
      eraseConsent.checked = false;
      updateButtons();
    }
    function write(value, message) {
      try {
        const result = record.write(value, {allowVisitOnly: false});
        if (!result.persisted) {
          status.textContent = 'Progress could not be saved. Your choices are still visible; existing saved marks have not changed.';
          return false;
        }
        show(result.value, message);
        return true;
      } catch (_) {
        available = false;
        status.textContent = 'Saved progress changed or is unavailable. Your choices are still visible. Reload saved progress before saving again.';
        updateButtons();
        return false;
      }
    }
    area.querySelector('[data-learning-controls]').hidden = false;
    marks.forEach(mark => mark.closest('[data-learning-mark-row]').hidden = false);
    consent.addEventListener('change', updateButtons);
    eraseConsent.addEventListener('change', updateButtons);
    save.addEventListener('click', () => {
      if (!available || !consent.checked) return;
      if (write({schema: 1, completed: marks.filter(mark => mark.checked).map(mark => mark.dataset.learningMark)}, 'Saved only in this browser.')) {
        consent.checked = false;
        updateButtons();
      }
    });
    erase.addEventListener('click', () => {
      if (!available || !eraseConsent.checked) return;
      if (write({schema: 1, completed: []}, 'Learning path marks cleared. Other saved records are unchanged.')) {
        consent.checked = false;
        eraseConsent.checked = false;
        updateButtons();
      }
    });
    reload.addEventListener('click', () => {
      // Require explicit consent before replacing an unsaved checkbox selection.
      if (marks.some(mark => mark.checked !== record.snapshot().completed.includes(mark.dataset.learningMark)) &&
          !globalThis.confirm('Replace your current selections with saved learning progress?')) return;
      load();
    });
    globalThis.addEventListener('storage', event => {
      if (event.key === 'hdc-learning-paths-v1-' + id || event.key === null) {
        available = false;
        status.textContent = 'Progress may have changed in another tab. Your current selections are kept. Reload saved progress to continue.';
        updateButtons();
      }
    });
    load();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  if (typeof document$ !== 'undefined') document$.subscribe(init);
})();
