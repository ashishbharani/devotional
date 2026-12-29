import assert from "node:assert/strict";
import vm from "node:vm";
import {readFile} from "node:fs/promises";
const source=await readFile(new URL("../docs/javascripts/hdc-private-notes.js",import.meta.url),"utf8");
const date="2026-12-29T00:00:00.000Z";
const prefix="dhc-private-passage-v1:synthetic-book:";
class Element {
 constructor(tag="div"){this.tag=tag;this.dataset={};this.children=[];this.listeners={};this.attrs={};this.disabled=false;this.hidden=false;this.value="";this.textContent="";this.readOnly=false;}
 addEventListener(name,fn){(this.listeners[name]??=[]).push(fn);}
 fire(name){for(const fn of this.listeners[name]||[])fn({target:this,preventDefault(){}});}
 append(...items){this.children.push(...items);if(this.tag==="select"&&!this.value&&items[0]?.value)this.value=items[0].value;}
 replaceChildren(...items){this.children=[...items];}
 setAttribute(key,value){this.attrs[key]=value;}
 focus(){this.focused=true;}
}
function harness(initial){
 const map=new Map(initial),reads=[],writes=[],downloads=[],revoked=[],urlMap=new Map();let sequence=0,changeOnRead=null,blocked=false;
 const localStorage={
  get length(){if(blocked)throw Error("storage blocked");return map.size;},
  key(index){if(blocked)throw Error("storage blocked");return [...map.keys()][index]??null;},
  getItem(key){reads.push(key);if(blocked)throw Error("storage blocked");if(changeOnRead)changeOnRead(key,map);return map.has(key)?map.get(key):null;},
  setItem(key,value){if(blocked)throw Error("storage blocked");writes.push({key,value});map.set(key,value);},
  removeItem(key){if(blocked)throw Error("storage blocked");writes.push({key,remove:true});map.delete(key);}
 };
 function root(desk,names){
  const r=new Element();r.dataset.localDesk=desk;const fields=Object.fromEntries(names.map(name=>[name,new Element(name==="picker"?"select":"div")]));
  r.querySelector=selector=>fields[/data-local-([^\]]+)/.exec(selector)?.[1]]??null;
  return {r,fields};
 }
 const a=root("annotation",["form","picker","text","delete","jump","status","save","export-book"]);
 const j=root("journal",["form","text","entries","cancel","status","save","export"]);
 const verses=["p-1","p-2"].map(id=>({id,querySelector:()=>({textContent:"Synthetic "+id})}));
 a.r.closest=()=>({dataset:{readerBook:"synthetic-book"},querySelectorAll:()=>verses});
 const doc={querySelectorAll:()=>[a.r,j.r],createElement(tag){
  const e=new Element(tag);if(tag==="a")e.click=()=>downloads.push({name:e.download,blob:urlMap.get(e.href)});return e;
 }};
 const ctx=vm.createContext({document:doc,location:{hash:""},localStorage,Blob,URL:{createObjectURL(blob){const url="blob:synthetic-"+(++sequence);urlMap.set(url,blob);return url;},revokeObjectURL(url){revoked.push(url);urlMap.delete(url);}},setTimeout(fn){fn();},console,crypto:{randomUUID:()=>"synthetic-id"},window:{confirm:()=>true},fetch(){throw Error("unexpected network");}});
 vm.runInContext(source,ctx,{filename:"hdc-private-notes.js"});
 return {a:a.fields,j:j.fields,map,reads,writes,downloads,revoked,setReadHook(fn){changeOnRead=fn;},setBlocked(v){blocked=v;}};
}
const note=(text,extra={})=>JSON.stringify({text,updated:date,...extra});
const initial=[
 [prefix+"p-1",note("saved one",{extension:{future:true}})],
 [prefix+"p-88",note("saved other chapter")],
 [prefix+"unreadable","{not json"],
 ["dhc-private-passage-v1:other-book:p-1",note("other book must stay out")],
 ["unrelated-origin-key","unrelated secret must stay out"],
 ["dhc-private-journal-v1",JSON.stringify([{id:"j-1",text:"journal entry",updated:date,extension:{keep:"yes"}}])]
];
const h=harness(initial);
assert.equal(h.downloads.length,0,"no implicit export");
const initialWrites=h.writes.length;
h.a.text.value="unsaved draft must stay out";h.reads.length=0;h.a["export-book"].fire("click");
assert.equal(h.downloads.length,1);assert.equal(h.downloads[0].name,"private-passage-notes-synthetic-book.json");
const book=JSON.parse(await h.downloads[0].blob.text());
assert.deepEqual(book,{version:1,book:"synthetic-book",records:[
 {passageId:"p-1",note:{text:"saved one",updated:date,extension:{future:true}}},
 {passageId:"p-88",note:{text:"saved other chapter",updated:date}},
 {passageId:"unreadable",unreadable:true,raw:"{not json"}
]});
assert(h.reads.every(key=>key.startsWith(prefix)),"no other store's values read during export");
assert.equal(h.writes.length,initialWrites);assert.equal(h.a.text.value,"unsaved draft must stay out");assert.equal(h.revoked.length,1);
h.a.text.value="edited passage";h.a.form.fire("submit");
assert.equal(JSON.parse(h.map.get(prefix+"p-1")).text,"edited passage");
assert.deepEqual(JSON.parse(h.map.get(prefix+"p-1")).extension,{future:true});
const stale=note("another tab content",{extension:{new:true}});h.map.set(prefix+"p-1",stale);
const writes=h.writes.length;h.a.text.value="unsaved stale";h.a.form.fire("submit");h.a.delete.fire("click");
assert.equal(h.map.get(prefix+"p-1"),stale);assert.equal(h.writes.length,writes);assert.equal(h.a.text.value,"unsaved stale");assert.match(h.a.status.textContent,/another tab/);
const before=h.downloads.length;let readCount=0;h.setReadHook((key,map)=>{if(key===prefix+"p-1"&&++readCount===2)map.set(key,note("changed during export"));});
h.a["export-book"].fire("click");h.setReadHook(null);
assert.equal(h.downloads.length,before,"unstable book snapshot not exported");assert.match(h.a.status.textContent,/could not export/);assert.equal(h.writes.length,writes);
h.setBlocked(true);h.a["export-book"].fire("click");h.setBlocked(false);assert.equal(h.downloads.length,before);assert.match(h.a.status.textContent,/could not export/);
const noNotes=harness([]);noNotes.a["export-book"].fire("click");assert.equal(noNotes.downloads.length,0);assert.match(noNotes.a.status.textContent,/No saved notes/);
const journal=h.j.entries.children[0];journal.children[2].children[0].fire("click");h.j.text.value="edited journal";h.j.form.fire("submit");
const current=JSON.parse(h.map.get("dhc-private-journal-v1"));assert.equal(current[0].text,"edited journal");assert.deepEqual(current[0].extension,{keep:"yes"});
h.j.export.fire("click");let d=h.downloads.at(-1);assert.equal(d.name,"private-prayer-journal.json");assert.deepEqual(JSON.parse(await d.blob.text()),{version:1,entries:current});
const newer=[{id:"j-1",text:"other tab journal",updated:date,extension:{remote:true}}];h.map.set("dhc-private-journal-v1",JSON.stringify(newer));
const exportCount=h.downloads.length,writeCount=h.writes.length;h.j.export.fire("click");assert.equal(h.downloads.length,exportCount);assert.match(h.j.status.textContent,/another tab/);
h.j.entries.children[0].children[2].children[0].fire("click");h.j.text.value="unsaved stale journal";h.j.form.fire("submit");assert.equal(h.j.text.value,"unsaved stale journal");assert.equal(h.writes.length,writeCount);assert.match(h.j.status.textContent,/another tab/);
h.j.entries.children[0].children[2].children[1].fire("click");assert.equal(h.writes.length,writeCount);assert.deepEqual(JSON.parse(h.map.get("dhc-private-journal-v1")),newer);
console.log("PASS synthetic private notes: explicit book-local export, unknown-field preservation, raw unreadable recovery, stable snapshots, stale-tab save/delete/export, no unrelated reads, no writes during export, no network");
