'use strict';
// Deterministic exact picker lifecycle test; real Material/browser test remains mandatory.
const assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm');
const source=fs.readFileSync('docs/javascripts/abp-gita-picker.js','utf8');
const markup=fs.readFileSync('hooks/royal_home.py','utf8');
assert(markup.includes('data-gita-book="{prefix}reader/bhagavad-gita/"'));
assert(markup.includes('<button type="button" data-gita-open disabled>Choose a verse</button>'));
assert(markup.includes('<a data-gita-link href="{prefix}reader/bhagavad-gita/">Read the Bhagavad Gita</a>'));
class FixtureOption {constructor(label,value){this.label=label;this.value=value}}
const flush=async()=>{for(let i=0;i<12;i++)await Promise.resolve()};
function fixture({home=false,restore=null}={}){
  const subscribers=[], events={}; let current=null, fetches=[], focus=0, fail=false, held=null;
  const stored=new Map();
  if(restore)stored.set('hdcGitaPickerV1',JSON.stringify({path:'/devotional/',id:restore,at:Date.now()}));
  const storage={getItem:k=>stored.get(k)??null,setItem:(k,v)=>stored.set(k,v)};
  const book={chapters:[
    {number:1,passages:[{id:'gita-1-1',label:'1.1',text:'Synthetic one'}]},
    {number:2,passages:[{id:'gita-2-47',label:'2.47',text:'Synthetic two'}]}
  ]};
  const make=({legacy=false}={})=>{
    const els={};
    for(const name of ['open','chapter','verse','status','link','controls','text','prev','next','play','stop']){
      els[name]={
        disabled:name==='open'?!legacy:name==='stop',hidden:name==='controls',
        value:'',textContent:'',_href:name==='link'?'https://example.test/devotional/reader/bhagavad-gita/':'',
        options:[],events:{},
        get href(){return this._href},set href(v){this._href=String(v)},
        addEventListener(event,fn,opts={}){(this.events[event]??=[]).push({fn,signal:opts.signal})},
        dispatch(event){for(const item of this.events[event]??[])if(!item.signal?.aborted)item.fn()},
        click(){if(this.disabled||this.hidden)return false;this.dispatch('click');return true},
        replaceChildren(...items){this.options=items;this.value=items[0]?.value??''},
        focus(){focus++}
      };
    }
    return {els,dataset:legacy?{}:{gitaBook:home?'reader/bhagavad-gita/':'../reader/bhagavad-gita/'},
      querySelector(sel){return els[sel.match(/data-gita-(.*?)\]/)[1]]}};
  };
  const window={addEventListener(e,fn){(events[e]??=[]).push(fn)},
    document$:{subscribe(fn){subscribers.push(fn);fn()}},speechSynthesis:null};
  const document={querySelector(){return current},readyState:'complete',
    baseURI:home?'https://example.test/devotional/':'https://example.test/devotional/tools/',addEventListener(){}};
  vm.runInNewContext(source,{window,document,AbortController,URL,Option:FixtureOption,
    sessionStorage:storage,localStorage:{getItem(){return null}},
    history:{state:null,replaceState(v){this.state=v}},location:{pathname:home?'/devotional/':'/devotional/tools/'},
    fetch:async(url,opt)=>{fetches.push(String(url));if(held){const p=held;held=null;await p}
      if(opt.signal.aborted)throw Error('aborted');return{ok:!fail,json:async()=>book}}});
  return {make,insert(root){current=root},emit(){for(const fn of subscribers)fn()},
    event(name,persisted){for(const fn of events[name]??[])fn({persisted})},
    get fetches(){return fetches},get focus(){return focus},setFail(v){fail=v},
    holdFetch(){let release;held=new Promise(r=>release=r);return release}};
}
(async()=>{
  const f=fixture(),first=f.make();
  f.insert(first);
  assert.equal(first.els.open.click(),false,'no enabled action before document$ init');
  f.emit();assert('gitaReady' in first.dataset&&!first.els.open.disabled);
  first.els.open.click();await flush();
  assert.equal(first.els.chapter.options.length,2);assert.equal(first.els.controls.hidden,false);
  assert.equal(f.focus,1,'explicit native click focuses chapter');
  first.els.chapter.value='2';first.els.chapter.dispatch('change');
  assert.equal(first.els.verse.value,'gita-2-47');
  assert.match(first.els.link.href,/#gita-2-47$/);
  f.insert(null);f.emit();assert(!('gitaReady' in first.dataset)&&first.els.open.disabled);
  const back=f.make();f.insert(back);
  assert.equal(back.els.open.click(),false,'fresh Back root cannot silently lose an enabled click');
  f.emit();assert('gitaReady' in back.dataset&&!back.els.open.disabled);back.els.open.click();await flush();
  assert.equal(back.els.chapter.options.length,2);assert.equal(f.fetches.length,2);
  back.els.chapter.value='2';back.els.chapter.dispatch('change');f.insert(null);f.emit();
  f.insert(back);f.emit();await flush();
  assert.equal(back.els.verse.value,'gita-2-47');assert.match(back.els.link.href,/#gita-2-47$/);
  assert.equal(f.fetches.length,3,'cached expanded root rehydrates once');
  assert(f.fetches.every(url=>url==='https://example.test/devotional/assets/reader-books/bhagavad-gita.json'));
  const focus=f.focus;f.event('pagehide',true);f.event('pageshow',true);await flush();
  assert.equal(f.fetches.length,3);assert.equal(f.focus,focus,'BFCache retains active controls without focus change');
  f.insert(null);f.emit();const retry=f.make();f.insert(retry);f.emit();
  f.setFail(true);retry.els.open.click();await flush();
  assert(!retry.els.open.disabled&&retry.els.controls.hidden&&retry.els.status.textContent.includes('Could not'));
  f.setFail(false);retry.els.open.click();await flush();assert(!retry.els.controls.hidden);
  f.insert(null);f.emit();const pending=f.make();f.insert(pending);f.emit();
  const release=f.holdFetch();pending.els.open.click();f.insert(null);f.emit();release();await flush();
  assert(pending.els.controls.hidden,'abort cannot expose stale detached controls');
  const fresh=f.make();f.insert(fresh);f.emit();fresh.els.open.click();await flush();assert(!fresh.els.controls.hidden);
  const home=fixture({home:true,restore:'gita-2-47'}),hr=home.make();
  home.insert(hr);home.emit();await flush();assert.equal(hr.els.verse.value,'gita-2-47');assert.equal(home.focus,0);
  const legacy=fixture(),lr=legacy.make({legacy:true});lr.els.controls.hidden=false;
  lr.els.verse.value='gita-2-47';lr.els.link.href='https://example.test/devotional/reader/bhagavad-gita/chapter-2/#gita-2-47';
  legacy.insert(lr);legacy.emit();await flush();assert.equal(lr.els.verse.value,'gita-2-47');
  assert.equal(legacy.fetches[0],'https://example.test/devotional/assets/reader-books/bhagavad-gita.json');
  console.log('PASS Gita picker readiness, fresh/cached Back, canonical verse/link, focus, retry, abort, BFCache and Home/legacy restore');
})().catch(error=>{console.error(error);process.exitCode=1});
