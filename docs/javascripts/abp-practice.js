/* Optional local-first practice tools. No canonical data, astronomy or provider changes. */
(() => {
  'use strict';
  let cleanup = () => {};
  // Ephemeral per-document preference only; Material can replace the root
  // on a same-chapter fragment without a full browser navigation.
  let quietSession = null;
  const optional=(value,key,test)=>!Object.hasOwn(value,key)||test(value[key]);
  const sanctuary=globalThis.hdcLocalState?.create({key:'hdc-sanctuary-v1',defaults:{effects:false},validate:value=>!Object.hasOwn(value,'schema')&&optional(value,'effects',v=>typeof v==='boolean')});
  const reader=globalThis.hdcLocalState?.createReader();
  const controllerUrl = new URL(document.currentScript.src);
  const qualified = /^practice-[0-9a-f]{64}$/.test(controllerUrl.pathname.split('/').at(-2));
  const siteRoot = new URL(qualified ? '../../' : '../', controllerUrl);
  const readerTitles = {
    'bhagavad-gita': 'Bhagavad Gita', 'ramcharitmanas': 'Ramcharitmanas',
    'mahabharata': 'Mahabharata', 'valmiki-ramayana': 'Valmiki Ramayana',
    'hanuman-chalisa': 'Hanuman Chalisa', 'ashtavakra-gita': 'Ashtavakra Gita',
    'patanjali-yoga-sutras': 'Patanjali Yoga Sutras', 'katha-upanishad': 'Katha Upanishad',
    'isha-upanishad': 'Isha Upanishad', 'kena-upanishad': 'Kena Upanishad',
    'mundaka-upanishad': 'Mundaka Upanishad', 'aitareya-upanishad': 'Aitareya Upanishad',
    'prashna-upanishad': 'Prashna Upanishad', 'taittiriya-upanishad': 'Taittiriya Upanishad',
    'tiruppavai': 'Tiruppavai', 'manache-shlok': 'Manache Shlok', 'gunamala': 'Gunamala',
  };
  function initRecordingFormats(audio, signal, beforeSwitch) {
    const panel = audio.parentElement.querySelector('[data-recording-formats]');
    if (!panel) return;
    const select = panel.querySelector('[data-recording-version]');
    const status = panel.querySelector('[data-recording-format-status]');
    select.value = audio.getAttribute('src');
    select.addEventListener('change', () => {
      const option = select.selectedOptions[0];
      if (!option || option.value === audio.getAttribute('src')) return;
      beforeSwitch?.();
      audio.pause();
      audio.src = option.value;
      status.textContent = `${option.textContent} selected. Press Play to listen.`;
    }, {signal});
    panel.hidden = false;
  }
  function readingLink(path,id) {
    if (typeof path !== 'string' || !/^[-a-z0-9]{1,80}$/.test(id || '')) return null;
    try {
      const url = new URL(path, location.origin);
      if (url.origin !== location.origin || !url.pathname.startsWith(siteRoot.pathname+'reader/') ||
          url.search || url.hash || url.username || url.password) return null;
      url.hash = id;
      return url.pathname + url.hash;
    } catch (_) { return null; }
  }
  function initVerseIndex(signal) {
    const form = document.querySelector('[data-reader-verse-index]');
    if (!form) return;
    const group = form.querySelector('[data-reader-index-group]');
    const passage = form.querySelector('[data-reader-index-passage]');
    const status = form.querySelector('[data-reader-index-status]');
    const button = form.querySelector('button[type="submit"]');
    const range = () => {
      const d = group.selectedOptions[0]?.dataset;
      if (!d) return null;
      const {path, prefix, label} = d, start = Number(d.start), count = Number(d.count);
      if (!Number.isInteger(start) || !Number.isInteger(count) || start < 1 || count < 1 || start + count > 81) return null;
      const gita = /^reader\/bhagavad-gita\/chapter-([1-9]|1[0-8])\/$/.exec(path);
      const chalisa = path === 'reader/hanuman-chalisa/chapter-1/';
      if (!(gita && prefix === 'gita-' + gita[1] + '-' && label === 'Verse' && start === 1) &&
          !(chalisa && ((prefix === 'chalisa-doha-' && label === 'Doha' &&
            ((start === 1 && count === 2) || (start === 3 && count === 1))) ||
            (prefix === 'chalisa-chaupai-' && label === 'Chaupai' && start === 1 && count === 40)))) return null;
      return {path, prefix, label, start, count};
    };
    const sync = () => {
      const r = range();
      passage.replaceChildren(...(r ? Array.from({length:r.count}, (_, i) => {
        const n = r.start + i;
        return new Option(r.label + ' ' + n, String(n));
      }) : []));
      button.disabled = passage.disabled = !r;
      status.textContent = r ? '' : 'This section is unavailable. Use Browse all verse links below.';
    };
    group.addEventListener('change', sync, {signal});
    form.addEventListener('submit', event => {
      const r = range(), n = Number(passage.value);
      if (!r || !Number.isInteger(n) || n < r.start || n >= r.start + r.count) {
        event.preventDefault();
        status.textContent = 'Choose an available verse or use Browse all verse links below.';
        return;
      }
      event.preventDefault();
      location.assign(new URL(r.path + '#' + r.prefix + n, siteRoot).href);
    }, {signal});
    sync();
    if (form.hasAttribute("data-reader-hub-static")) group.disabled = false;
    form.hidden = false;
  }
  function initReaderHub() {
    const panel = document.querySelector('[data-reader-hub-resume]');
    const link = panel?.querySelector('[data-reader-hub-continue]');
    if (!link) return () => {};
    const controller = new AbortController();
    initVerseIndex(controller.signal);
    const render = () => {
      panel.hidden = true;
      link.removeAttribute('href');
      try {
        const value = reader?.get();
        const href = readingLink(value?.lastReadingPath, value?.lastPassage);
        const slug = href?.slice((siteRoot.pathname+'reader/').length).split('/')[0];
        const edition = [...document.querySelectorAll('[data-reader-edition]')].find(el=>el.dataset.readerEdition===slug);
        const title = edition?.dataset.readerEditionTitle;
        if (!href || !title) return;
        const verse = value.lastPassage.match(/^gita-(\d+)-(\d+)$/);
        link.textContent = 'Continue reading: ' + title + (verse ? ` ${verse[1]}.${verse[2]}` : '');
        link.href = href;
        panel.hidden = false;
      } catch (_) { /* Unavailable or corrupt state does not become a link. */ }
    };
    window.addEventListener('storage', event => {
      if (event.key !== 'hdc-reader-v1' && event.key !== null) return;
      reader?.changed();
      render();
    }, {signal:controller.signal});
    render();
    return () => controller.abort();
  }
  const unavailable=status=>{status.textContent='Saved preferences are unavailable, changed elsewhere or have an unsupported format. Existing saved data and visit-only changes have been kept; this action was not saved.';};
  function load(record,status){try{if(!record)throw new Error('Unavailable local records');return record.get();}catch(_){unavailable(status);return record?.snapshot()||{};}}
  function save(record,edit,status){
    try{if(!record)throw new Error('Unavailable local records');const result=record.write(edit(record.get()));if(!result.persisted)status.textContent='Storage is unavailable. Changes work for this visit only.';return result.value;}
    catch(_){unavailable(status);return null;}
  }
  function initChapterQueue(root, signal) {
    const select = root.querySelector('[data-queue-select]');
    const add = root.querySelector('[data-queue-add]');
    const list = root.querySelector('[data-queue-items]');
    const next = root.querySelector('[data-queue-next]');
    const status = root.querySelector('[data-queue-status]');
    const chapter = Number(root.dataset.chapter);
    const available = new Set([...select.options].map(option => Number(option.value)));
    const base = new URL(root.dataset.chapterBase, location.href);
    const key = 'hdc-reader-chapter-queue-v1';
    const record = globalThis.hdcLocalState?.create({key, defaults: {version: 1, chapters: []},
      validate: value => value.version === 1 && Array.isArray(value.chapters) &&
        value.chapters.length <= available.size && value.chapters.every(number => available.has(number)) &&
        new Set(value.chapters).size === value.chapters.length});
    if (!record) return;
    const url = number => new URL(`chapter-${number}/#reader-chapter-queue`, base).href;
    select.value = String(chapter);

    function render(chapters) {
      list.replaceChildren();
      chapters.forEach((number, index) => {
        const li = document.createElement('li');
        const link = document.createElement('a');
        link.className = 'abp-btn';
        link.href = url(number);
        link.textContent = `Open Chapter ${number}`;
        if (number === chapter) link.setAttribute('aria-current','page');
        const controls = document.createElement('div');
        controls.className = 'hdc-practice-controls';
        for (const [action, label, disabled] of [
          ['earlier','Move earlier',index === 0], ['later','Move later',index === chapters.length-1], ['remove','Remove',false]
        ]) {
          const button = document.createElement('button');
          button.type = 'button';
          button.disabled = disabled;
          button.dataset.queueAction = action;
          button.dataset.chapter = String(number);
          button.textContent = label;
          button.setAttribute('aria-label', `${label}: Chapter ${number}`);
          controls.append(button);
        }
        li.append(link, controls);
        list.append(li);
      });
      const upcoming = chapters[chapters.indexOf(chapter) + 1];
      next.hidden = !upcoming;
      if (upcoming) next.href = url(upcoming);
      else next.removeAttribute('href');
    }

    function refresh() {
      try {
        const {chapters} = record.get();
        render(chapters);
        status.textContent = chapters.length ? '' : 'No chapters queued.';
      } catch (_) { status.textContent = 'The saved queue is unavailable in this browser.'; }
    }
    function edit(change) {
      try {
        const value = record.get();
        const [chapters, message] = change(value.chapters);
        if (chapters === value.chapters) {
          status.textContent = message;
          return false;
        }
        const result = record.write({...value, chapters});
        render(chapters);
        status.textContent = message + (result.persisted ? '' : ' Changes last for this visit only.');
        return true;
      } catch (_) {
        status.textContent = 'The queue could not be changed. Choose a chapter again after checking the saved queue.';
        return false;
      }
    }
    add.addEventListener('click', () => {
      const number = Number(select.value);
      if (!available.has(number)) return;
      edit(chapters => chapters.includes(number)
        ? [chapters, `Chapter ${number} is already queued.`]
        : [[...chapters, number], `Chapter ${number} added.`]);
    }, {signal});
    list.addEventListener('click', event => {
      const button = event.target.closest('[data-queue-action]');
      if (!button) return;
      const {queueAction: action, chapter: id} = button.dataset;
      const number = Number(id);
      if (!edit(chapters => {
        const index = chapters.indexOf(number);
        if (index < 0) return [chapters, 'That chapter is already out of the queue.'];
        if (action === 'remove') return [chapters.filter(item => item !== number), `Chapter ${number} removed.`];
        const to = index + (action === 'earlier' ? -1 : 1);
        if (to < 0 || to >= chapters.length) return [chapters, 'That chapter is already at the end of this move.'];
        const moved = [...chapters];
        [moved[index], moved[to]] = [moved[to], moved[index]];
        return [moved, `Chapter ${number} moved.`];
      })) return;
      const moved = [...list.querySelectorAll('button')].filter(item => !item.disabled && item.dataset.chapter === id);
      (moved.find(item => item.dataset.queueAction === action) || moved[0] || add).focus();
    }, {signal});
    window.addEventListener('storage', event => {
      if (event.key === key || event.key === null) refresh();
    }, {signal});
    root.hidden = false;
    refresh();
  }
  function initListen(root, passages, verseSelector, active, signal) {
    const panel = root.querySelector('[data-reader-listen]');
    if (!panel) return () => {};
    const listenShortcut = root.querySelector("[data-reader-listen-shortcut]");
    if (listenShortcut) {
      listenShortcut.hidden = false;
      listenShortcut.querySelector('a')?.addEventListener('click', () => { panel.open = true; }, {signal});
    }
    const q = s => panel.querySelector(s), device = q('[data-listen-device]'), human = q('[data-listen-human]'), audio = q('[data-listen-audio]');
    const play = q('[data-listen-play]'), prev = q('[data-listen-prev]'), next = q('[data-listen-next]');
    const start = q('[data-listen-start]'), speed = q('[data-listen-speed]'), kind = q('[data-listen-text]');
    const progress = q('[data-listen-progress]'), status = q('[data-listen-status]');
    const repeat = q('[data-listen-repeat]'), repeatOption = q('[data-listen-repeat-option]');
    const recite = q('[data-listen-recite]'), reciteControls = q('[data-listen-recite-controls]');
    const reciteNext = q('[data-listen-recite-next]');
    let awaitingRecitation = false;
    const resetPracticeModes = () => {
      if (repeat) repeat.checked = false;
      if (recite) recite.checked = false;
      awaitingRecitation = false;
    };
    let engine;
    try { engine = window.speechSynthesis; } catch (_) { /* browser policy */ }
    const listenKey = 'hdc-listen-v1';
    const route = location.pathname;
    let saved = null;
    const own = v => v && typeof v === 'object' && !Array.isArray(v) && v.version === 1;
    try {
      const stored = JSON.parse(localStorage.getItem(listenKey));
      if (own(stored)) {
        if ([0.75,1,1.25].includes(stored.rate)) speed.value = String(stored.rate);
        if (stored.places && Object.hasOwn(stored.places, route) && passages.some(p=>p.id===stored.places[route]))
          saved = stored.places[route];
      }
    } catch (_) { /* memory-only fallback */ }
    let cursor = Math.max(0, passages.indexOf(active())), positioned = false, speaking = false, speech = null, generation = 0;
    const savePlace = () => {
      saved = passages[cursor].id;
      start.querySelector('[value="saved"]').disabled = false;
      try {
        const raw = localStorage.getItem(listenKey);
        const old = raw ? JSON.parse(raw) : {version:1};
        if (!own(old)) return;  // never clobber a newer/unrecognized record
        const places = Object.fromEntries(Object.entries(old.places || {}).filter(([p,id]) =>
          /^\/.+\/reader\/(?:bhagavad-gita|hanuman-chalisa)\/chapter-[1-9]\d*\/$/.test(p) &&
          /^(?:gita|chalisa)-[a-z0-9-]+$/.test(id) && p !== route).slice(-29));
        places[route] = saved;
        localStorage.setItem(listenKey, JSON.stringify({version:1,rate:Number(speed.value),places}));
      } catch (_) { /* controls remain usable for this visit */ }
    };
    const describe = () => {
      play.textContent = speaking ? 'Pause' : awaitingRecitation ? 'Play this passage again' : 'Play';
      const current = positioned ? cursor : Math.max(0, passages.indexOf(active()));
      const passage = passages[current];
      progress.textContent = `Passage ${current+1} of ${passages.length}: ${passage.querySelector('h2').textContent.trim()}`;
      prev.disabled = current === 0;
      next.disabled = current === passages.length - 1;
      if (reciteNext) reciteNext.hidden = !awaitingRecitation || next.disabled;
    };
    const stopSpeech = () => {
      ++generation;
      const started = !!speech;
      speech = null; speaking = false; awaitingRecitation = false;
      if (started) try { engine.cancel(); } catch (_) { /* unsupported */ }
      describe();
    };
    let rememberRecording = () => {}, cancelRecordingSeek = () => {};
    let timerId = null, chapterTimer = false;
    const timer = q('[data-listen-timer]'), timerStatus = q('[data-listen-timer-status]');
    const timerMinutes = q('[data-listen-timer-minutes]'), timerStart = q('[data-listen-timer-start]');
    const timerCancel = q('[data-listen-timer-cancel]');
    const clearTimer = (message = '') => {
      if (timerId !== null) window.clearTimeout(timerId);
      timerId = null;
      chapterTimer = false;
      if (timerCancel) timerCancel.disabled = true;
      if (timerStatus) timerStatus.textContent = message;
    };
    const stop = (cancelPending = false) => {
      clearTimer();
      resetPracticeModes();
      stopSpeech();
      rememberRecording();
      if (cancelPending) cancelRecordingSeek();
      if (audio && (cancelPending || !audio.paused)) audio.pause();  // Also cancels a pending start while the recording loads.
    };
    const finishTimer = () => {
      stop(true);
      timerStatus.textContent = 'Sleep timer ended. Playback stopped.';
    };
    const on = (el, type, fn) => el?.addEventListener(type, fn, {signal});
    if (timer && timerMinutes && timerStart && timerCancel && timerStatus) {
      on(timerStart,'click',()=>{
        if (timerMinutes.value === 'chapter') {
          clearTimer('Sleep timer set for the end of this chapter.');
          chapterTimer = true;
          timerCancel.disabled = false;
          return;
        }
        const minutes = Number(timerMinutes.value);
        if (![5,15,30].includes(minutes)) return;
        clearTimer(`Sleep timer set for ${minutes} minutes from now.`);
        timerCancel.disabled = false;
        timerId = window.setTimeout(finishTimer, minutes * 60_000);
      });
      on(timerCancel,'click',()=>clearTimer('Sleep timer cancelled.'));
      timer.hidden = false;
    }
    const focusControls = q('[data-listen-focus-controls]'), focusButton = q('[data-listen-focus]');
    const focusStatus = q('[data-listen-focus-status]');
    const focusView = enabled => {
      if (!focusControls || !focusButton || !focusStatus) return;
      root.toggleAttribute('data-reader-listen-only', enabled);
      focusButton.setAttribute('aria-pressed', String(enabled));
      focusStatus.textContent = enabled ? 'Listen-only view is on. The written text is temporarily hidden.' : 'Reading view restored.';
    };
    const leave = () => { stop(); if (root.hasAttribute('data-reader-listen-only')) focusView(false); };
    if (focusControls && (audio || (engine && typeof window.SpeechSynthesisUtterance === 'function'))) {
      focusControls.hidden = false;
      on(focusButton,'click',()=>focusView(!root.hasAttribute('data-reader-listen-only')));
    }
    on(panel,'toggle',()=>{ if(!panel.open) leave(); });
    on(human,'toggle',()=>{ if(!human.open&&!audio.paused) audio.pause(); });
    on(audio,'play',()=>{ if(speaking || awaitingRecitation) { stopSpeech(); status.textContent='Device read-aloud paused.'; } });
    if (audio) {
      const recordingKey = 'hdc-listen-recording-gita-1-v1', resume = q('[data-listen-human-resume]');
      const humanSpeed = q('[data-listen-human-speed]'), humanStatus = q('[data-listen-human-status]');
      let time = 0, rate = 1, pendingSeek = null;
      try {
        const value = JSON.parse(localStorage.getItem(recordingKey));
        if (value?.version === 1) {
          if (Number.isFinite(value.time) && value.time >= 0 && value.time < 3600) time=value.time;
          if ([0.75,1,1.25].includes(value.rate)) rate=value.rate;
        }
      } catch (_) { /* use in-page state */ }
      const stamp = n => `${Math.floor(n/60)}:${String(Math.floor(n%60)).padStart(2,'0')}`;
      const showResume = () => {resume.hidden=time<2;resume.textContent='Resume recording at '+stamp(time);};
      const save = () => {
        try {
          const raw = localStorage.getItem(recordingKey);
          if (!raw || JSON.parse(raw)?.version === 1) localStorage.setItem(recordingKey,JSON.stringify({version:1,time,rate}));
        } catch (_) { /* use in-page state */ }
        showResume();
      };
      const seek = () => {
        if (pendingSeek === null || !Number.isFinite(audio.duration)) return;
        if (pendingSeek < audio.duration - 1) audio.currentTime = pendingSeek;
        pendingSeek = null;
      };
      cancelRecordingSeek = () => { pendingSeek = null; };
      on(audio,'loadedmetadata',seek);
      rememberRecording = () => {if (!audio.ended && audio.currentTime>=2) {time=audio.currentTime;save();}};
      on(audio,'pause',rememberRecording);
      on(audio,'ended',()=>{time=0;save();if(chapterTimer)finishTimer();});
      on(humanSpeed,'change',()=>{rate=Number(humanSpeed.value);audio.defaultPlaybackRate=rate;audio.playbackRate=rate;save();});
      on(resume,'click',()=>{
        pendingSeek=time;
        seek();
        audio.play().catch(()=>{pendingSeek=null;humanStatus.textContent='The recording could not play. Check the connection and try again.';});
      });
      on(audio,'error',()=>{humanStatus.textContent='The recording could not load. Check the connection and try again.';});
      on(audio,'playing',()=>{humanStatus.textContent='';});
      initRecordingFormats(audio, signal, () => {
        rememberRecording();
        cancelRecordingSeek();
        humanStatus.textContent = '';
      });
      humanSpeed.value=String(rate);audio.defaultPlaybackRate=rate;audio.playbackRate=rate;showResume();
      q('[data-listen-human-options]').hidden=false;
    }
    if (!engine || typeof window.SpeechSynthesisUtterance !== 'function') {
      device.hidden = false; panel.hidden = false;
      for (const el of device.querySelectorAll('select,button')) el.disabled = true;
      status.textContent = 'Device read-aloud is unavailable in this browser. The written text is available below.';
      return leave;
    }
    resetPracticeModes();
    if (repeatOption && repeat) repeatOption.hidden = false;
    if (reciteControls && recite && reciteNext) reciteControls.hidden = false;
    on(repeat,'change',()=>{
      if(repeat.checked && recite) recite.checked=false;
      if(awaitingRecitation && repeat.checked){awaitingRecitation=false;describe();status.textContent='Press Play to repeat this passage.';}
    });
    on(recite,'change',()=>{
      if(recite.checked && repeat) repeat.checked=false;
      if(!recite.checked && awaitingRecitation){awaitingRecitation=false;describe();status.textContent='Press Play to resume ordinary read-aloud.';}
    });
    function suitableVoice(lang) {
      const requested = lang.toLowerCase().split('-');
      const language = requested[0], script = requested.find(t=>/^[a-z]{4}$/.test(t));
      // Do not treat Hindi as a fallback for Awadhi or Sanskrit, or transmit text to remote voices.
      const voices = engine.getVoices().filter(v => {
        if (v.localService !== true || typeof v.lang !== 'string') return false;
        const tag = v.lang.toLowerCase().split('-');
        const voiceScript = tag.find(t=>/^[a-z]{4}$/.test(t));
        return tag[0]===language && (!script || voiceScript===script) && (!voiceScript || !['sa','awa'].includes(language) || voiceScript===(script||'deva'));
      });
      return voices.find(v=>v.lang?.toLowerCase()===lang.toLowerCase()) || voices.find(v=>v.default) || voices[0];
    }
    function spokenText() {
      const passage = passages[cursor];
      if (kind.value === 'original') return passage.querySelector(verseSelector);
      const details = passage.querySelector('[data-reader-translation]');
      return details && !details.hidden ? details.querySelector('[data-reader-translation-text][lang]') : null;
    }
    function speak() {
      const item = spokenText();
      // Preserve a pause between verse lines without CSS/browser-dependent innerText.
      const words = item ? [...item.childNodes].map(n=>n.nodeName==='BR'?'\n':n.textContent).join('').trim() : '';
      const lang = item?.getAttribute('lang') || '';
      let voice;
      try { voice = lang && suitableVoice(lang); } catch (_) { /* blocked */ }
      if (!words) { status.textContent = 'No reviewed translation is available for this passage and the selected site language. Choose Original text or change the site language.'; return; }
      if (!voice) { status.textContent = `No installed voice matches this text (${lang}). No fallback voice will be used.`; return; }
      awaitingRecitation = false;
      const token = ++generation, utterance = new SpeechSynthesisUtterance(words);
      utterance.voice = voice; utterance.lang = voice.lang; utterance.rate = Number(speed.value);
      speech = utterance; speaking = true;
      describe();
      status.textContent = 'Playing device read-aloud.';
      utterance.onstart = () => { if (generation === token && !signal.aborted) savePlace(); };
      utterance.onend = () => {
        if (generation !== token || signal.aborted) return;
        speech = null; speaking = false;
        if (chapterTimer && cursor === passages.length-1) { finishTimer(); return; }
        if (recite?.checked) {
          awaitingRecitation = true;
          describe();
          status.textContent = cursor === passages.length-1
            ? 'Your turn to recite. This is the last passage on this page.'
            : 'Your turn to recite. When you are ready, choose Play next passage.';
          return;
        }
        if (repeat?.checked) { speak(); return; }
        if (cursor === passages.length-1) { describe(); status.textContent = 'End of this reading page.'; return; }
        cursor++; describe(); speak();
      };
      utterance.onerror = () => {
        if (generation !== token || signal.aborted) return;
        speech = null; speaking = false; describe();
        status.textContent = 'This voice could not play. The written text remains available.';
      };
      try { engine.speak(utterance); }
      catch (_) { utterance.onerror(); }
    }
    function position() {
      positioned = true;
      cursor = start.value === 'first' ? 0 : Math.max(0, passages.findIndex(p=>p.id===(start.value==='saved'?saved:active().id)));
      describe();
    }
    function shift(offset) {
      if (!positioned) position();
      const wasPlaying = speaking;
      stopSpeech();
      cursor = Math.max(0, Math.min(passages.length-1,cursor+offset));
      status.textContent = ''; describe();
      if(wasPlaying) speak();
    }
    on(play,'click',()=>{
      if (speaking) { stopSpeech(); status.textContent = 'Paused at this passage.'; return; }
      if (audio && !audio.paused) audio.pause();
      if (!positioned) position();
      speak();
    });
    on(reciteNext,'click',()=>{
      if(!awaitingRecitation || !recite?.checked || cursor >= passages.length-1) return;
      play.focus();
      shift(1);
      speak();
    });
    on(prev,'click',()=>shift(-1)); on(next,'click',()=>shift(1));
    on(start,'change',()=>{stopSpeech(); position(); status.textContent = '';});
    for (const setting of [kind,speed]) on(setting,'change',()=>{
      stopSpeech(); status.textContent = 'Option changed. Press Play to continue.';
    });
    const followSelection = () => {
      if (!speaking && start.value==='selected') {
        positioned = false;
        describe();
      }
    };
    on(root.querySelector('[data-reader-select]'),'change',followSelection);
    on(window,'hashchange',followSelection);
    on(root,'focusin',event=>{ if(event.target.closest('[data-reader-passage]')) followSelection(); });
    const reviewedOption=kind.querySelector('[value="reviewed"]');
    const syncReviewed = () => {
      reviewedOption.disabled = ![...root.querySelectorAll('[data-reader-translation]:not([hidden]) [data-reader-translation-text][lang]')]
        .some(el=>el.textContent.trim());
      if (reviewedOption.disabled && kind.value==='reviewed') {
        stopSpeech();kind.value='original';
        status.textContent='No reviewed translation is currently shown. Original text is selected.';
      }
    };
    on(document,'abp-languagechange',()=>{
      if(kind.value==='reviewed'){stopSpeech();status.textContent='Site language changed. Check the text choice before playing.';}
    });
    const observer = new MutationObserver(syncReviewed);
    on(device,'toggle',()=>{
      if(device.open){syncReviewed();observer.observe(root,{subtree:true,attributeFilter:['hidden','lang'],childList:true});}
      else {observer.disconnect();resetPracticeModes();stopSpeech();}
    });
    signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
    syncReviewed();
    if (saved) {
      start.querySelector('[value="saved"]').disabled = false;
      if (!location.hash) start.value='saved';
      position();
    }
    device.hidden = false; panel.hidden = false;
    const queue = q('[data-listen-queue]');
    if (queue) {
      initChapterQueue(queue, signal);
      if (location.hash === '#reader-chapter-queue') {
        panel.open = device.open = queue.open = true;
        start.value = 'first';
        position();
      }
    }
    describe();
    return leave;
  }
  function initReadingLevels() {
    const guide = document.querySelector('[data-reader-level-guide]');
    const select = guide?.querySelector('[data-reader-level-select]');
    if (!select || select.dataset.bound) return;
    const groups = [...guide.querySelectorAll('[data-reader-level]')];
    const status = guide.querySelector('[data-reader-level-status]');
    const show = () => {
      let total = 0;
      for (const group of groups) {
        group.hidden = Boolean(select.value && group.dataset.readerLevel !== select.value);
        if (!group.hidden) total += group.querySelectorAll('a').length;
      }
      status.textContent = total + ' reading suggestions';
    };
    select.addEventListener('change',show);
    select.dataset.bound = 'true';
    guide.querySelector('[data-reader-level-controls]').hidden = false;
    show();
  }

  function init() {
    const marker = document.querySelector('[data-reader], [data-sanctuary], [data-reader-hub-resume], [data-reader-verse-index], [data-reader-level-guide], [data-recording-shelf-audio]');
    if (globalThis.hdcPracticeVersionCompatible?.(marker) === false) { cleanup(); return; }
    initReadingLevels();
    cleanup();
    const root = document.querySelector('[data-sanctuary], [data-reader]');
    if(!root?.hasAttribute('data-reader')||quietSession?.path!==location.pathname||quietSession?.search!==location.search)quietSession=null;
    if(root?.hasAttribute('data-reader')||document.querySelector('[data-reader-hub-resume]')){
      try { globalThis.hdcLocalState?.readReaderWithLegacyBookmark(siteRoot.pathname+'reader/bhagavad-gita/chapter-2/'); } catch (_) { /* normal Reader validation reports unavailable data */ }
    }
    if (!root) {
      const stopHub = initReaderHub();
      const shelfAudio = document.querySelector('[data-recording-shelf-audio]');
      if (!shelfAudio) { cleanup = stopHub; return; }
      const controller = new AbortController();
      initRecordingFormats(shelfAudio, controller.signal);
      cleanup = () => { controller.abort(); shelfAudio.pause(); stopHub(); };
      return;
    }
    const controller = new AbortController(), q = selector => root.querySelector(selector);
    const on = (selector, event, listener) => q(selector)?.addEventListener(event, listener, {signal:controller.signal});
    let stop = () => {};
    cleanup = () => {controller.abort(); stop();};
    if (root.matches('[data-sanctuary]')) {
      const key = 'hdc-sanctuary-v1', status = q('[data-practice-status]'), previous = load(sanctuary,status);
      let flowers = 0, timer, end = 0, audio;
      q('[data-effects]').checked = previous.effects === true;
      q('[data-sound]').checked = false; // never restore permission to make sound
      const requestedMinutes=Number(new URLSearchParams(location.search).get('minutes'));
      if([5,10,20].includes(requestedMinutes))q('[data-duration]').value=requestedMinutes;
      q('[data-diya]').classList.toggle('has-effects', q('[data-effects]').checked);
      const silence = () => { if (audio) { audio.close().catch(()=>{}); audio = null; } };
      const finish = message => {clearInterval(timer); timer = undefined; q('[data-start]').disabled=false; q('[data-stop]').disabled=true; q('[data-session]').textContent=message; status.textContent=message;};
      stop = () => {clearInterval(timer); silence();};
      finish('No session running.');
      q('[data-flowers]').textContent='No digital flowers offered this session.';
      if(!sanctuary||sanctuary.conflicted)unavailable(status);
      window.addEventListener('storage',event=>{
        if((event.key!==key&&event.key!==null)||!root.isConnected)return;
        sanctuary?.changed();
        try{if(!sanctuary)throw new Error('Unavailable local records');const value=sanctuary.get();q('[data-effects]').checked=value.effects;q('[data-diya]').classList.toggle('has-effects',value.effects);status.textContent='Sanctuary preferences updated from another tab.';}
        catch(_){unavailable(status);}
      },{signal:controller.signal});
      on('[data-light]', 'click', () => {
        const lit = q('[data-diya]').classList.toggle('is-lit');
        q('[data-diya]').setAttribute('aria-label', `Digital diya is ${lit?'lit':'unlit'}`);
        q('[data-light]').setAttribute('aria-pressed',String(lit));
        q('[data-light]').textContent=lit?'Extinguish digital diya':'Light digital diya';
      });
      on('[data-flower]', 'click', () => {flowers++; q('[data-flowers]').textContent=`${flowers} digital flower${flowers===1?'':'s'} offered this session.`;});
      on('[data-effects]', 'change', () => {
        const effects = q('[data-effects]').checked;
        q('[data-diya]').classList.toggle('has-effects',effects);
        save(sanctuary,value=>({...value,effects}),status);
      });
      on('[data-sound]', 'change', () => {if(!q('[data-sound]').checked)silence();});
      on('[data-bell]', 'click', () => {
        status.textContent = 'Digital bell selected. Sound is off.';
        if (!q('[data-sound]').checked) return;
        try {
          const Audio = window.AudioContext || window.webkitAudioContext;
          if (!Audio) throw new Error('unsupported');
          audio ||= new Audio();
          audio.resume().catch(()=>{});
          const oscillator=audio.createOscillator(),gain=audio.createGain();
          oscillator.frequency.value=660; gain.gain.setValueAtTime(.06,audio.currentTime);
          gain.gain.exponentialRampToValueAtTime(.001,audio.currentTime+1);
          oscillator.connect(gain).connect(audio.destination);oscillator.start();oscillator.stop(audio.currentTime+1);
          status.textContent='Optional synthesized bell played; not a temple recording.';
        } catch (_) { status.textContent='Audio is unavailable. The digital bell works silently.'; }
      });
      on('[data-quiet]', 'click', () => {
        silence();q('[data-sound]').checked=false;q('[data-effects]').checked=false;
        q('[data-diya]').classList.remove('has-effects');
        status.textContent='Quiet mode: sound and motion effects off.';save(sanctuary,value=>({...value,effects:false}),status);
      });
      on('[data-start]', 'click', () => {
        if(timer)return;
        const minutes=Number(q('[data-duration]').value);
        if(![5,10,20].includes(minutes))return;
        end=Date.now()+minutes*60000;q('[data-start]').disabled=true;q('[data-stop]').disabled=false;
        status.textContent='Quiet session started.';
        const tick=()=>{
          if(!root.isConnected){stop();return;}
          const seconds=Math.max(0,Math.ceil((end-Date.now())/1000));
          if(!seconds){finish('Quiet session finished. Continue or leave whenever you wish.');return;}
          q('[data-session]').textContent=`Quiet session: ${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')} remaining.`;
        };
        tick();timer=setInterval(tick,1000);
      });
      on('[data-stop]', 'click', () => finish('Session ended.'));
    } else {
      const key='hdc-reader-v1',status=q('[data-reader-status]'),previous=load(reader,status),passages=[...root.querySelectorAll('[data-reader-passage]')];
      const verseSelector=root.hasAttribute('data-reader-roman-original')
        ? ':scope > .hdc-verse:is([lang="sa-Deva"],[lang="sa-Latn"],[data-reader-source-note][lang="en"])' : ':scope > .hdc-verse[lang]:not([lang$="-Latn"])';
      if(!passages.length||passages.some(p=>!/^[-a-z0-9]{1,80}$/.test(p.id)||!p.querySelector(verseSelector)?.textContent.trim())||new Set(passages.map(p=>p.id)).size!==passages.length){status.textContent='Reading tools are unavailable for this edition. Use the original text below.';return;}
      const primary='gita-2-47',byId=new Map(passages.map(p=>[p.id,p]));
      let active=byId.get(location.hash.slice(1))||byId.get(previous.lastPassage)||passages[0];
      // A transient, explicit reading view. Keep all originals in the DOM and
      // hide siblings only on screen, never in print. No implicit progress.
      const quietKey={path:location.pathname,search:location.search,book:root.dataset.readerBook||'',ids:passages.map(p=>p.id).join('|')};
      let quietMode=Boolean(quietSession&&quietSession.path===quietKey.path&&quietSession.search===quietKey.search&&quietSession.book===quietKey.book&&quietSession.ids===quietKey.ids),quietUI=null,quietNav=null,quietBox=null;
      if(!quietMode)quietSession=null;
      const focusMount=q('[data-reader-select]')?.closest('.hdc-practice-controls');
      if(focusMount&&passages.length>1){
        quietUI=document.createElement('div');quietUI.dataset.readerQuietTools='';
        quietUI.innerHTML='<label><input type="checkbox" data-reader-quiet-toggle> Focus on one passage at a time</label><p data-reader-quiet-hint>Read one passage, then move to the next. Page search shows all matches; the full original remains available.</p>';
        quietBox=quietUI.querySelector('input');
        quietBox.setAttribute('aria-label','Focus on one passage at a time');
        quietNav=document.createElement('nav');quietNav.dataset.readerQuietNav='';quietNav.hidden=true;
        quietNav.setAttribute('aria-label','Focused passage navigation');
        quietNav.innerHTML='<p data-reader-quiet-position role="status" aria-live="polite"></p><div class="hdc-practice-controls"><button type="button" data-reader-quiet-prev>Previous passage</button><button type="button" data-reader-quiet-next>Next passage</button><button type="button" data-reader-quiet-exit>Show all passages</button></div>';
        quietUI.append(quietNav);focusMount.after(quietUI);
      }
      const reflectQuiet=()=>{
        if(!quietUI)return;
        quietSession=quietMode?quietKey:null;
        quietBox.checked=quietMode;
        root.toggleAttribute('data-reader-quiet-mode',quietMode);
        for(const passage of passages)passage.toggleAttribute('data-reader-quiet-hidden',quietMode&&passage!==active);
        quietNav.hidden=!quietMode;
        if(!quietMode){
          if(quietNav.parentElement!==quietUI)quietUI.append(quietNav);
          return;
        }
        const index=passages.indexOf(active);
        const title=active.querySelector('h2')?.textContent.trim()||active.id;
        quietNav.querySelector('[data-reader-quiet-position]').textContent='Passage '+(index+1)+' of '+passages.length+' · '+title;
        quietNav.querySelector('[data-reader-quiet-prev]').disabled=index===0;
        quietNav.querySelector('[data-reader-quiet-next]').disabled=index===passages.length-1;
        // Keep navigation next to the current text, not a distant header or a
        // fixed overlay. Move only our new control; never move source text.
        if(active.nextElementSibling!==quietNav)active.after(quietNav);
      };
      const disposeQuiet=()=>{
        quietNav?.remove();quietUI?.remove();root.removeAttribute('data-reader-quiet-mode');
        for(const passage of passages)passage.removeAttribute('data-reader-quiet-hidden');
      };
      // Legacy scalar flags remain authoritative for the original permanent passage.
      const flags=(value,id)=>id===primary?{bookmark:value.bookmark===true,read:value.read===true}:value.passages?.[id]||{};
      let state={...previous,bookmark:previous.bookmark===true,read:previous.read===true,
        size:[1,1.25,1.5].includes(previous.size)?previous.size:1,
        spacing:[1.8,2.2].includes(previous.spacing)?previous.spacing:1.8};
      const render=()=>{
        const current=flags(state,active.id);
        q('[data-bookmark]').setAttribute('aria-pressed',String(current.bookmark===true));
        q('[data-bookmark]').textContent=current.bookmark?'Remove bookmark':'Bookmark passage';
        q('[data-read]').setAttribute('aria-pressed',String(current.read===true));
        q('[data-read]').textContent=current.read?'Mark passage unread':'Mark passage read';
        q('[data-reader-progress]').textContent=`${passages.filter(p=>flags(state,p.id).read).length} of ${passages.length} passages marked read.${current.bookmark?' Passage bookmarked.':''}`;
        const last=byId.get(state.lastPassage);
        const continued=last&&(flags(state,last.id).bookmark||flags(state,last.id).read)?last:passages.find(p=>flags(state,p.id).bookmark||flags(state,p.id).read);
        q('[data-reader-continue]').hidden=!continued;
        if(continued)q('[data-reader-continue]').href='#'+continued.id;
        const globalContinue=q('[data-reader-global-continue]'),savedLink=readingLink(state.lastReadingPath,state.lastPassage);
        if(globalContinue){globalContinue.hidden=!savedLink;if(savedLink)globalContinue.href=savedLink;}
        const history=q('[data-reader-history-items]');
        if(history){history.replaceChildren();for(const entry of [...(state.history||[])].reverse()){const li=document.createElement('li'),passage=byId.get(entry.id),link=readingLink(entry.path,entry.id);li.append(new Date(entry.at).toLocaleString()+' — ');if(passage||link){const a=document.createElement('a');a.href=passage?'#'+passage.id:link;a.textContent=passage?.querySelector('h2')?.textContent||entry.id;li.append(a);}else li.append('Saved passage unavailable: '+entry.id);history.append(li);}}
        q('[data-reader-size]').value=state.size;q('[data-reader-spacing]').value=state.spacing;
        if(q('[data-reader-select]'))q('[data-reader-select]').value=active.id;
        root.style.setProperty('--reader-size',state.size);root.style.setProperty('--reader-spacing',state.spacing);
        reflectQuiet();
      };
      const editPassage=(value,edit)=>{
        const next=edit(flags(value,active.id));
        return {...value,lastPassage:active.id,lastReadingPath:location.pathname,...(active.id===primary?next:{}),passages:{...value.passages,[active.id]:{...value.passages?.[active.id],...next}}};
      };
      const persist=edit=>{const value=save(reader,edit,status);if(value)state=value;render();};
      window.addEventListener('storage',event=>{
        if((event.key!==key&&event.key!==null)||!root.isConnected)return;
        reader?.changed();
        try{if(!reader)throw new Error('Unavailable local records');const value=reader.get();state=value;render();status.textContent='Reader progress and preferences updated from another tab.';}
        catch(_){unavailable(status);}
      },{signal:controller.signal});
      on('[data-bookmark]','click',()=>persist(value=>editPassage(value,current=>({...current,bookmark:!current.bookmark}))));
      on('[data-read]','click',()=>persist(value=>{const next=editPassage(value,current=>({...current,read:!current.read}));return flags(next,active.id).read?{...next,history:[...(value.history||[]),{id:active.id,path:location.pathname,at:new Date().toISOString()}].slice(-50)}:next;}));
      on('[data-reader-size]','change',()=>{const n=Number(q('[data-reader-size]').value);if([1,1.25,1.5].includes(n))persist(value=>({...value,size:n}));});
      on('[data-reader-spacing]','change',()=>{const n=Number(q('[data-reader-spacing]').value);if([1.8,2.2].includes(n))persist(value=>({...value,spacing:n}));});
      const filterPassage=()=>{
        const query=q('[data-reader-query]').value.normalize('NFC').trim().toLocaleLowerCase();
        for(const passage of passages){
          passage.hidden=!passage.textContent.normalize('NFC').toLocaleLowerCase().includes(query);
          for(const translation of passage.querySelectorAll('[data-reader-translation],[data-reader-transliteration]')){
            const text=translation.querySelector('[data-reader-translation-text],.hdc-verse');
            if(query&&text?.textContent.normalize('NFC').toLocaleLowerCase().includes(query))translation.open=true;
          }
        }
        const visible=passages.filter(p=>!p.hidden);
        q('[data-reader-empty]').hidden=visible.length>0;
        if(active.hidden&&visible.length===1){active=visible[0];render();}
      };
      const revealPassage=id=>{const passage=byId.get(id);if(!passage)return;active=passage;q('[data-reader-query]').value='';filterPassage();render();passage.focus({preventScroll:true});passage.scrollIntoView({block:'center',behavior:'auto'});};
      // Explicit navigation in quiet view retains the canonical fragment and
      // also works with the browser's own Back/Forward history.
      const chooseQuiet=id=>{
        const passage=byId.get(id);if(!passage)return;
        revealPassage(id);
        if(location.hash!=='#'+id)location.hash=id;
      };
      on('[data-reader-query]','input',()=>{
        if(quietMode&&q('[data-reader-query]').value.trim()){quietMode=false;reflectQuiet();}
        filterPassage();
      });
      if(quietUI){
        quietBox.addEventListener('change',()=>{
          if(!quietBox.checked){quietMode=false;reflectQuiet();return;}
          const available=passages.filter(p=>!p.hidden);
          if(!available.length){quietBox.checked=false;quietUI.querySelector('[data-reader-quiet-hint]').textContent='No matching passage. Clear the page search to focus on a passage.';return;}
          quietUI.querySelector('[data-reader-quiet-hint]').textContent='Read one passage, then move to the next. Page search shows all matches; the full original remains available.';
          quietMode=true;chooseQuiet(available.includes(active)?active.id:available[0].id);
        },{signal:controller.signal});
        for(const [direction,offset] of [['prev',-1],['next',1]]){
          quietNav.querySelector('[data-reader-quiet-'+direction+']').addEventListener('click',()=>{
            const passage=passages[passages.indexOf(active)+offset];if(quietMode&&passage)chooseQuiet(passage.id);
          },{signal:controller.signal});
        }
        quietNav.querySelector('[data-reader-quiet-exit]').addEventListener('click',()=>{
          quietMode=false;reflectQuiet();active.focus({preventScroll:true});active.scrollIntoView({block:'center',behavior:'auto'});
        },{signal:controller.signal});
      }
      const select=q('[data-reader-select]');
      if(select){select.replaceChildren(...passages.map(p=>new Option(p.querySelector('h2')?.textContent||p.id,p.id)));select.closest('label').hidden=passages.length<2;on('[data-reader-select]','change',()=>quietMode?chooseQuiet(select.value):revealPassage(select.value));}
      root.addEventListener('focusin',event=>{const passage=event.target.closest('[data-reader-passage]');if(passage&&byId.has(passage.id)){active=passage;render();}},{signal:controller.signal});
      root.addEventListener('click',event=>{
        const link=event.target.closest('a[href]');if(!link)return;const target=new URL(link.href,location.href);
        if(target.origin===location.origin&&target.pathname===location.pathname)revealPassage(target.hash.slice(1));
      },{signal:controller.signal});
      window.addEventListener('hashchange',()=>revealPassage(location.hash.slice(1)),{signal:controller.signal});
      on('[data-reader-clear]','click',()=>{
        if(!window.confirm("Clear the bookmarks and read marks on this page, and all Reader reading history on this device? Other pages' progress, text size, spacing, private notes and offline downloads will be kept."))return;
        persist(value=>({...value,...(byId.has(primary)?{bookmark:false,read:false}:{}),history:[],passages:{...value.passages,...Object.fromEntries(passages.map(p=>[p.id,{...value.passages?.[p.id],bookmark:false,read:false}]))}}));
      });
      function selectedExport() {
        const meta=q('[data-reader-edition-export]');
        const original=active?.querySelector(':scope > .hdc-verse');
        if(!meta || !original)return null;
        const url=new URL(location.pathname,location.origin);url.hash=active.id;
        const words=[...original.childNodes].map(n=>n.nodeName==='BR'?'\n':n.textContent).join('').trim();
        const heading=active.querySelector('h2')?.textContent.trim()||active.id;
        const title=meta.dataset.exportBookTitle||readerTitles[root.dataset.readerBook]||root.dataset.readerBook;
        const label=heading.startsWith(title)?heading:title+' · '+heading;
        const credits=[meta.querySelector('[data-export-name]').textContent.trim(),
          meta.querySelector('[data-export-license]').textContent.trim(),
          ...[...meta.querySelectorAll('a[href]')].map(a=>a.textContent.trim()+': '+a.href)];
        credits.push(...[...active.querySelectorAll('[data-reader-passage-source] a[href]')].map(a=>a.textContent.trim()+': '+a.href));
        if (original.lang === 'sa-Deva' && root.hasAttribute('data-reader-roman-original')) {
          credits.push('Script adaptation: Devanagari rendered from this edition’s source IAST.');
        }
        if(!words||!credits[0]||!credits[1])return null;
        return {label, words, language:original.getAttribute('lang'), credits, url:url.href};
      }
      on('[data-reader-copy-full]','click',async()=>{
        const x=selectedExport();if(!x)return;
        const copy=[x.label,x.words,x.credits.join('\n'),x.url].join('\n\n');
        try{
          if(!navigator.clipboard?.writeText)throw new Error('manual');
          await navigator.clipboard.writeText(copy);
          if(root.isConnected)status.textContent='Original passage and edition credits copied.';
        }catch(_){
          if(!root.isConnected)return;
          const field=q('[data-reader-full-fallback]');
          if(!field)return;
          field.hidden=false;const box=field.querySelector('textarea');
          box.value=copy;box.focus();box.select();
          status.textContent='Copy the passage and edition credits from the box below.';
        }
      });
      on('[data-reader-print]','click',()=>{
        const x=selectedExport();
        if(!x){window.print();return;}
        document.querySelector('#dhc-passage-print')?.remove();
        const panel=document.createElement('section');panel.id='dhc-passage-print';
        const add=(tag,content)=>{const node=document.createElement(tag);node.textContent=content;panel.append(node);return node;};
        add('h1',x.label);
        const original=add('p',x.words);
        if(x.language)original.setAttribute('lang',x.language);
        original.className='dhc-print-original';
        for(const entry of x.credits)add('p',entry);
        add('p',x.url);
        document.body.append(panel);document.body.classList.add('dhc-passage-printing');
        const clean=()=>{panel.remove();if(!document.querySelector('#dhc-passage-print'))document.body.classList.remove('dhc-passage-printing');};
        window.addEventListener('afterprint',clean,{once:true});
        window.addEventListener('pagehide',clean,{once:true});
        try{window.print();}catch(_){clean();status.textContent='Print is unavailable in this browser.';}
      });
      on('[data-reader-cite]','click',async()=>{
        const href=readingLink(location.pathname,active.id);
        const title=q('[data-reader-edition-export]')?.dataset.exportBookTitle||readerTitles[root.dataset.readerBook];
        if(!href||!title)return;
        const unit=active.querySelector('h2')?.textContent.trim()||active.id;
        const citation=`${unit.startsWith(title) ? unit : title + " — " + unit}. Divine Hindu Cosmos, original-language Reader. ${new URL(href,location.origin).href}`;
        try {
          if(!navigator.clipboard?.writeText)throw new Error('manual');
          await navigator.clipboard.writeText(citation);
          if(root.isConnected)status.textContent='Passage citation copied.';
        }catch(_){
          if(!root.isConnected)return;
          const field=q('[data-reader-citation]');
          if(!field)return;
          field.hidden=false;
          const text=field.querySelector('textarea');text.value=citation;text.focus();text.select();
          status.textContent='Copy the passage citation manually below.';
        }
      });
      on('[data-reader-share]','click',async()=>{
        const url=new URL(location.pathname,location.origin);url.hash=active.id;
        try {
          if(navigator.share)await navigator.share({title:`${active.querySelector('h2')?.textContent||active.id} — Divine Hindu Cosmos`,url:url.href});
          else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(url.href);status.textContent='Passage link copied.';}
          else throw new Error('manual');
        }catch(error){
          if(!root.isConnected || error.name==='AbortError')return;
          const label=q('[data-reader-link]');label.hidden=false;label.querySelector('input').value=url.href;label.querySelector('input').focus();
          status.textContent='Copy the passage link manually below.';
        }
      });
      render();
      q('[data-reader-query]').value=quietMode?'':new URLSearchParams(location.search).get('readerQuery')||'';filterPassage();
      if(byId.has(location.hash.slice(1)))revealPassage(location.hash.slice(1));
      const stopListen=initListen(root,passages,verseSelector,()=>active,controller.signal);
      stop=()=>{disposeQuiet();stopListen();};
    }
  }
  window.addEventListener('pagehide',()=>{quietSession=null;cleanup();});
  window.addEventListener('pageshow',init);
  if(window.document$?.subscribe){
    // The loader may arrive after the current Material page notification.
    let initialized = false;
    window.document$.subscribe(() => { initialized = true; init(); });
    if (!initialized && document.readyState !== 'loading') init();
  }
  else if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
})();
