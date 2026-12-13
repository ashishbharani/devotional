(() => {
  'use strict';
  const dayMs = 86400000;
  const anchor = Date.UTC(2026, 11, 14); // Monday; a stable anchor, not a festival date.
  function init() {
    const area = document.querySelector('[data-weekly-devotion]');
    if (!area || area.dataset.initialized) return;
    const status = area.querySelector('[data-weekly-status]');
    const cards = [...area.querySelectorAll('[data-weekly-card]')];
    if (!status || !cards.length) return;
    const now = new Date();
    // Convert the visitor's local civil date, not the instant, to a day number.
    const day = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    const week = Math.floor((day - anchor) / (7 * dayMs));
    const selected = cards[((week % cards.length) + cards.length) % cards.length];
    const title = selected.querySelector('h2');
    if (!title) return;
    area.dataset.initialized = 'true';
    selected.classList.add('hdc-weekly-current');
    area.insertBefore(selected, cards[0]);
    status.hidden = false;
    status.textContent = 'This week: ' + title.textContent;
  }
  init();
  if (typeof document$ !== 'undefined') document$.subscribe(init);
})();
