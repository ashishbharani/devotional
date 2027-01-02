(() => {
  'use strict';
  function init() {
    for (const area of document.querySelectorAll('[data-reading-plan]')) {
      if (area.dataset.ready) continue;
      const key = 'dhc-reading-plan-v1-' + area.dataset.readingPlan;
      const days = [...area.querySelectorAll('[data-plan-day]')];
      const status = area.querySelector('[data-plan-status]');
      const actions = area.querySelector('[data-plan-actions]');
      const next = area.querySelector('[data-plan-next]');
      const mark = area.querySelector('[data-plan-mark]');
      const undo = area.querySelector('[data-plan-undo]');
      if (!days.length || !status || !actions || !next || !mark || !undo) continue;
      area.dataset.ready = 'true';
      let count = 0;
      function update() {
        status.textContent = count === days.length
          ? 'Plan complete. All ' + days.length + ' days are marked read.'
          : count + ' of ' + days.length + ' days marked read. Next: Day ' + (count + 1) + '.';
        if (count < days.length) next.setAttribute('href', days[count].getAttribute('href'));
        else next.removeAttribute('href');
        next.hidden = count === days.length;
        mark.disabled = count === days.length;
        undo.disabled = count === 0;
      }
      try {
        const saved = localStorage.getItem(key);
        if (saved !== null) {
          if (!/^\d+$/.test(saved) || Number(saved) > days.length) throw new Error('Invalid progress');
          count = Number(saved);
        }
      } catch {
        status.textContent = 'Saved progress is unavailable. All reading links are still usable.';
        continue;
      }
      function save(target) {
        if (target < 0 || target > days.length) return;
        try { localStorage.setItem(key, String(target)); }
        catch {
          status.textContent = 'Progress could not be saved. You can still use the reading links.';
          return;
        }
        const focused = document.activeElement;
        count = target;
        update();
        // Completing/undoing the boundary disables its initiating button.
        // Keep keyboard focus in this plan instead of dropping it to BODY.
        if (focused === mark && mark.disabled) undo.focus();
        else if (focused === undo && undo.disabled) mark.focus();
      }
      actions.hidden = false;
      update();
      mark.addEventListener('click', () => save(count + 1));
      undo.addEventListener('click', () => save(count - 1));
    }
  }
  init();
  if (typeof document$ !== 'undefined') document$.subscribe(init);
})();
