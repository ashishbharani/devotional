(() => {
  'use strict';
  let pendingHistoryReturn = null;
  // Keep only the last public artwork return target in this tab, not a
  // browsing history. Material replaces history.state and can erase the
  // fragment; full-document Back also loses the outgoing detail DOM.
  const returnKey = 'dhc.artwork.return.v1';
  let memoryReturn = null;
  let initialRender = true;
  function readReturn() {
    try { return JSON.parse(sessionStorage.getItem(returnKey) || 'null'); }
    catch (_) { return memoryReturn; }
  }
  function writeReturn(value) {
    memoryReturn = value;
    try {
      if (value) sessionStorage.setItem(returnKey, JSON.stringify(value));
      else sessionStorage.removeItem(returnKey);
    } catch (_) { /* inaccessible tab storage: keep same-document fallback */ }
  }
  function authoredReturn() {
    return Array.from(document.querySelectorAll('.md-content__inner a[href*="#gallery-card-"]'))
      .map(anchor => {
        const match = /^#(gallery-card-([a-z0-9-]+))$/.exec(anchor.hash);
        if (!match || anchor.origin !== location.origin ||
            !anchor.pathname.endsWith('/tools/art-gallery/')) return null;
        return {path:anchor.pathname, detail:anchor.pathname+match[2]+'/', id:match[1]};
      }).find(Boolean);
  }
  function validReturn(value) {
    return value && typeof value.path === 'string' && value.path === location.pathname &&
      value.path.endsWith('/tools/art-gallery/') &&
      /^gallery-card-[a-z0-9-]+$/.test(value.id || '') &&
      value.detail === value.path + value.id.slice(13) + '/';
  }
  function armHistoryReturn(value) {
    if (!validReturn(value)) return;
    pendingHistoryReturn = {path:value.path,id:value.id};
    const hash='#'+value.id;
    if (location.hash !== hash) {
      try { history.replaceState(history.state, '', hash); } catch (_) { /* native Back */ }
    }
  }
  const cancelPendingHistory = () => { pendingHistoryReturn = null; };
  for (const type of ['pointerdown', 'touchstart', 'wheel', 'keydown']) {
    window.addEventListener(type, cancelPendingHistory, {capture: true, passive: true});
  }
  function restoreGalleryCard() {
    // Keep the ordinary same-origin fragment usable without script. The
    // Material in-place swap can scroll without focusing the incoming card.
    const path = location.pathname;
    if (pendingHistoryReturn && pendingHistoryReturn.path !== path) cancelPendingHistory();
    const returning = pendingHistoryReturn;
    const id = returning?.id || /^#(gallery-card-[a-z0-9-]+)$/.exec(location.hash)?.[1];
    const card = id && document.getElementById(id);
    if (!card?.matches('.dhc-art-grid > .dhc-art-return-target')) return;
    if (card.hidden) {
      // A restored card must be reachable even when a bfcache document retained filters.
      document.querySelector('[data-gallery-reset]')?.click();
    }
    requestAnimationFrame(() => {
      if (!card.isConnected || location.pathname !== path ||
          (returning ? pendingHistoryReturn !== returning : location.hash !== '#' + id)) return;
      // Heading tracking may have rewritten the fragment between the history
      // event and this render. The pending card is bound to this exact path.
      if (returning) cancelPendingHistory();
      card.focus({preventScroll: true});
      card.scrollIntoView({block: 'start', inline: 'nearest', behavior: 'instant'});

      // Images, fonts and Material's history scroll may settle after the
      // in-place swap. Keep the focused return card visible only while
      // settling, and cease immediately on any new interaction.
      const events = ['pointerdown', 'touchstart', 'wheel', 'keydown'];
      let stopped = false, observer, timeout;
      const checks = [];
      const stop = () => {
        if (stopped) return;
        stopped = true;
        observer?.disconnect();
        checks.forEach(clearTimeout);
        clearTimeout(timeout);
        events.forEach(type => window.removeEventListener(type, stop, true));
        window.removeEventListener('popstate', stop, true);
      };
      const keepVisible = () => {
        if (stopped) return;
        if (!card.isConnected || location.pathname !== path ||
            document.activeElement !== card) return stop();
        const box = card.getBoundingClientRect();
        const header = document.querySelector('.abp-navigation-shell')
          ?.getBoundingClientRect().bottom ?? 0;
        if (box.top < header - 2 || box.top >= innerHeight * .8) {
          card.scrollIntoView({block: 'start', inline: 'nearest', behavior: 'instant'});
        }
      };
      events.forEach(type => window.addEventListener(type, stop, {capture: true, passive: true}));
      window.addEventListener('popstate', stop, true);
      if ('ResizeObserver' in window) {
        observer = new ResizeObserver(keepVisible);
        observer.observe(card.parentElement);
        observer.observe(document.documentElement);
      }
      for (const delay of [100, 350, 1000, 2200, 4000, 6000, 8000, 10000]) checks.push(setTimeout(keepVisible, delay));
      timeout = setTimeout(stop, 10500);
    });
  }
  // Material's heading tracking can replace the saved fragment after a
  // return. When history brings an open artwork back to its own gallery,
  // recover the exact card from the artwork's authored return link before
  // Material reads the new location. No extra history entry is created.
  window.addEventListener('popstate', () => {
    cancelPendingHistory();
    const authored = authoredReturn();
    armHistoryReturn(validReturn(authored) ? authored : readReturn());
    // If the browser restored the document before this event, the card is
    // already present; otherwise document$ handles it on the incoming render.
    if (pendingHistoryReturn) restoreGalleryCard();
  }, true);
  // Give the existing gallery history entry the card's fragment before a
  // same-tab detail navigation. Material restores the old URL on browser Back;
  // the fragment lets the existing return handler restore the right card.
  document.addEventListener('click', event => {
    if (event.button !== 0 || event.defaultPrevented || event.ctrlKey || event.metaKey ||
        event.shiftKey || event.altKey) return;
    const link = event.target.closest?.('a[href]');
    if (!link || link.hasAttribute('download') ||
        (link.target && link.target !== '_self')) return;
    const card = link.closest('.dhc-art-grid > .dhc-art-return-target');
    const slug = /^gallery-card-([a-z0-9-]+)$/.exec(card?.id || '')?.[1];
    if (!slug) return;
    const url = new URL(link.href, location.href);
    if (url.origin !== location.origin ||
        url.pathname !== location.pathname.replace(/\/?$/, '/') + slug + '/') return;
    writeReturn({path:location.pathname,detail:url.pathname,id:card.id});
    try {
      history.replaceState(history.state, '', '#' + card.id);
    } catch (_) {
      // A denied history update must not interfere with opening the artwork.
    }
  }, true);
  function initGallery() {
    const panel = document.querySelector('[data-gallery-filter]');
    if (!panel || !panel.hidden) return;
    const search = panel.querySelector('[data-gallery-search]');
    const versions = panel.querySelector('[data-gallery-versions]');
    const reset = panel.querySelector('[data-gallery-reset]');
    const count = panel.querySelector('[data-gallery-count]');
    const cards = Array.from(document.querySelectorAll('.dhc-art-unified > [data-gallery-name]'));
    const normalize = value => value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim();
    const names = cards.map(card => normalize(card.dataset.galleryName));
    function update() {
      const terms = normalize(search.value).split(/\s+/).filter(Boolean);
      let shown = 0, artwork = 0;
      cards.forEach((card, i) => {
        const n = Number(card.dataset.galleryVariants);
        const selected = versions.value === 'all' ||
          (versions.value === 'multiple' && n > 1) || (versions.value === 'single' && n === 1);
        card.hidden = !selected || !terms.every(term => names[i].includes(term));
        if (!card.hidden) { shown++; artwork += n; }
      });
      count.textContent = shown ?
        `${shown} of ${cards.length} deities · ${artwork} artwork versions` :
        'No artwork matches. Clear filters or try another name.';
    }
    search.addEventListener('input', update);
    versions.addEventListener('change', update);
    reset.addEventListener('click', () => { search.value = ''; versions.value = 'all'; update(); });
    panel.hidden = false;
    update();
  }
  function init() {
    const authored=authoredReturn();
    const path=location.pathname;
    if (authored && authored.detail === path) {
      writeReturn(authored);
    } else if (validReturn(readReturn())) {
      // Only recover a missing fragment on an actual history navigation,
      // not when the gallery is explicitly opened or reloaded.
      if (initialRender && performance.getEntriesByType('navigation')[0]?.type === 'back_forward') {
        if (!pendingHistoryReturn) armHistoryReturn(readReturn());
      }
      writeReturn(null);
    } else if (!path.endsWith('/tools/art-gallery/')) {
      writeReturn(null);
    }
    initialRender=false;
    initGallery();
    restoreGalleryCard();
    const root = document.querySelector('[data-art-detail]');
    if (!root || !root.hidden) return;
    const scale = root.querySelector('[data-art-scale]');
    const stage = root.querySelector('.dhc-art-stage');
    const status = root.querySelector('[data-art-status]');
    const edition = root.querySelector('[data-art-edition]');
    const image = root.querySelector('[data-art-image]');
    const center = () => {
      stage.scrollLeft = (stage.scrollWidth - stage.clientWidth) / 2;
      stage.scrollTop = (stage.scrollHeight - stage.clientHeight) / 2;
    };
    if (edition && image) {
      let observer;
      function showEdition(announce) {
        observer?.disconnect();
        const option = edition.selectedOptions[0];
        if (!option?.dataset.artSrc || !option.dataset.artAlt) return;
        image.alt = option.dataset.artAlt;
        if (image.getAttribute('src') !== option.dataset.artSrc) {
          image.setAttribute('src', option.dataset.artSrc);
          requestAnimationFrame(center);
        }
        if (announce) status.textContent = `${option.textContent.trim()} selected. Artwork zoom ${scale.value}%.`;
      }
      edition.addEventListener('change', () => showEdition(true));
      scale.addEventListener('focus', () => showEdition(false));
      stage.addEventListener('focus', () => showEdition(false));
      if ('IntersectionObserver' in window) {
        observer = new IntersectionObserver(entries => {
          if (entries.some(entry => entry.isIntersecting)) showEdition(false);
        }, {rootMargin: '120px'});
        observer.observe(stage);
      } else {
        showEdition(false);
      }
    }
    scale.addEventListener('change', () => {
      const factor = Number(scale.value);
      if (![100, 150, 200].includes(factor)) return;
      stage.style.setProperty('--art-zoom', factor + '%');
      center();
      status.textContent = `Artwork zoom ${factor}%.`;
    });
    stage.addEventListener('keydown', event => {
      const offsets = {ArrowUp: [0, -48], ArrowDown: [0, 48], ArrowLeft: [-48, 0], ArrowRight: [48, 0]};
      if (!Object.hasOwn(offsets, event.key) || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const [left, top] = offsets[event.key];
      if ((left && stage.scrollWidth <= stage.clientWidth) || (top && stage.scrollHeight <= stage.clientHeight)) return;
      event.preventDefault();
      stage.scrollBy({left, top, behavior: 'instant'});
    });
    root.hidden = false;
  }
  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    const authored=authoredReturn();
    if (authored && authored.detail === location.pathname) writeReturn(authored);
    else if (validReturn(readReturn())) {
      armHistoryReturn(readReturn());
      writeReturn(null);
      restoreGalleryCard();
    }
  });
  window.addEventListener('hashchange', restoreGalleryCard);
  if (window.document$?.subscribe) window.document$.subscribe(init);
  else document.addEventListener('DOMContentLoaded', init, {once: true});
})();

