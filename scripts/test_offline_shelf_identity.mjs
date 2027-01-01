// Execute the real edited controller with scoped DOM/cache stubs, test old and new markup.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const script=fs.readFileSync(path.join(root,'docs/javascripts/hdc-offline-shelf.js'),'utf8');
const base='https://example.test/devotional/';
const asset=n=>base+'assets/reader-offline/bhagavad-gita-chapter-'+n+'.txt';
const payload=new TextEncoder().encode('Exact chapter text fixture');
const digest=Array.from(new Uint8Array(await webcrypto.subtle.digest('SHA-256',payload)),b=>b.toString(16).padStart(2,'0')).join('');
function fixture(chapter, legacyHref, badDigest=false) {
 const calls=[], stored=new Map();
 const save={dataset:{size:String(payload.length),sha256:badDigest?'0'.repeat(64):digest},hidden:true,
   addEventListener(n,fn){if(n==='click')this.click=fn}};
 if(chapter!==undefined)save.dataset.offlineChapter=chapter;
 const status={textContent:''};
 const legacy=legacyHref?{href:legacyHref,removed:false,remove(){this.removed=true;}}:null;
 const area={querySelector(s){return s==='[data-save-offline]'?save:s==='[data-offline-save-status]'?status:s==='a[download]'?legacy:null;},
   hasAttribute(){return false;}};
 const context=vm.createContext({URL,Response,AbortController,Uint8Array,crypto:webcrypto,
   document:{currentScript:{src:base+'javascripts/hdc-offline-shelf.js'},readyState:'complete',querySelector:()=>area,addEventListener(n,fn){if(n==='DOMContentLoaded')fn()}},
   window:{addEventListener(){}},
   fetch:async(url,opts)=>{calls.push({url,opts});return new Response(payload);},
   caches:{match:async u=>stored.get(u),open:async()=>({put:async(u,r)=>stored.set(u,r)})}});
 vm.runInContext(script,context);
 return {save,status,legacy,calls,stored};
}
for(const n of [1,18]){
 const f=fixture(String(n)); assert.equal(f.save.hidden,false);
 assert.equal(f.calls.length,0); await f.save.click();
 assert.equal(f.calls.length,1); assert.equal(f.calls[0].url,asset(n)); assert.equal(f.calls[0].opts.redirect,'error');
 assert.equal(f.stored.get(asset(n)).headers.get('X-DHC-SHA256'),digest);
 assert.match(f.status.textContent,/saved on your Offline Shelf/);
 await f.save.click(); assert.equal(f.calls.length,1);
}
{
 const f=fixture(undefined,asset(6)); assert.equal(f.legacy.removed,true); assert.equal(f.save.dataset.offlineChapter,'6');
 await f.save.click(); assert.equal(f.calls[0].url,asset(6));
}
for(const bad of ['0','19','01','1e0','https://elsewhere.test','1/../../','']){
 const f=fixture(bad); assert.equal(f.save.hidden,true); assert.equal(f.calls.length,0);
}
{
 const f=fixture(undefined,'https://elsewhere.test/chapter.txt'); assert.equal(f.save.hidden,true);
 assert.equal(f.calls.length,0);
}
{
 const f=fixture('2',null,true); await f.save.click();
 assert.equal(f.stored.size,0); assert.match(f.status.textContent,/could not be saved/);
}
console.log('PASS actual offline controller: exact 1/18, legacy 6 removal/compatibility, seven bad IDs and external legacy refused, integrity rejection and cache reuse');

