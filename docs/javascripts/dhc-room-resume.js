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
    ['panchang', ['Panchang', 'panchang/']],
    ['tools', ['Tools', 'tools/']]
  ]);
  const matchPath = (target, path) => target.pathname === path.replace(/\/index\.html$/, '/');
  function refresh(event) {
    if (document.querySelector('[data-hdc-not-found]')) return;
    // The complete directory lists only routes emitted by this build. The
    // visible primary rail/dock may differ across layouts and build profiles.
    const directoryRoutes = new Set([...document.querySelectorAll('#abp-navigation a[href]')].map(link => link.href));
    const isAvailable = (id, route) => (id !== 'reader' && id !== 'tools') || directoryRoutes.has(new URL(route, home).href);
    try {
      // A different tab may update the shortcut; never write its choice back.
      if (event?.type !== 'storage') for (const [id, [, route]] of rooms) {
        const target = new URL(route, home);
        if (isAvailable(id, route) && matchPath(target, location.pathname) &&
            (!target.hash || target.hash === location.hash)) {
          if (localStorage.getItem(key) !== id) localStorage.setItem(key, id);
          break;
        }
      }
    } catch { /* Normal browsing remains available with storage blocked. */ }
    const wrapper = document.querySelector('[data-room-resume]');
    if (!wrapper) return;
    let id;
    try { id = localStorage.getItem(key); } catch { /* Storage may be blocked. */ }
    const room = rooms.get(id);
    if (!room || !isAvailable(id, room[1]) ||
        (id === 'darshan' && location.hash === '#darshan')) {
      wrapper.hidden = true;
      wrapper.replaceChildren();
      return;
    }
    const [label, route] = room;
    const href = new URL(route, home).href;
    const text = 'Resume: ' + label;
    const current = wrapper.firstElementChild;
    // Keep a focused link in place for repeated page-ready/storage callbacks.
    if (!current || current.href !== href || current.textContent !== text) {
      const link = document.createElement('a');
      link.className = wrapper.dataset.roomResume === 'home' ? 'udhc-button udhc-button--outline' : 'abp-btn';
      link.href = href;
      link.textContent = text;
      wrapper.replaceChildren(link);
    }
    wrapper.hidden = false;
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
