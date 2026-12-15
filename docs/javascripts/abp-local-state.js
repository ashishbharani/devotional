/* Preview-only JSON records: preserve unknown data and refuse stale/future overwrites. */
(() => {
 'use strict';
 if(globalThis.hdcLocalState)return;
 const records=new Map(),copy=value=>JSON.parse(JSON.stringify(value));
 const failure=code=>Object.assign(new Error('Local record '+code),{code});
 function create({key,defaults,validate}){
  if(records.has(key))return records.get(key);
  const valid=value=>{if(!value||typeof value!=='object'||Array.isArray(value)||!validate(value))throw failure('unsupported');return value;};
  valid(defaults);
  let memory=copy(defaults),seen,loaded=false,dirty=false,conflicted=false;
  function raw(){try{return globalThis.localStorage.getItem(key);}catch(_){throw failure('unavailable');}}
  function decode(text){
   if(text===null)return copy(defaults);
   let value;try{value=JSON.parse(text);}catch(_){throw failure('unsupported');}
   valid(value);return {...copy(defaults),...value};
  }
  // Explicit multi-record loads may supply a snapshot already read/validated.
  // Avoid a second storage read failing after another draft was already replaced.
  function reload(text=raw()){const value=decode(text);memory=copy(value);seen=text;loaded=true;dirty=false;conflicted=false;return copy(memory);}
  function get(){
   if(dirty){
    if(conflicted)throw failure('conflict');
    // Comparing raw snapshots also covers changes made without a storage event.
    let text;try{text=raw();}catch(_){return copy(memory);}
    if(text!==seen){conflicted=true;throw failure('conflict');}
    return copy(memory);
   }
   return reload();
  }
  function write(value,{allowVisitOnly=true}={}){
   valid(value);const next=copy(value);
   if(!loaded)get();
   if(conflicted)throw failure('conflict');
   let text;
   const unsaved=reason=>{if(allowVisitOnly){memory=next;dirty=true;}return {persisted:false,reason,value:copy(memory)};};
   try{text=raw();}catch(_){return unsaved('unavailable');}
   if(text!==seen){conflicted=true;throw failure('conflict');}
   try{const serialized=JSON.stringify(next);globalThis.localStorage.setItem(key,serialized);memory=next;seen=serialized;dirty=false;return {persisted:true,value:copy(memory)};}
   catch(_){return unsaved('blocked');}
  }
  const record=Object.freeze({get,reload,write,check:decode,snapshot:()=>copy(memory),changed:()=>{if(dirty)conflicted=true;},get dirty(){return dirty;},get conflicted(){return conflicted;}});
  records.set(key,record);return record;
 }
 globalThis.addEventListener?.('storage',event=>{
  if(event.key===null)for(const record of records.values())record.changed();
  else records.get(event.key)?.changed();
 });
 const optional=(value,key,test)=>!Object.hasOwn(value,key)||test(value[key]);
 const passageState=value=>value&&typeof value==='object'&&!Array.isArray(value)&&!Object.hasOwn(value,'schema')&&optional(value,'bookmark',v=>typeof v==='boolean')&&optional(value,'read',v=>typeof v==='boolean');
 const createReader=()=>create({key:'hdc-reader-v1',defaults:{bookmark:false,read:false,size:1,spacing:1.8},validate:value=>!Object.hasOwn(value,'schema')&&optional(value,'bookmark',v=>typeof v==='boolean')&&optional(value,'read',v=>typeof v==='boolean')&&optional(value,'size',v=>[1,1.25,1.5].includes(v))&&optional(value,'spacing',v=>[1.8,2.2].includes(v))&&optional(value,'lastPassage',v=>typeof v==='string'&&/^[-a-z0-9]{1,80}$/.test(v))&&optional(value,'history',v=>Array.isArray(v)&&v.length<=50&&v.every(row=>row&&typeof row.id==='string'&&/^[-a-z0-9]{1,80}$/.test(row.id)&&typeof row.at==='string'&&Number.isFinite(Date.parse(row.at))&&new Date(row.at).toISOString()===row.at))&&optional(value,'passages',v=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.entries(v).every(([id,entry])=>/^[-a-z0-9]{1,80}$/.test(id)&&passageState(entry)))});
 // Retain the old marker, but never let it override an explicit Reader choice.
 // Validate the existing record and check it has not changed before importing.
 function readReaderWithLegacyBookmark(path) {
  const profile=createReader();
  if(profile.dirty)return profile.get();
  const previous=localStorage.getItem('hdc-reader-v1');
  const value=profile.get();
  if(localStorage.getItem('dhc-preview-saved-verse')!=='bhagavad-gita-2.47'||
     (previous!==null&&Object.hasOwn(JSON.parse(previous),'bookmark'))||
     localStorage.getItem('hdc-reader-v1')!==previous)return value;
  return profile.write({...value,bookmark:true,
   ...(value.lastPassage?{}:{lastPassage:'gita-2-47',lastReadingPath:path})}).value;
 }
 globalThis.hdcLocalState=Object.freeze({create,createReader,readReaderWithLegacyBookmark});
})();
