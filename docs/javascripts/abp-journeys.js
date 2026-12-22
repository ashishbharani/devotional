/* Browser-local, opt-in journey notes. Existing Japa/favourites/reader stores stay authoritative. */
(() => {
 'use strict';const key='hdc-journey-state-v1',routineKey='hdc-journey-routines-v1';let cleanup=()=>{},activeRoot=null;
 const read=k=>{try{return JSON.parse(localStorage.getItem(k)||'{}')||{};}catch(_){return {};}};
 const normalize=value=>({name:typeof value.name==='string'?value.name.slice(0,120):'',minutes:[5,10,20].includes(value.minutes)?value.minutes:5,journal:typeof value.journal==='string'?value.journal.slice(0,5000):'',sessions:Array.isArray(value.sessions)?value.sessions.filter(s=>s&&typeof s.at==='string'&&Number.isFinite(Date.parse(s.at))&&[5,10,20].includes(s.minutes)).slice(-50):[]});
 const optional=(value,key,test)=>!Object.hasOwn(value,key)||test(value[key]);
 const referencesValid=value=>Array.isArray(value)&&value.length<=10&&value.every(r=>r&&typeof r==='object'&&!Array.isArray(r)&&!Object.hasOwn(r,'schema')&&['work','passage'].includes(r.type)&&typeof r.id==='string'&&(r.type==='work'?/^HDL2-CWID-[A-F0-9]{20}$/:/^[-a-z0-9]{1,80}$/).test(r.id)&&optional(r,'done',v=>typeof v==='boolean'))&&new Set(value.map(r=>r.type+':'+r.id)).size===value.length;
 const journey=globalThis.hdcLocalState?.create({key,defaults:normalize({}),validate:value=>!Object.hasOwn(value,'schema')&&
  optional(value,'name',v=>typeof v==='string'&&v.length<=120)&&optional(value,'minutes',v=>[5,10,20].includes(v))&&
  optional(value,'journal',v=>typeof v==='string'&&v.length<=5000)&&optional(value,'references',referencesValid)&&optional(value,'sessions',v=>Array.isArray(v)&&v.length<=50&&!v.some(row=>!row||typeof row.at!=='string'||!Number.isFinite(Date.parse(row.at))||![5,10,20].includes(row.minutes)))});
 const library=globalThis.hdcLocalState?.create({key:routineKey,defaults:{schema:1,routines:[]},validate:value=>value.schema===1&&Array.isArray(value.routines)&&value.routines.length<=10&&!value.routines.some(r=>!r||typeof r.id!=='string'||!/^[-a-zA-Z0-9]{1,80}$/.test(r.id)||typeof r.name!=='string'||!r.name.trim()||r.name.length>120||![5,10,20].includes(r.minutes)||!optional(r,'references',referencesValid))&&new Set(value.routines.map(r=>r.id)).size===value.routines.length});
 const readJourney=()=>{if(!journey)throw new Error('Unavailable local records');return journey.get();};
 const readLibrary=()=>{if(!library)throw new Error('Unavailable local records');return library.get().routines;};
 globalThis.hdcSavedRoutines=()=>{
  if(!library)throw new Error('Unavailable local records');
  return library.check(localStorage.getItem(routineKey)).routines.map(({id,name,minutes})=>({id,name,minutes}));
 };
 function init(){
  const root=document.querySelector('[data-journey]');
  if(globalThis.hdcPracticeVersionCompatible?.(root||document.querySelector('[data-saved-shelf]'))===false){cleanup();return;}
  // Duplicate notifications must preserve drafts and searches.
  if(root&&root===activeRoot)return;
  cleanup();activeRoot=root;if(!root)return;
  const controller=new AbortController(),q=s=>root.querySelector(s);let dayTimer;
  cleanup=()=>{controller.abort();clearTimeout(dayTimer);root.removeAttribute('data-journey-ready');if(activeRoot===root)activeRoot=null;};
  let state=journey?.snapshot()||normalize({}),sessionOnly=false;const status=q('[data-journey-status]');
  try{state=readJourney();}catch(_){status.textContent='Saved journey is unavailable or has an unsupported format. Existing data has been kept; no changes will be saved.';}
  let draftReferences=(state.references||[]).map(r=>({...r})),referencesDirty=false;
  let routines=library?.snapshot().routines||[];
  try{routines=readLibrary();}catch(_){status.textContent='Routine library unavailable. Existing saved data has been kept; your active routine and journal remain available.';}
  q('[data-routine-name]').value=state.name;q('[data-routine-minutes]').value=state.minutes;
  q('[data-journal]').value=state.journal;q('[data-journal-consent]').checked=Boolean(state.journal);
  function summary(){
   const japa=read('abp-japa-state-v1'),reader=read('hdc-reader-v1');
   q('[data-journey-japa]').textContent=Number.isSafeInteger(japa.count)&&japa.count>=0?`Existing Japa count: ${japa.count.toLocaleString()}.`:'No saved Japa count available.';
   q('[data-journey-reader]').textContent=reader.bookmark===true||reader.read===true||Object.values(reader.passages||{}).some(p=>p&&(p.bookmark===true||p.read===true))?'Your Sacred Reader has saved progress.':'No saved reader progress yet.';
   const now=Date.now(),week=state.sessions.filter(s=>now-Date.parse(s.at)>=0&&now-Date.parse(s.at)<=7*86400000);
   const today=week.filter(s=>new Date(s.at).toDateString()===new Date(now).toDateString());
   const daily=q('[data-journey-today]');
   if(daily)daily.textContent=`Today: ${today.length} self-reported sessions · ${today.reduce((n,s)=>n+s.minutes,0)} minutes. Day boundary uses this browser's local timezone (${Intl.DateTimeFormat().resolvedOptions().timeZone}).`;
   q('[data-journey-summary]').textContent=`${week.length} self-reported sessions · ${week.reduce((n,s)=>n+s.minutes,0)} minutes in the past seven elapsed days.`;
   const list=q('[data-journey-history]');list.replaceChildren();
   for(const s of [...state.sessions].reverse()){const li=document.createElement('li');li.textContent=`${new Date(s.at).toLocaleString()} — ${s.minutes} minutes (self-reported)`;list.append(li);}
   clearTimeout(dayTimer);const next=new Date(now);next.setHours(24,0,0,50);
   dayTimer=setTimeout(()=>{if(root.isConnected)summary();},next.getTime()-now);
  }
  const latest=()=>{
   try{return readJourney();}catch(_){status.textContent='Saved journey could not be read, changed elsewhere or has an unsupported format. Existing data and your draft have been kept.';return null;}
  };
  function save(value){
   try{if(!journey)throw new Error('Unavailable local record');const result=journey.write({...value,...normalize(value)});state=result.value;sessionOnly=!result.persisted;status.textContent=result.persisted?'Saved in this browser only.':'Storage unavailable. Changes remain for this visit only.';summary();return result;}
   catch(_){status.textContent='Saved journey changed or is unavailable. Existing saved data and your draft have been kept.';return null;}
  }
  const on=(s,e,f)=>q(s).addEventListener(e,f,{signal:controller.signal});
  // Confirm the raw record; write() rechecks.
  const eraseSlots={
   routine:{record:library,key:routineKey,opener:'[data-routine-library-remove]',fallback:'[data-routine-library]'},
   journal:{record:journey,key,opener:'[data-journal-clear]',fallback:'[data-journal]'}
  };
  const erasePanel=kind=>q('[data-journey-erase-panel="'+kind+'"]');
  for(const kind of Object.keys(eraseSlots)){const panel=erasePanel(kind);if(panel)panel.hidden=true;q(eraseSlots[kind].opener)?.setAttribute('aria-expanded','false');}
  const snapshotForErase=slot=>{
   if(!slot.record||slot.record.dirty)throw Error();
   const raw=localStorage.getItem(slot.key),value=slot.record.get();
   if(localStorage.getItem(slot.key)!==raw||slot.record.dirty)throw Error();
   return {raw,value};
  };
  function finishErase(kind,restoreFocus=true){
   const slot=eraseSlots[kind],panel=erasePanel(kind);if(!slot.pending)return;
   slot.pending=null;panel.hidden=true;
   const opener=q(slot.opener);opener.setAttribute('aria-expanded','false');
   if(restoreFocus)(opener.disabled?q(slot.fallback):opener).focus();
  }
  function askErase(kind,details){
   const slot=eraseSlots[kind],panel=erasePanel(kind);
   if(!panel){status.textContent='Reload before erasing saved data.';return;}
   if(slot.pending){panel.querySelector('[data-journey-erase-cancel]').focus();return;}
   try{const snapshot=snapshotForErase(slot);
    const target=details(snapshot.value);if(!target)return;
    finishErase(kind==='routine'?'journal':'routine',false);
    slot.pending={raw:snapshot.raw,...target};panel.hidden=false;q(slot.opener).setAttribute('aria-expanded','true');
    panel.querySelector('[data-journey-erase-cancel]').focus();
   }catch(_){status.textContent='Nothing was erased or removed. Saved data unavailable.';}
  }
  function verifiedErase(kind){
   const slot=eraseSlots[kind],pending=slot.pending;if(!pending||pending.stale)throw Error();
   const actual=snapshotForErase(slot);
   if(actual.raw!==pending.raw)throw Error();
   return {pending,value:actual.value};
  }
  function wireErase(kind,confirm){
   const panel=erasePanel(kind);if(!panel)return;
   const cancel=()=>{finishErase(kind);status.textContent='Cancelled. Nothing changed.';};
   panel.querySelector('[data-journey-erase-cancel]').addEventListener('click',cancel,{signal:controller.signal});
   panel.querySelector('[data-journey-erase-confirm]').addEventListener('click',()=>{
    if(!eraseSlots[kind].pending)return;
    try{confirm(verifiedErase(kind));}catch(_){status.textContent='Nothing was erased or removed. Data or draft changed.';}
    finally{finishErase(kind);}
   },{signal:controller.signal});
   panel.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();cancel();}},{signal:controller.signal});
  }

  const referencesList=q('[data-routine-references]'),referenceStatus=q('[data-routine-reference-status]');
  let source,sourcePromise,referenceRun=0,searchRun=0;
  const previousWorks=new Map(),previousRequests=new Map();
  const current=()=>root.isConnected&&!controller.signal.aborted;
  async function sources(){
   if(!sourcePromise)sourcePromise=window.abpSearch.load().then(service=>{source={service,works:new Map(service.compact.works.map(w=>[w[6],w]))};return source;}).catch(error=>{sourcePromise=undefined;throw error;});
   return sourcePromise;
  }
  function referenceLink(ref){
   if(ref.type==='passage'&&ref.id==='gita-2-47')return {title:'Bhagavad Gita 2.47',url:new URL('../reader/bhagavad-gita/chapter-2/#gita-2-47',location.href).href};
   if(ref.type!=='work')return null;
   const work=source?.works.get(ref.id),previous=previousWorks.get(ref.id);
   if(!work&&!previous)return null;
   const path=work?source.service.compact.places[work[5]][0].split('#')[0]+'#work-'+work[6]:previous[1];
   const url=new URL(path,source.service.base);
   if(!path.startsWith('categories/')||url.origin!==location.origin)return null;
   return {title:work?work[0]:previous[0],url:url.href};
  }
  async function loadPreviousReferences(refs){
   const ids=refs.filter(ref=>ref.type==='work'&&!source.works.has(ref.id)).map(ref=>ref.id);
   await Promise.all(ids.map(async id=>{
    const shard=id.slice(10,11).toLowerCase();
    if(!/^[0-9a-f]$/.test(shard))return;
    if(!previousRequests.has(shard)){
     previousRequests.set(shard,fetch(new URL('assets/legacy-work-refs/'+shard+'.json',source.service.base))
      .then(response=>response.ok?response.json():{}).catch(()=>{previousRequests.delete(shard);return {};}));
    }
    const row=(await previousRequests.get(shard))?.[id];
    if(Array.isArray(row)&&typeof row[0]==='string'&&typeof row[1]==='string'&&row[1].endsWith('#work-'+id)){
     previousWorks.set(id,row);
    }
   }));
  }
  async function renderReferences(focusToken){
   if(!referencesList)return;const run=++referenceRun;referencesList.replaceChildren();
   const restoreFocus=()=>{if(focusToken!==undefined&&document.activeElement===document.body){const target=[...referencesList.querySelectorAll('[data-reference-remove]')].find(button=>button.dataset.referenceRemove===focusToken);(target||q('[data-routine-passage-add]')).focus();}};
   const references=draftReferences;
   if(references.some(r=>r.type==='work')){try{await sources();await loadPreviousReferences(references);}catch(_){if(current()&&run===referenceRun){referenceStatus.textContent='Catalogue references are unavailable. Saved IDs have been kept; retry the search when online.';restoreFocus();}return;}}
   if(!current()||run!==referenceRun)return;
   for(const ref of draftReferences){
    const li=document.createElement('li'),found=referenceLink(ref),label=document.createElement('label'),check=document.createElement('input'),remove=document.createElement('button');
    check.type='checkbox';check.checked=ref.done===true;check.dataset.referenceDone=ref.type+':'+ref.id;label.append(check,' Completed: '+(found?.title||'Saved reference unavailable: '+ref.id));li.append(label);
    if(found){const link=document.createElement('a');link.href=found.url;link.textContent='Open '+found.title;link.className='abp-reading-link notranslate';link.setAttribute('translate','no');link.dataset.routineWorkId=ref.id;li.append(link);}
    remove.type='button';remove.textContent='Remove from draft';remove.setAttribute('aria-label','Remove reference: '+(found?.title||ref.id));remove.dataset.referenceRemove=ref.type+':'+ref.id;li.append(' ',remove);referencesList.append(li);
   }
   restoreFocus();
  }
  const setReferences=(rows,dirty,focusToken)=>{draftReferences=rows.map(r=>({...r}));referencesDirty=dirty;renderReferences(focusToken);};
  function addReference(ref){
   if(draftReferences.some(r=>r.type===ref.type&&r.id===ref.id)){referenceStatus.textContent='This reference is already in the draft.';return;}
   if(draftReferences.length>=10){referenceStatus.textContent='A routine can contain ten references. Remove one before adding another.';return;}
   setReferences([...draftReferences,{...ref,done:false}],true);referenceStatus.textContent='Reference added to this draft. Save the active routine or save as a new routine to keep it.';
  }
  if(referencesList){
   q('[data-routine-passage-add]').addEventListener('click',()=>addReference({type:'passage',id:'gita-2-47'}),{signal:controller.signal});
   referencesList.addEventListener('change',event=>{const token=event.target.dataset.referenceDone;if(!token)return;draftReferences=draftReferences.map(ref=>ref.type+':'+ref.id===token?{...ref,done:event.target.checked}:ref);referencesDirty=true;referenceStatus.textContent='Completion changed in this draft. Save the active routine to keep it.';},{signal:controller.signal});
   referencesList.addEventListener('click',event=>{const button=event.target.closest('[data-reference-remove]'),token=button?.dataset.referenceRemove;if(token){const index=draftReferences.findIndex(ref=>ref.type+':'+ref.id===token),rows=draftReferences.filter(ref=>ref.type+':'+ref.id!==token),next=rows[Math.min(index,rows.length-1)],focusToken=button===document.activeElement?(next?next.type+':'+next.id:null):undefined;setReferences(rows,true,focusToken);referenceStatus.textContent='Reference removed from this draft. Save to keep the change.';}},{signal:controller.signal});
   q('[data-routine-work-search]').addEventListener('click',async()=>{
    const query=q('[data-routine-work-query]').value.trim(),run=++searchRun,results=q('[data-routine-work-results]');results.replaceChildren();
    if(query.length<2){referenceStatus.textContent='Enter at least two characters to search existing works.';return;}
    referenceStatus.textContent='Searching the existing catalogue…';
    try{
     const {service}=await sources(),result=await service.search(query,{});if(!current()||run!==searchRun)return;
     for(const hit of result.hits.slice(0,8)){const work=service.compact.works[hit.index],li=document.createElement('li'),button=document.createElement('button');button.type='button';button.textContent='Add '+work[0];button.className='notranslate';button.setAttribute('translate','no');button.dataset.routineResultId=work[6];button.addEventListener('click',()=>addReference({type:'work',id:work[6]}),{signal:controller.signal});li.append(button);results.append(li);}
     referenceStatus.textContent=result.hits.length?`Showing ${Math.min(8,result.hits.length)} of ${result.hits.length} matching works. Choose a reference explicitly; search ranking is unchanged.`:'No matching works. Try another title, deity or the existing advanced search.';
    }catch(_){if(current()&&run===searchRun)referenceStatus.textContent='Catalogue search unavailable. Existing routine references have been kept. Retry when online.';}
   },{signal:controller.signal});
   renderReferences();
  }

  const start=()=>{q('[data-routine-start]').href=new URL('../reader/',location.href).href;};
  on('[data-routine-minutes]','change',start);start();
  function renderLibrary(selected=''){
   const select=q('[data-routine-library]');if(!select)return;
   select.replaceChildren(new Option('Choose a saved routine',''));
   for(const r of routines)select.append(new Option(`${r.name} — ${r.minutes} minutes`,r.id));
   select.value=routines.some(r=>r.id===selected)?selected:'';q('[data-routine-library-remove]').disabled=!select.value;
  }
  const latestLibrary=()=>{try{return readLibrary();}catch(_){status.textContent='Routine library could not be read or changed elsewhere. The previous saved copy and visit-only changes have been kept.';return null;}};
  function saveLibrary(rows,selected=''){
   try{
    if(!library)throw new Error('Unavailable local record');
    const result=library.write({...library.get(),routines:rows});routines=result.value.routines;
    status.textContent=result.persisted?'Routine library saved in this browser only. Journal notes are not included.':'Routine library storage unavailable. These routine changes remain for this visit only.';
    renderLibrary(selected);
    return true;
   }catch(_){status.textContent='Routine library changed or could not be saved. Existing data and this draft have been kept.';}
  }
  if(q('[data-routine-library]')){
   const applyRoutine=()=>{const r=routines.find(r=>r.id===q('[data-routine-library]').value);q('[data-routine-library-remove]').disabled=!r;if(r){q('[data-routine-name]').value=r.name;q('[data-routine-minutes]').value=r.minutes;setReferences(r.references||[],true);start();status.textContent='Routine selected for this draft. Journal notes have not been changed.';}};
   const requestedRoutine=new URLSearchParams(location.hash.slice(1)).get('routine');
   renderLibrary(requestedRoutine);
   if(requestedRoutine&&q('[data-routine-library]').value){applyRoutine();q('#saved-routine').scrollIntoView({block:'start'});}
   on('[data-routine-library]','change',()=>{finishErase('routine',false);applyRoutine();});
   let lastRoutineSave=null;
   on('[data-routine-library-save]','click',()=>{
    const rows=latestLibrary(),name=q('[data-routine-name]').value.trim().slice(0,120),minutes=Number(q('[data-routine-minutes]').value);if(!rows)return;
    if(!name){status.textContent='Enter a routine name before saving to the library.';return;}
    if(![5,10,20].includes(minutes))return;
    const draft={name,minutes,...(draftReferences.length?{references:draftReferences}:{})};
    const fingerprint=JSON.stringify(draft), now=performance.now();
    if(lastRoutineSave?.fingerprint===fingerprint&&now-lastRoutineSave.at<560&&rows.some(row=>row.id===lastRoutineSave.id))return;
    if(rows.length>=10){status.textContent='The routine library holds ten routines. Remove one before adding another.';return;}
    const id=globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random().toString(36).slice(2)}`;
    if(saveLibrary([...rows,{id,...draft}],id))lastRoutineSave={fingerprint,at:now,id};
   });
   on('[data-routine-library-remove]','click',()=>askErase('routine',value=>{
    const id=q('[data-routine-library]').value,selected=value.routines.find(row=>row.id===id);
    if(!selected){status.textContent='No selected saved routine. Nothing removed.';return null;}
    erasePanel('routine').querySelector('[data-journey-erase-description]').textContent='Remove only “'+selected.name+'” from the saved library? Your draft, active routine, journal and log stay.';
    return {id};
   }));
   wireErase('routine',({pending,value})=>{
    if(q('[data-routine-library]').value!==pending.id||!value.routines.some(row=>row.id===pending.id))throw Error();
    const result=library.write({...value,routines:value.routines.filter(row=>row.id!==pending.id)},{allowVisitOnly:false});
    if(!result.persisted){status.textContent='Saved routine could not be removed. Draft and data kept.';return;}
    routines=result.value.routines;renderLibrary();status.textContent='Saved routine removed. Other data and drafts kept.';
   });
  }
  on('[data-journey-save]','click',()=>{const current=latest();if(!current)return;const result=save({...current,name:q('[data-routine-name]').value,minutes:Number(q('[data-routine-minutes]').value),journal:q('[data-journal-consent]').checked?q('[data-journal]').value:'',...(referencesDirty?{references:draftReferences}:{})});if(result)setReferences(result.value.references||[],false);});
  const journalDraft=()=>({note:q('[data-journal]').value,consent:q('[data-journal-consent]').checked});
  on('[data-journal-clear]','click',()=>askErase('journal',value=>{
   if(!value.journal){status.textContent='No saved journal. Draft kept.';return null;}
   return {draft:journalDraft()};
  }));
  wireErase('journal',({pending,value})=>{
   const draft=journalDraft();if(draft.note!==pending.draft.note||draft.consent!==pending.draft.consent)throw Error();
   const result=journey.write({...value,journal:''},{allowVisitOnly:false});
   if(!result.persisted){status.textContent='Saved journal could not be erased. Draft and data kept.';return;}
   const keepDraft=draft.note!==value.journal;state=result.value;sessionOnly=false;summary();
   if(!keepDraft)q('[data-journal]').value='';
   q('[data-journal-consent]').checked=false;
   status.textContent=keepDraft?'Saved journal erased. Draft kept; consent unchecked.':'Saved journal erased. Other data kept.';
  });
  on('[data-session-record]','click',()=>{const current=latest(),minutes=Number(q('[data-routine-minutes]').value);if(current&&[5,10,20].includes(minutes))save({...current,sessions:[...current.sessions,{at:new Date().toISOString(),minutes,...(current.references?.length?{references:current.references.map(({type,id,done})=>({type,id,done:done===true}))}:{})}]});});
  if(q('[data-journey-load]'))on('[data-journey-load]','click',()=>{
   try{
    if(!journey||!library)throw new Error('Unavailable local records');
    // Validate both before replacing either draft, then explicitly accept saved copies.
    // get() intentionally refuses dirty conflicts; reload is the explicit discard action.
    const rawJourney=localStorage.getItem(key),rawLibrary=localStorage.getItem(routineKey);
    // Probe using each record's validator without mutating its current visit-only state.
    journey.check(rawJourney);library.check(rawLibrary);
    for(const kind of Object.keys(eraseSlots))finishErase(kind,false);state=journey.reload(rawJourney);routines=library.reload(rawLibrary).routines;sessionOnly=false;setReferences(state.references||[],false);
    q('[data-routine-name]').value=state.name;q('[data-routine-minutes]').value=state.minutes;q('[data-journal]').value=state.journal;q('[data-journal-consent]').checked=Boolean(state.journal);
    renderLibrary();start();summary();q('[data-journey-load]').hidden=true;status.textContent='Saved changes loaded. The previous draft has been replaced.';
   }catch(_){status.textContent='Saved changes could not be loaded. Your current draft has been kept.';}
  });
  if(q('[data-log-erase-confirm]')){
   on('[data-log-erase-consent]','change',()=>{q('[data-log-erase-confirm]').disabled=!q('[data-log-erase-consent]').checked;});
   on('[data-log-erase-confirm]','click',()=>{
    if(!q('[data-log-erase-consent]').checked)return;
    let current;
    try{current=latest();if(!current)return;}
    catch(_){status.textContent='Saved practice log could not be read. Existing saved data and your draft have been kept.';return;}
    const result=save({...current,sessions:[]});if(!result)return;const persisted=result.persisted;
    q('[data-log-erase-consent]').checked=false;q('[data-log-erase-confirm]').disabled=true;
    status.textContent=persisted?'Practice log erased. Saved notes, routines, Japa and Reader state were kept.':'Practice log cleared for this visit only. The saved copy could not be changed.';
    if(persisted){q('[data-log-erase]').open=false;q('[data-log-erase] summary').focus();}
   });
  }
  window.addEventListener('storage',event=>{
   if([key,routineKey,null].includes(event.key)){for(const slot of Object.values(eraseSlots))if(slot.pending&&(event.key===slot.key||event.key===null))slot.pending.stale=true;if(event.key===key||event.key===null)journey?.changed();if(event.key===routineKey||event.key===null)library?.changed();status.textContent='Journey changed in another tab. Reload to load it; your current draft has been kept. Or choose Load saved changes to replace this draft.';if(q('[data-journey-load]'))q('[data-journey-load]').hidden=false;}
   if(['abp-japa-state-v1','hdc-reader-v1',null].includes(event.key))summary();
  },{signal:controller.signal});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&root.isConnected)summary();},{signal:controller.signal});
  summary();
  q('[data-routine-work-search]').disabled=false;
  root.dataset.journeyReady='true';
 }
 window.addEventListener('pagehide',()=>cleanup());window.addEventListener('pageshow',init);
 if(window.document$?.subscribe){
  let initialized=false;
  window.document$.subscribe(()=>{initialized=true;init();});
  if(!initialized&&document.readyState!=='loading')init();
 }else if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
 document.dispatchEvent(new Event('hdc-routines-module-ready'));
})();
