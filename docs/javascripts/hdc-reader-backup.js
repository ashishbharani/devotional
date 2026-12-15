/* Portable Reader bookmarks and read marks. The backup accepts only known fields. */
(() => {
  'use strict';
  const base = new URL('../', document.currentScript.src);
  const key = 'hdc-reader-v1';
  const primary = 'gita-2-47';
  const format = 'divine-hindu-cosmos-reader';
  const limit = 10000;
  const maxBytes = 2 * 1024 * 1024;
  const validId = id => typeof id === 'string' && /^[-a-z0-9]{1,80}$/.test(id);
  const total = (count, unit) => `${count} ${unit}${count === 1 ? '' : 's'}`;
  let activeRoot;
  let listeners;

  function localSnapshot(record) {
    const raw = localStorage.getItem(key);
    const state = record.check(raw);
    const stored = raw === null ? {} : JSON.parse(raw);
    const legacy = !Object.hasOwn(stored, 'bookmark') &&
      localStorage.getItem('dhc-preview-saved-verse') === 'bhagavad-gita-2.47';
    return {raw, state, stored, legacy};
  }

  function portable({state, legacy}) {
    const passages = [];
    if (state.bookmark || state.read || legacy) passages.push([primary, state.bookmark || legacy, state.read]);
    for (const [id, {bookmark, read}] of Object.entries(state.passages || {})) {
      if (id !== primary && (bookmark || read)) passages.push([id, bookmark === true, read === true]);
    }
    passages.sort(([a], [b]) => a.localeCompare(b));
    return {format, version: 1, passages, resume: state.lastPassage || (legacy ? primary : null)};
  }

  function validate(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 4 ||
        value.format !== format || value.version !== 1 || !(value.resume === null || validId(value.resume)) ||
        !Array.isArray(value.passages) || value.passages.length > limit) throw new Error('Invalid backup');
    const ids = new Set();
    for (const row of value.passages) {
      if (!Array.isArray(row) || row.length !== 3 || !validId(row[0]) || ids.has(row[0]) ||
          typeof row[1] !== 'boolean' || typeof row[2] !== 'boolean' || !(row[1] || row[2])) throw new Error('Invalid passage');
      ids.add(row[0]);
    }
    return value;
  }

  async function resumePath(id) {
    try {
      const {routes, passages} = await globalThis.hdcSavedPassageIndex();
      const match = Object.hasOwn(passages, id) && passages[id];
      const path = match && routes[match[0]][0];
      if (typeof path === 'string' && /^reader\/(?:[a-z0-9-]+\/)+$/.test(path)) return new URL(path, base).pathname;
    } catch (_) { /* Other bookmarks and read marks can still be restored offline. */ }
    return null;
  }

  function prepare(snapshot, backup, path) {
    const {state, stored, legacy} = snapshot;
    const next = {...state};
    const passages = {...state.passages};
    let bookmarks = 0, marks = 0, kept = 0;
    for (const [id, bookmark, read] of backup.passages) {
      const previous = id === primary ? stored : (state.passages?.[id] || {});
      const addBookmark = bookmark && !Object.hasOwn(previous, 'bookmark') && !(id === primary && legacy);
      const addRead = read && !Object.hasOwn(previous, 'read');
      bookmarks += Number(addBookmark);
      marks += Number(addRead);
      kept += Number(bookmark && !addBookmark) + Number(read && !addRead);
      if (!addBookmark && !addRead) continue;
      const flags = {...(addBookmark && {bookmark: true}), ...(addRead && {read: true})};
      passages[id] = {...passages[id], ...flags};
      if (id === primary) Object.assign(next, flags);
    }
    if (bookmarks || marks) next.passages = passages;
    const resume = Boolean(path && !state.lastPassage && !legacy);
    if (resume) Object.assign(next, {lastPassage: backup.resume, lastReadingPath: path});
    // Default scalar flags were added during validation. Leave absent choices
    // absent so a later import can still distinguish them from explicit marks.
    for (const flag of ['bookmark', 'read']) {
      if (!Object.hasOwn(stored, flag) && next[flag] !== true) delete next[flag];
    }
    return {next, bookmarks, marks, kept, resume};
  }

  function init() {
    const root = document.querySelector('[data-reader-backup]');
    if (root === activeRoot) return;
    listeners?.abort();
    activeRoot = root;
    if (!root) return;
    listeners = new AbortController();
    const {signal} = listeners;
    const record = globalThis.hdcLocalState.createReader();
    const file = root.querySelector('input[type=file]');
    const summary = root.querySelector('[data-backup-summary]');
    const review = root.querySelector('[data-backup-review]');
    const confirm = root.querySelector('[data-backup-confirm]');
    const status = root.querySelector('[data-backup-status]');
    let pending, generation = 0;

    const clear = () => {
      generation++;
      pending = undefined;
      file.value = '';
      review.hidden = true;
    };
    root.querySelector('[data-backup-download]').addEventListener('click', () => {
      try {
        const backup = validate(portable(localSnapshot(record)));
        const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2) + '\n'], {type: 'application/json'}));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'divine-hindu-cosmos-reader-backup.json';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        status.textContent = 'Reader backup download started.';
      } catch (_) { status.textContent = 'Saved Reader data could not be read as a supported backup.'; }
    }, {signal});

    file.addEventListener('change', async () => {
      const request = ++generation;
      pending = undefined;
      review.hidden = true;
      const chosen = file.files[0];
      if (!chosen) return;
      status.textContent = 'Checking the backup file…';
      try {
        if (chosen.size > maxBytes) throw new Error('File too large');
        const backup = validate(JSON.parse(await chosen.text()));
        const path = backup.resume && await resumePath(backup.resume);
        if (signal.aborted || request !== generation) return;
        const snapshot = localSnapshot(record);
        const plan = prepare(snapshot, backup, path);
        const {bookmarks, marks, kept, resume} = plan;
        let position = '';
        if (resume) position = ' Add the backup’s reading position.';
        else if (backup.resume) position = snapshot.state.lastPassage || snapshot.legacy
          ? ' Keep this browser’s reading position.' : ' The backup’s reading position could not be resolved here.';
        summary.textContent = `Add ${total(bookmarks, 'bookmark')} and ${total(marks, 'read mark')}. Keep ${kept} ${kept === 1 ? 'choice' : 'choices'} already made here.` +
          position;
        pending = {snapshot, plan};
        review.hidden = false;
        confirm.disabled = !(bookmarks || marks || resume);
        status.textContent = confirm.disabled ? 'This backup has no new Reader changes to save.' : 'Review the proposed changes before importing.';
      } catch (_) {
        if (!signal.aborted && request === generation) {
          clear();
          status.textContent = 'This file or the existing Reader record has an unsupported format. No changes were saved.';
        }
      }
    }, {signal});

    root.querySelector('[data-backup-cancel]').addEventListener('click', () => {
      clear();
      status.textContent = 'Import cancelled.';
      file.focus();
    }, {signal});
    confirm.addEventListener('click', () => {
      if (!pending || confirm.disabled) return;
      const {snapshot, plan} = pending;
      clear();
      file.focus();
      try {
        const latest = localSnapshot(record);
        if (record.dirty || latest.raw !== snapshot.raw || latest.legacy !== snapshot.legacy) {
          status.textContent = 'Reader changes were made after review. Choose the file again to see the current plan.';
          return;
        }
        record.reload(latest.raw);
        const result = record.write(plan.next, {allowVisitOnly: false});
        if (!result.persisted) {
          status.textContent = 'Browser storage could not save the import. Choose the file again to retry.';
          return;
        }
        document.dispatchEvent(new Event('hdc-reader-imported'));
        status.textContent = `Imported ${total(plan.bookmarks, 'bookmark')} and ${total(plan.marks, 'read mark')}.` + (plan.resume ? ' Reading position restored.' : '');
      } catch (_) { status.textContent = 'Import could not be saved. Choose the file again to review current Reader data.'; }
    }, {signal});
    root.hidden = false;
  }

  if (window.document$?.subscribe) window.document$.subscribe(init);
  else document.addEventListener('DOMContentLoaded', init, {once: true});
  window.addEventListener('pageshow', init);
})();
