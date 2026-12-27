(() => {
  'use strict';
  let activeRoot = null, dispose = () => {}, pause = () => {};

  function init() {
    const root = document.querySelector('[data-gita-picker]');
    if (root === activeRoot) return;
    dispose();
    activeRoot = root;
    if (!root) return;
    const get = name => root.querySelector(`[data-gita-${name}]`);
    const controller = new AbortController();
    const listen = (name, event, fn) => get(name).addEventListener(event, fn, {signal: controller.signal});
    const chapter = get('chapter'), verse = get('verse'), status = get('status');
    const opener = get('open'), controls = get('controls'), link = get('link');
    // The parsed route can be attached before Material emits document$.
    // Keep the native button noninteractive until this root is fully bound.
    opener.disabled = true;
    delete root.dataset.gitaReady;
    const cachedId = !controls.hidden && /^gita-\d{1,2}-[\d-]{1,12}$/.test(verse.value)
      ? verse.value : null;
    // Use the authored book root, not the selected chapter link on a cached DOM.
    // An older cached shell may not yet have data-gita-book.
    const bookURL = new URL(root.dataset.gitaBook || link.href, document.baseURI);
    if (!root.dataset.gitaBook && /\/reader\/bhagavad-gita\/chapter-\d{1,2}\/$/.test(bookURL.pathname)) {
      bookURL.pathname = bookURL.pathname.replace(/chapter-\d{1,2}\/$/, '');
      bookURL.search = '';
      bookURL.hash = '';
    }
    // A reinserted root needs new listeners and passage data, not stale controls.
    opener.hidden = false;
    controls.hidden = true;
    chapter.replaceChildren();
    verse.replaceChildren();
    link.href = bookURL;
    link.textContent = 'Read the Bhagavad Gita';
    status.textContent = '';
    const homeURL = new URL('../../', bookURL);
    const historyKey = 'hdcGitaPickerV1';
    const persisted = (choice) => choice?.path === homeURL.pathname &&
      typeof choice.id === 'string' && /^gita-\d{1,2}-[\d-]{1,12}$/.test(choice.id) &&
      Number.isFinite(choice.at) && choice.at <= Date.now() && Date.now() - choice.at < 8 * 3600000;
    let tabChoice;
    try { tabChoice = JSON.parse(sessionStorage.getItem(historyKey) || 'null'); }
    catch (_) { /* Browsers may disable this tab's memory. */ }
    const entryChoice = history.state?.[historyKey];
    const restoreId = persisted(entryChoice) ? entryChoice.id : persisted(tabChoice) ? tabChoice.id : null;
    const synth = window.speechSynthesis;
    let utterance, chapters, ordered;

    function stop() {
      if (!utterance) return;
      utterance = undefined;
      synth.cancel();
      get('stop').disabled = true;
    }
    pause = stop;
    dispose = () => {
      controller.abort();
      stop();
      delete root.dataset.gitaReady;
      opener.disabled = true;
      activeRoot = null;
      pause = () => {};
    };

    function select(passage) {
      stop();
      chapter.value = passage.chapter;
      const passages = chapters.get(passage.chapter);
      verse.replaceChildren(...passages.map(item => new Option(item.label, item.id)));
      verse.value = passage.id;
      get('text').textContent = passage.text;
      const page = new URL(`chapter-${passage.chapter}/`, bookURL);
      page.hash = passage.id;
      get('link').href = page;
      get('link').textContent = `Open ${passage.label} in the Reader`;
      const index = ordered.indexOf(passage);
      get('prev').disabled = index === 0;
      get('next').disabled = index === ordered.length - 1;
      status.textContent = '';
      // Keep the choice on this tab's homepage history entry, not the URL.
      if (location.pathname === homeURL.pathname) {
        const choice = {path:homeURL.pathname, id:passage.id, at:Date.now()};
        try { history.replaceState({...history.state, [historyKey]:choice}, ''); }
        catch (_) { /* Browsing history may be unavailable. */ }
        // Some instant navigation implementations replace history state.
        try { sessionStorage.setItem(historyKey, JSON.stringify(choice)); }
        catch (_) { /* The chooser still works without storage. */ }
      }
    }

    const current = () => chapters.get(chapter.value).find(item => item.id === verse.value);
    async function openPicker({ focus, preferredId }) {
      if (get('open').disabled) return;
      get('open').disabled = true;
      status.textContent = 'Loading verses…';
      try {
        const response = await fetch(new URL('../../assets/reader-books/bhagavad-gita.json', bookURL), {signal: controller.signal});
        if (!response.ok) throw new Error('Gita unavailable');
        const book = await response.json();
        if (controller.signal.aborted) return;
        chapters = new Map(book.chapters.map(group => [
          String(group.number),
          group.passages.map(passage => ({...passage, chapter: String(group.number)}))
        ]));
        ordered = [...chapters.values()].flat();
        chapter.replaceChildren(...[...chapters.keys()].map(number => new Option(`Chapter ${number}`, number)));
        let lastPassage;
        try {
          lastPassage = JSON.parse(localStorage.getItem('hdc-reader-v1') || 'null')?.lastPassage;
        } catch (_) { /* The picker also works without storage. */ }
        const preferred = ordered.find(passage => passage.id === preferredId);
        select(preferred || ordered.find(passage => passage.id === lastPassage) || ordered[0]);
        get('controls').hidden = false;
        if (focus) chapter.focus();
        get('open').hidden = true;
      } catch (_) {
        if (controller.signal.aborted) return;
        status.textContent = 'Could not load verses. Try again or open the Reader.';
        get('open').disabled = false;
      }
    }

    listen('open', 'click', () => openPicker({focus:true, preferredId:null}));
    listen('chapter', 'change', () => select(chapters.get(chapter.value)[0]));
    listen('verse', 'change', () => select(current()));
    listen('prev', 'click', () => select(ordered[ordered.indexOf(current()) - 1]));
    listen('next', 'click', () => select(ordered[ordered.indexOf(current()) + 1]));
    listen('stop', 'click', () => { stop(); status.textContent = 'Read-aloud stopped.'; });
    listen('play', 'click', () => {
      stop();
      const voice = synth?.getVoices().find(item => item.localService && /^sa(?:[-_]|$)/i.test(item.lang));
      if (!voice || !window.SpeechSynthesisUtterance) {
        status.textContent = 'A local Sanskrit read-aloud voice is unavailable on this device.';
        return;
      }
      const speech = new SpeechSynthesisUtterance(current().text);
      speech.voice = voice;
      speech.lang = voice.lang;
      utterance = speech;
      speech.onend = speech.onerror = event => {
        if (utterance !== speech) return;
        utterance = undefined;
        get('stop').disabled = true;
        status.textContent = event.type === 'error' ? 'Read-aloud could not start.' : 'Read-aloud finished.';
      };
      synth.speak(speech);
      get('stop').disabled = false;
      status.textContent = 'Playing device-generated Sanskrit read-aloud.';
    });
    // Readiness is established only after every listener is bound.
    root.dataset.gitaReady = '';
    opener.disabled = false;
    if (restoreId || cachedId) openPicker({focus:false, preferredId:restoreId || cachedId});
  }

  window.addEventListener('pagehide', event => {
    // A back/forward-cache restore keeps this DOM and its current selection.
    if (event.persisted) pause();
    else dispose();
  });
  window.addEventListener('pageshow', event => { if (event.persisted) init(); });
  if (window.document$?.subscribe) window.document$.subscribe(init);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, {once: true});
  else init();
})();
