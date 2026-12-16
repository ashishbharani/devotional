/* An optional entry shortcut, not an automatic navigation or reading history. */
(() => {
  const script = document.currentScript;
  const home = new URL('../', script.src);
  const key = 'dhc:last-primary-room:v1';
  const rooms = new Map([
    ['darshan', ['Darshan', '#darshan']],
    ['find', ['Find', 'find/']],
    ['library', ['Library', 'library/']],
    ['reader', ['Sacred Reader', 'reader/']],
    ['panchang', ['Panchang', 'panchang/']]
  ]);
  const matchPath = (target, path) => target.pathname === path.replace(/\/index\.html$/, '/');
  function refresh(event) {
    if (document.querySelector('[data-hdc-not-found]')) return;
    const readerUrl = new URL('reader/', home);
    const readerAvailable = [...document.querySelectorAll('#abp-navigation a[href]')]
      .some(link => link.href === readerUrl.href);
    try {
      // A different tab may update the shortcut; never write its choice back.
      if (event?.type !== 'storage') for (const [id, [, route]] of rooms) {
        const target = new URL(route, home);
        if ((id !== 'reader' || readerAvailable) && matchPath(target, location.pathname) &&
            (!target.hash || target.hash === location.hash)) {
          if (localStorage.getItem(key) !== id) localStorage.setItem(key, id);
          break;
        }
      }
    } catch { /* Normal browsing remains available with storage blocked. */ }
    const wrapper = document.querySelector('[data-room-resume]');
    if (!wrapper) return;
    const link = wrapper.querySelector('a');
    // Remove any old link before validating current storage, including on BFCache restore.
    wrapper.hidden = true;
    link.removeAttribute('href');
    link.textContent = '';
    try {
      const id = localStorage.getItem(key);
      const room = rooms.get(id);
      if (!room || (id === 'reader' && !readerAvailable) ||
          (id === 'darshan' && location.hash === '#darshan')) return;
      const [label, route] = room;
      link.href = new URL(route, home).href;
      link.textContent = 'Resume: ' + label;
      wrapper.hidden = false;
    } catch { /* No shortcut without a readable, supported room. */ }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', refresh);
  else refresh();
  if (typeof document$ !== 'undefined') document$.subscribe(refresh);
  window.addEventListener('pageshow', refresh);
  window.addEventListener('hashchange', refresh);
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) refresh(event);
  });
})();
