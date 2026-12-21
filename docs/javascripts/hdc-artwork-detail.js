(() => {
  'use strict';
  function init() {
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
  if (window.document$?.subscribe) window.document$.subscribe(init);
  else document.addEventListener('DOMContentLoaded', init, {once: true});
})();
