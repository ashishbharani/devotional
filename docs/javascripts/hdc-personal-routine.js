(() => {
  'use strict';
  const key = "dhc-devotional-routine-v1";
  const practiceIds = new Set(['darshan', 'read', 'recite', 'japa', 'reflect']);
  const selectedPractices = (value, allowed = practiceIds) => Array.isArray(value)
    ? [...new Set(value.filter(id => allowed.has(id)))] : [];
  const loadRoutine = () => JSON.parse(localStorage.getItem(key) || 'null');
  globalThis.hdcDailyRoutineCount = () => selectedPractices(loadRoutine()?.selected).length;
  const asLocalDate = () => {
    const d = new Date();
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(p => String(p).padStart(2, '0')).join('-');
  };
  let checkDay = () => {};
  function setup(root) {
    if (!root || root.dataset.ready) return;
    root.dataset.ready = 'true';
    const $ = s => root.querySelector(s);
    const form = $('form'), today = $('[data-routine-today]'), list = $('[data-routine-list]');
    const status = $('[data-routine-status]'), confirm = $('[data-routine-confirm]');
    const picker = [...form.elements].filter(el => el.name === 'practice');
    const names = new Map(picker.map(el => [el.value, el.labels[0].textContent.trim()]));
    let state = {selected:[], done:[], day:asLocalDate()};
    const say = value => { status.textContent = value; };
    try {
      const raw = loadRoutine();
      if (raw && typeof raw === 'object') {
        state.selected = selectedPractices(raw.selected, names);
        state.done = raw.day === state.day ? selectedPractices(raw.done, new Set(state.selected)) : [];
      }
    } catch (_) {}
    const store = caption => {
      try { localStorage.setItem(key, JSON.stringify(state)); say(caption); }
      catch (_) { say(caption + ' This browser did not save it. Use Download checklist to keep a copy.'); }
    };
    function draw() {
      list.replaceChildren();
      for (const id of state.selected) {
        const label = document.createElement('label'), input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = state.done.includes(id);
        input.addEventListener('change', () => {
          const currentDay = asLocalDate();
          if (state.day !== currentDay) {
            state.day = currentDay;
            state.done = [];
            for (const box of list.querySelectorAll('input')) if (box !== input) box.checked = false;
          }
          state.done = state.done.filter(item => item !== id);
          if (input.checked) state.done.push(id);
          store(state.done.length + ' of ' + state.selected.length + ' done today.');
        });
        label.append(input, document.createTextNode(' ' + names.get(id)));
        list.append(label);
      }
      today.hidden = !state.selected.length;
    }
    function rollover() {
      if (document.hidden || root.hidden || state.day === asLocalDate()) return;
      state.day = asLocalDate(); state.done = [];
      for (const box of list.querySelectorAll('input')) box.checked = false;
      say('A new day. Today’s checklist has reset.');
    }
    picker.forEach(el => { el.checked = state.selected.includes(el.value); });
    form.addEventListener('submit', event => {
      event.preventDefault();
      rollover();
      state.selected = picker.filter(el => el.checked).map(el => el.value);
      state.done = selectedPractices(state.done, new Set(state.selected));
      confirm.hidden = true;
      draw();
      store(state.selected.length ? 'Routine saved.' : 'No practices selected.');
    });
    $('[data-routine-clear]').addEventListener('click', () => {
      confirm.hidden = false; $('[data-routine-cancel]').focus();
    });
    $('[data-routine-cancel]').addEventListener('click', () => {
      confirm.hidden = true; $('[data-routine-clear]').focus();
    });
    $('[data-routine-confirm-clear]').addEventListener('click', () => {
      confirm.hidden = true; state = {selected:[], done:[], day:asLocalDate()};
      picker.forEach(el => { el.checked = false; }); draw();
      try { localStorage.removeItem(key); say('Routine cleared.'); }
      catch (_) { say('Routine cleared for this visit. Browser storage was unavailable.'); }
      picker[0].focus();
    });
    $('[data-routine-download]').addEventListener('click', () => {
      rollover();
      const lines = ['My Devotional Routine', state.day, '', ...state.selected.map(id => (state.done.includes(id) ? '[x] ' : '[ ] ') + names.get(id))];
      const url = URL.createObjectURL(new Blob([lines.join('\n') + '\n'], {type:'text/plain;charset=utf-8'}));
      const link = document.createElement('a'); link.href = url; link.download = 'devotional-routine-' + state.day + '.txt';
      link.click(); setTimeout(() => URL.revokeObjectURL(url), 1500); say('Checklist download started.');
    });
    checkDay = () => { if (root.isConnected) rollover(); };
    draw(); root.hidden = false;
  }
  const init = () => setup(document.querySelector('[data-hdc-routine]'));
  document.addEventListener('visibilitychange', () => checkDay());
  window.addEventListener('pageshow', () => checkDay());
  init();
  if (typeof document$ !== 'undefined') document$.subscribe(init);
})();
