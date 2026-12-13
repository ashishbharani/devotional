(() => {
  'use strict';
  const initialized = new WeakSet();
  let syncHash = () => {};
  function init() {
    const picker = document.getElementById('practice-time-picker');
    if (!picker) {
      syncHash = () => {};
      return;
    }
    if (initialized.has(picker)) return;
    const select = document.getElementById('practice-time');
    const fallback = document.getElementById('practice-time-links');
    const status = document.getElementById('practice-time-status');
    const sessions = [...document.querySelectorAll('#practice-sessions [data-practice-duration]')];
    const byTime = new Map(sessions.map(section => [section.dataset.practiceDuration, section]));
    if (!select || !fallback || !status || byTime.size !== 3 ||
        [...select.options].some(option => !byTime.has(option.value))) return;

    const render = (value, announce = false) => {
      if (!byTime.has(value)) return;
      select.value = value;
      for (const [key, section] of byTime) section.hidden = key !== value;
      if (announce) status.textContent = byTime.get(value).querySelector('h2').textContent + ' shown below.';
    };
    syncHash = () => {
      if (!picker.isConnected) return;
      const hash = location.hash.slice(1);
      if (byTime.has(hash)) render(hash);
      else if (!hash) render(select.options[0].value);
    };
    render(select.options[0].value);
    syncHash();
    select.addEventListener('change', () => render(select.value, true));
    initialized.add(picker);
    fallback.hidden = true;
    picker.hidden = false;
  }
  window.addEventListener('hashchange', () => syncHash());
  init();
  if (typeof document$ !== 'undefined') document$.subscribe(init);
})();
