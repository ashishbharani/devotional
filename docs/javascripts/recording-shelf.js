(() => {
  'use strict';
  const shelf = document.getElementById('dhc-recording-shelf');
  if (!shelf) return;
  const filters = shelf.querySelector('[data-recording-filters]');
  const type = filters.querySelector('[data-type]');
  const language = filters.querySelector('[data-language]');
  const status = shelf.querySelector('[data-recording-status]');
  const recordings = [...shelf.querySelectorAll('[data-recording]')];
  function update() {
    let count = 0;
    for (const entry of recordings) {
      entry.hidden = Boolean((type.value && type.value !== entry.dataset.recording) ||
        (language.value && language.value !== entry.dataset.lang));
      if (!entry.hidden) count++;
    }
    status.textContent = count === 0
      ? 'No reviewed recording matches both choices. Choose All types or All languages.'
      : `${count} reviewed recording${count === 1 ? '' : 's'}`;
  }
  filters.addEventListener('change', update);
  filters.style.cssText = 'display:flex;flex-wrap:wrap;gap:.9rem;margin-block:.9rem';
  filters.hidden = false;
  update();
})();
