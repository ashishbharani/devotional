(() => {
  'use strict';
  const base = new URL('https://ashishbharani.github.io/devotional/');
  const initialised = new WeakSet();
  function init() {
    const root = document.querySelector('[data-public-share-kit]');
    if (!root || initialised.has(root)) return;
    initialised.add(root);
    const urlField = root.querySelector('[data-share-url]');
    const captionField = root.querySelector('[data-share-caption]');
    const options = root.querySelector('[data-share-options]');
    const status = root.querySelector('[data-share-status]');
    const native = root.querySelector('[data-share-native]');
    const copyLink = root.querySelector('[data-share-copy]');
    const copyCaption = root.querySelector('[data-share-copy-caption]');
    const url = new URL(urlField.value);
    if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)
      || url.search || url.hash || url.username || url.password) return;
    root.querySelector('[data-share-actions]').hidden = false;
    copyCaption.hidden = false;
    native.hidden = typeof navigator.share !== 'function';
    function manual(field, message) {
      options.open = true;
      field.focus();
      field.select();
      status.textContent = message;
    }
    async function copy(field, success) {
      try {
        await navigator.clipboard.writeText(field.value);
        status.textContent = success;
      } catch {
        manual(field, 'Selected. Use your device’s Copy command.');
      }
    }
    copyLink.addEventListener('click', () => copy(urlField, 'Public link copied.'));
    copyCaption.addEventListener('click', () => copy(captionField, 'Caption copied.'));
    native.addEventListener('click', async () => {
      const text = captionField.value.split('\n')[0];
      try {
        await navigator.share({ title: text, url: url.href });
      } catch (error) {
        if (error.name !== 'AbortError') manual(urlField, 'App sharing is unavailable. Copy the public link instead.');
      }
    });
  }
  if (window.document$?.subscribe) window.document$.subscribe(init);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
