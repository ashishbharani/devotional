(() => {
  'use strict';
  const LIMIT = 3000;
  const iso = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value));
  const safeText = value => typeof value === 'string' && value.trim() && value.length <= LIMIT;
  function get(key) {
    const raw = localStorage.getItem(key);
    return raw === null ? null : JSON.parse(raw);
  }
  function set(key, value) { localStorage.setItem(key, JSON.stringify(value)); }
  function downloadJSON(filename, value) {
    const file = new Blob([JSON.stringify(value, null, 2) + '\n'], {type: 'application/json'});
    const url = URL.createObjectURL(file);
    try {
      const a = document.createElement('a');
      a.href = url; a.download = filename; a.click();
    } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
  }
  // Read only this book's notes after an explicit export action. Never
  // enumerate or export another store's values, change storage, or include a draft.
  function bookNoteSnapshot(book) {
    const prefix = 'dhc-private-passage-v1:' + book + ':';
    function read() {
      const keys = [], count = localStorage.length;
      for (let i = 0; i < count; i++) {
        const key = localStorage.key(i);
        if (key === null) throw new Error('Storage changed');
        if (key.startsWith(prefix)) keys.push(key);
      }
      if (localStorage.length !== count || new Set(keys).size !== keys.length) throw new Error('Storage changed');
      return keys.sort().map(key => {
        const raw = localStorage.getItem(key);
        if (raw === null) throw new Error('Storage changed');
        return [key.slice(prefix.length), raw];
      });
    }
    const snapshot = read();
    if (JSON.stringify(read()) !== JSON.stringify(snapshot)) throw new Error('Storage changed');
    return snapshot.map(([passageId, raw]) => {
      try {
        const note = JSON.parse(raw);
        if (!/^[a-z0-9-]{1,100}$/.test(passageId) || !note || !safeText(note.text) || !iso(note.updated)) throw new Error('Unreadable note');
        return {passageId, note};
      } catch { return {passageId, unreadable: true, raw}; }
    });
  }
  function q(root, name) { return root.querySelector('[data-local-' + name + ']'); }
  function status(root, value) { q(root, 'status').textContent = value; }
  function linkText(p) { return p.querySelector('h2')?.textContent.trim() || p.id; }
  function readHash() {
    try { return decodeURIComponent(location.hash.slice(1)); } catch { return ''; }
  }
  function annotations(root) {
    const reader = root.closest('[data-reader]');
    const book = reader?.dataset.readerBook || '';
    if (!/^[a-z0-9-]+$/.test(book)) return;
    const verses = [...reader.querySelectorAll('[data-reader-passage][id]')].filter(p=>/^[a-z0-9-]{1,100}$/.test(p.id));
    if (!verses.length) return;
    const form=q(root,'form'), select=q(root,'picker'), text=q(root,'text'), del=q(root,'delete'), link=q(root,'jump');
    let previous = '', loaded = '', usable = false, baselineRecord = null;
    const key = id => 'dhc-private-passage-v1:' + book + ':' + id;
    function refresh() {
      const id = select.value;
      if (!verses.some(x=>x.id===id)) return;
      link.setAttribute('href','#'+id);
      let saved = null;
      try {
        saved=get(key(id));
        if (saved!==null && (!safeText(saved.text) || !iso(saved.updated))) throw new Error('Unreadable note');
        usable=true; baselineRecord=saved;
      } catch {
        usable=false;
        status(root,'This note could not be read. It has not been changed.');
      }
      previous=id; loaded=usable && saved ? saved.text : '';
      text.value=loaded; text.readOnly=!usable;
      q(root,'save').disabled=!usable; del.disabled=!usable || !saved;
      if (usable) status(root,saved ? 'Saved on this device.' : 'No note for this passage yet.');
    }
    for (const p of verses) {
      const option=document.createElement('option');
      option.value=p.id; option.textContent=linkText(p); select.append(option);
    }
    const hash=readHash();
    if (verses.some(p=>p.id===hash)) select.value=hash;
    select.addEventListener('change',()=>{
      if(text.value!==loaded && !window.confirm('Discard the unsaved changes for the previous passage?')){select.value=previous;return;}
      refresh();
    });
    form.addEventListener('submit',e=>{
      e.preventDefault();
      if(!usable || !safeText(text.value)) { status(root,'Enter a note before saving.');return; }
      try {
        if(JSON.stringify(get(key(previous)))!==JSON.stringify(baselineRecord)){status(root,'This note changed in another tab. Reload before saving.');return;}
        set(key(previous),{...(baselineRecord || {}),text:text.value.trim(),updated:new Date().toISOString()}); refresh();
      }
      catch { status(root,'The browser did not save this note. Your text is still here.'); }
    });
    del.addEventListener('click',()=>{
      if(!usable || del.disabled || !window.confirm('Delete the saved note for this passage?'))return;
      try{
        if(JSON.stringify(get(key(previous)))!==JSON.stringify(baselineRecord)){status(root,'This note changed in another tab. Reload before deleting.');return;}
        localStorage.removeItem(key(previous)); refresh();
      }
      catch { status(root,'The browser did not delete this note.'); }
    });
    q(root,'export-book')?.addEventListener('click',()=>{
      try {
        const records=bookNoteSnapshot(book);
        if (!records.length) { status(root,'No saved notes for this book to export.'); return; }
        const unreadable=records.filter(record=>record.unreadable).length;
        downloadJSON('private-passage-notes-' + book + '.json',{version:1,book,records});
        status(root,unreadable ? 'Saved notes exported, including ' + unreadable + ' unreadable record(s) as raw text. Nothing was changed.' : 'Saved notes for this book exported. Nothing was changed.');
      } catch { status(root,'The browser could not export saved notes. If another tab changed them, reload and try again. Nothing was changed.'); }
    });
    form.hidden=false; refresh();
  }
  function journal(root) {
    const key='dhc-private-journal-v1';
    const form=q(root,'form'), text=q(root,'text'), entries=q(root,'entries'), cancel=q(root,'cancel');
    let rows=[], editing=null, baseline='', baselineRaw=null;
    function validRows(raw) {
      if(raw===null) return [];
      if(!Array.isArray(raw)||raw.length>200||!raw.every(e=>e && /^[a-z0-9-]{1,80}$/.test(e.id) && safeText(e.text) && iso(e.updated)) ||
         new Set(raw.map(e=>e.id)).size!==raw.length) throw new Error('Unreadable journal');
      return raw;
    }
    try { baselineRaw=get(key); rows=validRows(baselineRaw); }
    catch { status(root,'The saved journal could not be read and has not been changed.'); return; }
    function write(updated) {
      try {
        if(JSON.stringify(get(key))!==JSON.stringify(baselineRaw)){status(root,'This journal changed in another tab. Reload before saving.');return false;}
        set(key,updated); rows=updated; baselineRaw=updated; return true;
      }
      catch { status(root,'The browser could not save the change.'); return false; }
    }
    function reset() {
      editing=null; baseline=''; text.value=''; cancel.hidden=true;
      q(root,'save').textContent='Save a new entry';
    }
    function draw() {
      entries.replaceChildren();
      for(const row of rows) {
        const item=document.createElement('article'), heading=document.createElement('h3'), note=document.createElement('p');
        heading.textContent=new Date(row.updated).toLocaleString(); note.textContent=row.text; note.className='dhc-local-note-text';
        const edit=document.createElement('button'), remove=document.createElement('button');
        edit.type=remove.type='button'; edit.textContent='Edit entry'; remove.textContent='Delete entry';
        edit.addEventListener('click',()=>{
          if(text.value!==baseline && !window.confirm('Discard the unsaved draft?'))return;
          editing=row.id; baseline=row.text; text.value=row.text; cancel.hidden=false; q(root,'save').textContent='Save changes'; text.focus();
        });
        remove.addEventListener('click',()=>{
          if(!window.confirm('Delete this journal entry?'))return;
          if(write(rows.filter(entry=>entry.id!==row.id))){
            if(editing===row.id)reset();
            draw(); status(root,'Journal entry deleted.'); q(root,'save').focus();
          }
        });
        const controls=document.createElement('div');controls.className='hdc-practice-controls';controls.append(edit,remove);
        item.append(heading,note,controls);entries.append(item);
      }
      q(root,'export').disabled=!rows.length;
    }
    form.addEventListener('submit',e=>{
      e.preventDefault();
      if(!safeText(text.value)){status(root,'Enter a journal note before saving.');return;}
      if(!editing && rows.length>=200){status(root,'The journal is full. Export entries and delete one before adding more.');return;}
      const randomId=globalThis.crypto?.randomUUID?.() || Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
      const row={...(editing ? rows.find(entry=>entry.id===editing) : {}),id:editing||randomId,text:text.value.trim(),updated:new Date().toISOString()};
      if(write([row,...rows.filter(entry=>entry.id!==row.id)])){reset();draw();status(root,'Saved on this device.');}
    });
    cancel.addEventListener('click',()=>{if(text.value!==baseline&&!window.confirm('Discard the unsaved draft?'))return;reset();text.focus();});
    q(root,'export').addEventListener('click',()=>{
      if(!rows.length)return;
      try {
        if(JSON.stringify(get(key))!==JSON.stringify(baselineRaw)){status(root,'This journal changed in another tab. Reload before exporting.');return;}
        downloadJSON('private-prayer-journal.json',{version:1,entries:rows});
      } catch { status(root,'The browser could not export the journal. Your saved entries have not been changed.'); }
    });
    form.hidden=false;draw();
  }
  function init() {
    for (const root of document.querySelectorAll('[data-local-desk]')) {
      if(root.dataset.ready)continue;
      root.dataset.ready='true';
      if(root.dataset.localDesk==='journal')journal(root);
      if(root.dataset.localDesk==='annotation')annotations(root);
    }
  }
  init();
  if(typeof document$!=='undefined')document$.subscribe(init);
})();