// Focus restoration on real background-refresh branches. The scoped DOM
// fixture drops focus when its focused node is hidden/removed, just as the
// browser does. Native keyboard verification remains in the browser suite.
async function shelfFixture(controller) {
 const stored = new Map([1,2].map(n => [asset(n),payload]));
 let unavailable = false;
 const document = {activeElement:null};
 const focusEvents = {};
 function node(name, children=[]) {
   const item = {
     name, dataset:{}, children, events:{}, textContent:'',
     contains(other){return this===other || this.children.some(child => child.contains?.(other));},
     focus(){document.activeElement=this;},
     append(...items){this.children.push(...items.filter(i=>typeof i==='object'));},
     replaceChildren(...items){
       if(this.contains(document.activeElement) && document.activeElement!==this) document.activeElement=document.body;
       this.children=items;
     },
     querySelector(selector){
       const match=selector.match(/data-offline-action="([^"]+)"\]\[data-offline-chapter="(\d+)"/);
       if(!match) return null;
       const search=n=>n.dataset?.offlineAction===match[1] && n.dataset?.offlineChapter===match[2]
         ? n : n.children?.map(search).find(Boolean);
       return search(this)||null;
     },
     closest(){return this.dataset.offlineChapter?this:null;},
     setAttribute(){},
     addEventListener(type, fn){this.events[type]=fn;},
   };
   let hidden=false;
   Object.defineProperty(item,'hidden',{
     get(){return hidden;},
     set(value){hidden=value;if(value&&this.contains(document.activeElement))document.activeElement=document.body;}
   });
   return item;
 }
 document.body=node('body');
 document.activeElement=document.body;
 const list=node('list'), inventory=node('inventory'), status=node('status');
 const consent=node('consent'), clearButton=node('clearButton'), clear=node('clear',[consent,clearButton]);
 const title=node('reading title'), close=node('close'), text=node('text'), reading=node('reading',[title,close,text]);
 const heading=node('shelf heading'), outside=node('outside');
 reading.hidden=true;
 const selectors={
   '[data-offline-items]':list,'[data-offline-inventory]':inventory,'[data-offline-action]':status,
   '[data-offline-clear]':clear,'[data-offline-consent]':consent,'[data-offline-clear-confirm]':clearButton,
   '[data-offline-reading]':reading,'[data-offline-reading-title]':title,'[data-offline-text]':text,
   '#offline-shelf-items':heading,'[data-offline-close]':close
 };
 const area=node('shelf',Object.values(selectors));
 area.querySelector=s=>selectors[s]||null;
 area.hasAttribute=s=>s==='data-offline-shelf';
 Object.assign(document,{
   currentScript:{src:base+'javascripts/hdc-offline-shelf.js'},
   querySelector:()=>area, createElement:tag=>node(tag),
   addEventListener(event, fn){if(event==='DOMContentLoaded')fn();}
 });
 const cache={
   async keys(){return [...stored.keys()].map(url=>({url}));},
   async match(url){return stored.has(typeof url==='string'?url:url.url)
      ? new Response(stored.get(typeof url==='string'?url:url.url),{headers:{'X-DHC-SHA256':digest}}) : undefined;}
 };
 const ctx=vm.createContext({URL,Response,AbortController,Uint8Array,TextDecoder,crypto:webcrypto,document,
   window:{addEventListener(event,fn){if(event==='focus')focusEvents[event]=fn;}},
   caches:{async open(){if(unavailable)throw Error('storage fixture unavailable');return cache;}}});
 vm.runInContext(controller,ctx);
 await focusEvents.focus();
 const button=(number,action='open')=>list.querySelector('[data-offline-action="'+action+'"][data-offline-chapter="'+number+'"]');
 const show=async number=>{await list.events.click({target:button(number)});assert.equal(reading.hidden,false);assert.equal(document.activeElement,title);};
 return {document,list,inventory,clear,consent,title,close,reading,text,heading,outside,button,show,
   refresh:()=>focusEvents.focus(),remove:n=>stored.delete(asset(n)),fail:()=>{unavailable=true;}};
}
async function verifyBackgroundFocus(controller, expectedFix) {
 for(const target of ['title','close','outside']) {
   const f=await shelfFixture(controller);
   await f.show(1);
   f[target].focus();f.remove(1);await f.refresh();
   assert.equal(f.reading.hidden,true);assert.equal(f.text.textContent,'');
   assert.match(f.inventory.textContent,/1 chapter stored/);
   assert.equal(f.document.activeElement,target==='outside'?f.outside:expectedFix?f.heading:f.document.body);
 }
 {
   const f=await shelfFixture(controller);f.consent.focus();f.remove(1);f.remove(2);await f.refresh();
   assert.equal(f.clear.hidden,true);assert.equal(f.document.activeElement,expectedFix?f.heading:f.document.body);
 }
 for(const target of ['title','list button','consent','outside']) {
   const f=await shelfFixture(controller);
   if(target==='title')await f.show(1);
   else (target==='list button'?f.button(1):f[target]).focus();
   f.fail();await f.refresh();
   assert.equal(f.reading.hidden,true);assert.equal(f.clear.hidden,true);
   assert.equal(f.inventory.textContent,'Browser storage is unavailable.');
   assert.equal(f.document.activeElement,target==='outside'?f.outside:expectedFix?f.heading:f.document.body);
 }
 {
   const f=await shelfFixture(controller);const active=f.button(2);active.focus();
   await f.refresh();assert.equal(f.document.activeElement,active);
   f.remove(1);await f.refresh();assert.equal(f.document.activeElement,f.button(2));
 }
}
await verifyBackgroundFocus(script,true);
console.log('PASS 9 isolated real-controller refresh scenarios: stale selection, storage failure, clear removal, no focus theft and existing list focus preserved');
