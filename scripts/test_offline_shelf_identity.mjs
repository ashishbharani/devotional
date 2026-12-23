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
