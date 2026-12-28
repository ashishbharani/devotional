/* Dependency-free disclosure navigation; Material still owns search and routing. */
(() => {
  let controlsObserver, watchedHeader, bottomObserver, watchedBottom, shellObserver, watchedShell;
  // Full-width tablets use the horizontal bar; narrower or short touch windows use the dock.
  // Match the same window geometry in both navigation stylesheets.
  const compactQuery = '(max-width: 1199px), (max-height: 599px) and (any-pointer: coarse)';
  function arrangeControls() {
    const header = document.querySelector('.md-header__inner');
    const slot = document.querySelector('.hdc-mobile-utilities');
    if (!header || !slot) return;
    const move = () => {
      const controls = ['.abp-account','.abp-language-btn'].map(selector => document.querySelector(selector)).filter(Boolean);
      if (matchMedia(compactQuery).matches) {
        const livingShell = header.closest('.abp-navigation-shell--living');
        controls.filter(node => node.parentElement !== slot && !(livingShell && node.matches('.abp-account'))).forEach(node => slot.appendChild(node));
      } else {
        const anchor = header.querySelector('[data-install-app]') || header.querySelector('.md-search');
        if (controls.some((node, i) => node.parentElement !== header || node.nextElementSibling !== (controls[i + 1] || anchor))) {
          controls.forEach(node => header.insertBefore(node, anchor));
        }
      }
    };
    move();
    const shell = document.querySelector('.abp-navigation-shell');
    if (shell && shell !== watchedShell && typeof ResizeObserver !== 'undefined') {
      shellObserver?.disconnect();
      shellObserver = new ResizeObserver(() => document.documentElement.style.setProperty('--hdc-header-space', `${Math.ceil(shell.getBoundingClientRect().height)}px`));
      shellObserver.observe(shell);
      watchedShell = shell;
    }
    if (watchedHeader !== header) {
      controlsObserver?.disconnect();
      controlsObserver = new MutationObserver(move);
      controlsObserver.observe(header, {childList:true});
      controlsObserver.observe(slot, {childList:true});
      watchedHeader = header;
    }
    const bottom = document.querySelector('.hdc-bottom-navigation');
    if (bottom && bottom !== watchedBottom && typeof ResizeObserver !== 'undefined') {
      bottomObserver?.disconnect();
      bottomObserver = new ResizeObserver(() => document.documentElement.style.setProperty('--hdc-bottom-space', `${Math.ceil(bottom.getBoundingClientRect().height)}px`));
      bottomObserver.observe(bottom);
      watchedBottom = bottom;
    }
  }
  matchMedia(compactQuery).addEventListener('change', arrangeControls);
  // The browser can consider a keyboard target in view even when our fixed
  // dock covers it. Adjust only a focused page control that intersects it.
  document.addEventListener('focusin', event => {
    const target = event.target;
    if (!(target instanceof HTMLElement) || !target.closest('.md-main, .md-footer')) return;
    requestAnimationFrame(() => {
      if (document.activeElement !== target || !target.matches(':focus-visible')) return;
      const dock = document.querySelector('.hdc-bottom-navigation');
      if (!dock || getComputedStyle(dock).visibility !== 'visible') return;
      const bounds = dock.getBoundingClientRect(), focused = target.getBoundingClientRect();
      if (bounds.height && focused.height && focused.left < bounds.right && focused.right > bounds.left &&
          focused.bottom > bounds.top - 6 && focused.top < bounds.bottom) {
        window.scrollBy({top: Math.ceil(focused.bottom - bounds.top + 8), behavior:'instant'});
      }
    });
  });

  // A descendant of a registered non-home destination belongs to that
  // section. Never infer an external route or treat the homepage as a prefix.
  function routeMatch(path, destination) {
    const clean = value => value.replace(/\/index\.html$/, '/');
    path = clean(path); destination = clean(destination);
    if (path === destination) return 'page';
    return destination.endsWith('/') && path.startsWith(destination) ? 'location' : '';
  }
  function init() {
    const nav = document.querySelector('#abp-navigation');
    if (!nav) return;
    // Material's search-state CSS requires its existing toggle beside the header.
    const header = document.querySelector('.abp-navigation-shell > .md-header');
    const searchToggle = document.querySelector('[data-md-toggle="search"]');
    if (header && searchToggle && searchToggle.parentElement !== header.parentElement) header.before(searchToggle);
    const items = [...nav.querySelectorAll('.abp-navigation__item')];
    const homePath = new URL(items[0].querySelector('a').href).pathname;
    const activePath = document.querySelector('[data-hdc-not-found]') ? '' : location.pathname;
    const links = [...nav.querySelectorAll('.abp-navigation__item a[href]:not([data-nav-fragment])')];
    const exact = links.filter(link => routeMatch(activePath, new URL(link.href).pathname) === 'page');
    const ancestors = links.filter(link => {
      const url = new URL(link.href);
      return url.origin === location.origin && url.pathname !== homePath &&
        routeMatch(activePath, url.pathname) === 'location';
    });
    const longest = Math.max(0, ...ancestors.map(link => new URL(link.href).pathname.length));
    const livingShell = nav.closest('.abp-navigation-shell--living');
    if (livingShell) {
      // Primary room choices enter the animated Home gateway. Keep the exact
      // canonical destination for active-room semantics and non-script fallback.
      for (const link of document.querySelectorAll('[data-living-room="library"],[data-living-room="panchang"],#abp-navigation .abp-navigation__item a[href]')) {
        const canonical = new URL(link.dataset.hdcGatewayCanonical || link.href);
        const room = ['library', 'panchang'].find(key => canonical.origin === location.origin &&
          canonical.pathname === homePath + key + '/' && !canonical.search && !canonical.hash);
        if (!room) continue;
        link.dataset.hdcGatewayCanonical = canonical.href;
        link.href = new URL(homePath + '#' + room, location.origin).href;
        link.target = '_self';
      }
    }
    for (const link of links) {
      if (livingShell) link.removeAttribute('aria-current');
      else if (exact.includes(link)) link.setAttribute('aria-current', 'page');
      else if (!exact.length && ancestors.includes(link) && new URL(link.href).pathname.length === longest) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
    nav.querySelectorAll('.abp-navigation__item').forEach(item => {
      const category = activePath.includes('/categories/') && [...item.querySelectorAll('a[href]')].some(link => new URL(link.href).pathname.endsWith('/master-index/'));
      item.classList.toggle('is-active', !livingShell && (category || !!item.querySelector('[aria-current]')));
    });
    let directMatch = false;
    document.querySelectorAll('.hdc-bottom-navigation [data-dock-route]').forEach(link => {
      const match = routeMatch(activePath, new URL(link.href).pathname);
      link.classList.toggle('is-active', !!match);
      if (match) {
        link.setAttribute('aria-current', match);
        directMatch = true;
      } else link.removeAttribute('aria-current');
    });
    document.querySelectorAll('.hdc-bottom-navigation [data-nav-section]').forEach(control => {
      const active = !directMatch && items[Number(control.dataset.navSection) - 1]?.classList.contains('is-active');
      control.classList.toggle('is-active', !!active);
      if (active) control.setAttribute('aria-current', control.tagName === 'A' && routeMatch(activePath, new URL(control.href).pathname) === 'page' ? 'page' : 'location');
      else control.removeAttribute('aria-current');
    });
    // Material replaces page content during instant navigation but not these
    // persistent rails. The incoming document provides the canonical room.
    if (livingShell) {
      const activeRoom = document.querySelector('[data-hdc-active-room]')?.dataset.hdcActiveRoom;
      document.querySelectorAll('[data-living-room]').forEach(link => {
        const active = activeRoom && link.dataset.livingRoom === activeRoom;
        link.classList.toggle('is-active', !!active);
        if (active) link.setAttribute('aria-current',
          routeMatch(activePath, new URL(link.dataset.hdcGatewayCanonical || link.href).pathname) === 'page' ? 'page' : 'location');
        else link.removeAttribute('aria-current');
      });
    }
    arrangeControls();
    if (nav.dataset.ready) return;
    nav.dataset.ready = 'true';
    const toggle = document.querySelector('.abp-menu-toggle');
    const shade = document.querySelector('.abp-menu-shade');
    const mobile = matchMedia(compactQuery);
    const sections = [...nav.querySelectorAll('.abp-navigation__section')];
    const panel = button => document.getElementById(button.getAttribute('aria-controls'));
    let opener = null;
    const canFocus = el => el?.isConnected && !el.disabled && !el.closest('[inert]') && el.getClientRects().length;
    function collapse(except) {
      sections.forEach(button => {
        if (button === except) return;
        button.setAttribute('aria-expanded', 'false');
        panel(button).hidden = true;
      });
    }
    function close(restore = false) {
      collapse();
      nav.classList.remove('is-open');
      document.documentElement.classList.remove('abp-navigation-open');
      toggle.setAttribute('aria-expanded', 'false');
      shade.hidden = true;
      document.querySelectorAll('.md-container, .md-header, .hdc-bottom-navigation, .ll-primary-rail').forEach(el => { el.inert = false; });
      document.querySelectorAll('[data-open-section]').forEach(button => button.setAttribute('aria-expanded','false'));
      if (restore) {
        const fallback = [opener, toggle, ...sections, ...nav.querySelectorAll('a')].find(canFocus);
        fallback?.focus({preventScroll:true});
      }
      opener = null;
    }
    function open(sectionId, trigger = toggle) {
      opener = trigger;
      nav.classList.add('is-open');
      document.documentElement.classList.add('abp-navigation-open');
      toggle.setAttribute('aria-expanded', 'true');
      shade.hidden = false;
      document.querySelectorAll('.md-container, .md-header, .hdc-bottom-navigation, .ll-primary-rail').forEach(el => { el.inert = true; });
      const section = sections.find(button => button.getAttribute('aria-controls') === sectionId);
      if (section) { collapse(); section.setAttribute('aria-expanded','true'); panel(section).hidden = false; section.focus(); }
      else nav.querySelector('.abp-menu-close').focus();
    }
    toggle.addEventListener('click', () => nav.classList.contains('is-open') ? close(true) : open());
    document.querySelectorAll('[data-open-section]').forEach(button => button.addEventListener('click', () => { open(button.dataset.openSection, button); button.setAttribute('aria-expanded','true'); }));
    nav.querySelector('.abp-menu-close').addEventListener('click', () => close(true));
    shade.addEventListener('click', () => close(true));
    sections.forEach(button => button.addEventListener('click', () => {
      const open = button.getAttribute('aria-expanded') !== 'true';
      collapse(button);
      button.setAttribute('aria-expanded', String(open));
      panel(button).hidden = !open;
    }));
    nav.addEventListener('click', event => {
      if (event.target.closest('a')) close();
    });
    document.addEventListener('click', event => {
      if (!livingShell && !mobile.matches && !nav.contains(event.target)) collapse();
    });
    document.addEventListener('keydown', event => {
      if (document.querySelector('dialog[open]')) return;
      if (event.key === 'Escape') {
        if (nav.classList.contains('is-open')) close(true);
        else {
          const open = sections.find(button => button.getAttribute('aria-expanded') === 'true');
          if (open) { collapse(); open.focus(); }
        }
      }
      if (event.key === 'Tab' && nav.classList.contains('is-open') && !document.querySelector('dialog[open]')) {
        const controls = [...nav.querySelectorAll('a,button')].filter(el => el.getClientRects().length && !el.disabled);
        const first = controls[0], last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    });
    nav.addEventListener('focusout', event => {
      if (!livingShell && !mobile.matches && !nav.contains(event.relatedTarget)) collapse();
    });
    mobile.addEventListener('change', () => close(nav.classList.contains('is-open')));
    // A tablet multi-window transition need not cross a width breakpoint.
    // Close an open drawer and reflow controls after the usable viewport changes.
    const viewportSize = () => `${window.innerWidth}x${window.innerHeight}:${Math.round(window.visualViewport?.width ?? window.innerWidth)}x${Math.round(window.visualViewport?.height ?? window.innerHeight)}`;
    let previousSize = viewportSize();
    const onViewportResize = () => {
      const size = viewportSize();
      if (size === previousSize) return;
      previousSize = size;
      if (nav.classList.contains('is-open')) close(true);
      arrangeControls();
    };
    window.addEventListener('resize', onViewportResize);
    window.visualViewport?.addEventListener('resize', onViewportResize);
    window.addEventListener('popstate', () => close());
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  if (typeof document$ !== 'undefined') document$.subscribe(init);
})();
