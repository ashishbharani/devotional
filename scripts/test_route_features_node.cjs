const vm=require('node:vm'),assert=require('node:assert/strict'),zlib=require('node:zlib'),fs=require('node:fs');
const src=fs.readFileSync('docs/javascripts/abp-route-features.js','utf8');
const names=['abp-ask-library.js','abp-directory.js','abp-gita-picker.js','abp-japa.js','abp-daily.js'],sels=['[data-ask-library]','.abp-directory','[data-gita-picker]','#abp-japa','.hdc-daily'];
function fixture({material=true,direct=-1,initial=-1}={}){
 const logs=[],scripts=[],roots=new Map(),listeners={},wlisteners={},subs=[]; let current;
 class Node {constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.dataset={};this.events={};this.attrs={}} setAttribute(a,b){this.attrs[a]=b} append(...xs){for(const x of xs){this.children.push(x);if(typeof x==='object')x.parentNode=this}} addEventListener(e,fn){this.events[e]=fn} remove(){if(this.parentNode){this.parentNode.children=this.parentNode.children.filter(x=>x!==this);this.parentNode=null}const i=scripts.indexOf(this);if(i>=0)scripts.splice(i,1)} querySelector(s){return this.children.find(x=>typeof x==='object'&&s==='[data-route-feature-error]'&&'routeFeatureError'in x.dataset)||null}}
 const rootFor=i=>{if(!roots.has(i))roots.set(i,new Node('section'));return roots.get(i)};
 current=initial<0?undefined:rootFor(initial);let currentIdx=initial;
 const doc={readyState:'loading',currentScript:{src:'https://example.invalid/devotional/javascripts/abp-route-features.js'},get scripts(){return scripts},querySelector:s=>s===sels[currentIdx]?current:null,createElement:t=>new Node(t),addEventListener:(e,fn)=>{(listeners[e]??=[]).push(fn)},head:{append:s=>{scripts.push(s);logs.push(s.src)}}};
 const win={addEventListener:(e,fn)=>{(wlisteners[e]??=[]).push(fn)}};if(material)win.document$={subscribe:fn=>subs.push(fn)};
 vm.runInNewContext(src,{document:doc,window:win,URL,WeakSet});
 const event=(type,target)=>{for(const fn of listeners[type]||[])fn({type,target})};
 const emit=()=>subs.forEach(fn=>fn(doc));
 const route=(i,newRoot=false)=>{currentIdx=i;if(i<0)current=undefined;else{if(newRoot)roots.delete(i);current=rootFor(i)}emit();return current};
 const dm=()=>{doc.readyState='interactive';emit();event('DOMContentLoaded',doc)};
 const directNode=direct<0?null:new Node('script');if(directNode){directNode.src=new URL(names[direct],doc.currentScript.src).href;scripts.push(directNode)}
 return {logs,scripts,roots,doc,event,emit,route,dm,directNode,pageshow:()=>wlisteners.pageshow?.forEach(fn=>fn()),get current(){return current}}
}
let f=fixture();f.dm();assert.equal(f.logs.length,0);f.route(0);assert.equal(f.logs.length,1);f.route(-1);f.route(0);assert.equal(f.logs.length,1);f.event('load',f.scripts[0]);f.route(0,true);assert.equal(f.logs.length,1);f.pageshow();assert.equal(f.logs.length,1);console.log('PASS 1 unrelated/rapid/out/in/loaded repeat/pageshow');
f=fixture({direct:1,initial:1});f.event('load',f.directNode);f.dm();assert.equal(f.logs.length,0);f.route(-1);f.route(1,true);assert.equal(f.logs.length,0);f.route(0);assert.equal(f.logs.length,1);console.log('PASS 2 direct parser feature preserved/no duplicate');
f=fixture({direct:2,initial:2});f.event('error',f.directNode);f.dm();assert.equal(f.logs.length,0);let notice=f.current.querySelector('[data-route-feature-error]');assert.ok(notice);notice.children.find(n=>n.tagName==='BUTTON').events.click();assert.equal(f.logs.length,1);f.event('load',f.scripts.at(-1));assert.equal(f.current.querySelector('[data-route-feature-error]'),null);console.log('PASS 3 direct network failure retry/notice clear');
f=fixture();f.dm();let old=f.route(1);f.route(-1);f.event('error',f.scripts[0]);assert.equal(old.querySelector('[data-route-feature-error]'),null);f.route(1);assert.equal(f.logs.length,2);f.event('error',f.scripts[0]);assert.ok(old.querySelector('[data-route-feature-error]'));f.emit();assert.equal(f.logs.length,2);f.route(-1);f.route(1,true);assert.equal(f.logs.length,3);f.event('load',f.scripts[0]);assert.equal(f.current.querySelector('[data-route-feature-error]'),null);console.log('PASS 4 late failure after nav, retry route no loop');
f=fixture({material:false,initial:0});f.dm();assert.equal(f.logs.length,1);f.pageshow();assert.equal(f.logs.length,1);f.event('load',f.scripts[0]);f.pageshow();assert.equal(f.logs.length,1);console.log('PASS 5 absent Material fallback');
f=fixture();f.dm();f.route(1);let old2=f.current;f.event('error',f.scripts[0]);assert.ok(old2.querySelector('[data-route-feature-error]'));f.route(-1);f.route(1,true);f.event('load',f.scripts[0]);f.roots.set(1,old2);f.route(1);assert.equal(old2.querySelector('[data-route-feature-error]'),null);console.log('PASS 6 cached notice cleanup');
for(const i of [3,4]){
  f=fixture();f.dm();assert.equal(f.logs.length,0);const root=f.route(i);assert.equal(f.logs.length,1);assert.ok(f.logs[0].endsWith('/'+names[i]));f.emit();f.pageshow();assert.equal(f.logs.length,1);f.route(-1);f.event('load',f.scripts[0]);f.route(i,true);assert.equal(f.logs.length,1);
  f=fixture({direct:i,initial:i});f.dm();assert.equal(f.logs.length,0);f.route(-1);f.route(i,true);assert.equal(f.logs.length,0);
  f=fixture({direct:i,initial:i});f.event('error',f.directNode);f.dm();const notice=f.current.querySelector('[data-route-feature-error]');assert.ok(notice);notice.children.find(n=>n.tagName==='BUTTON').events.click();assert.equal(f.logs.length,1);f.event('load',f.scripts.at(-1));assert.equal(f.current.querySelector('[data-route-feature-error]'),null);
  console.log('PASS optional practice loader',names[i],'cold/first-entry/revisit/parser-direct/failure-recovery');
}
console.log('loader bytes',Buffer.byteLength(src),'gzip',zlib.gzipSync(src,{mtime:0}).length,'sha',require('node:crypto').createHash('sha256').update(src).digest('hex'));
