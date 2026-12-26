/* Supplemental approved production-artifact QA. Reflow proxy != browser zoom. */
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {captureResponsiveFailure} from './qa-responsive-evidence.mjs';
const port=Number(process.env.HDC_FAMILY_PORT||4468),out=process.env.HDC_FAMILY_OUT||'work/responsive-qa/family';
await mkdir(out,{recursive:true});
const proc=spawn(process.execPath,['scripts/serve_header_preview.mjs'],{env:{...process.env,HDC_PREVIEW_PORT:String(port)},stdio:['ignore','pipe','inherit']});
await Promise.race([once(proc.stdout,'data'),once(proc,'exit').then(([c])=>{throw Error('preview server exited '+c)})]);
const base=`http://127.0.0.1:${port}/devotional/`;
const profiles=[
 {id:'320-large-hc',w:320,h:700,lang:'en',text:3,display:'light',contrast:true,touch:true},
 {id:'360-ml-large',w:360,h:800,lang:'ml',text:3,display:'light',touch:true},
 {id:'390-ta-dark',w:390,h:844,lang:'ta',text:0,display:'dark',touch:true},
 {id:'768-hi-large',w:768,h:1024,lang:'hi',text:3,display:'dark',touch:true},
 {id:'1024-bn',w:1024,h:768,lang:'bn',text:0,display:'light',touch:false},
 {id:'1440-en',w:1440,h:900,lang:'en',text:0,display:'light',touch:false},
 {id:'844x390-landscape',w:844,h:390,lang:'ml',text:3,display:'dark',touch:true},
 {id:'667x375-landscape',w:667,h:375,lang:'ta',text:0,display:'light',touch:true},
 {id:'640-reflow-proxy',w:640,h:900,lang:'en',text:0,display:'light',touch:false,proxy:'1280 CSS pixels at nominal 200% zoom equivalent; actual browser zoom not exercised'},
 {id:'320-forced',w:320,h:700,lang:'en',text:3,display:'dark',forced:true,touch:true}
];
const routes=['#welcome','#darshan','find/','library/','reader/','reader/bhagavad-gita/chapter-2/','panchang/','tools/','tools/art-gallery/','categories/01-deities-sub-deities-and-divine-forms/'];
const records=[],failures=[];let b;
const save=()=>writeFile(join(out,'results.json'),JSON.stringify({sha:process.env.GITHUB_SHA||null,head:process.env.HDC_QA_HEAD||null,base:process.env.HDC_QA_BASE||null,scope:'Exact built production fixture, browser emulation, external and audio/video requests blocked; app maximum 150%, no actual desktop page zoom or physical AT',records,failures},null,2));
const navs='header.taskbar nav.tabs,nav.tabs,.ll-primary-rail,.hdc-bottom-navigation,nav[aria-label="Library shelves"],nav[aria-label="Reading shortcuts"],.hdc-panchang-crosslinks,.dhc-deity-pagination,.atlas-room-grid,nav[aria-label="Choose where to begin"]';
function geometry(selector){
 const visible=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>1&&r.height>1&&s.visibility==='visible'&&s.display!=='none'&&!e.closest('[hidden],[aria-hidden="true"]');};
 const rect=e=>{const r=e.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}};
 const groups=[...new Set(document.querySelectorAll(selector))].filter(visible).map((n,i)=>{
  const items=[...n.querySelectorAll('a[href],button:not([disabled]),[role="tab"]')].filter(visible).filter(e=>!e.parentElement.closest('a[href],button,[role="tab"]'));
  const controls=items.map(e=>{const r=rect(e),words=[];const walker=document.createTreeWalker(e,NodeFilter.SHOW_TEXT);let t;while((t=walker.nextNode())){const p=t.parentElement;if(!p||p.closest('svg,[aria-hidden="true"],[hidden],.sr-only,.visually-hidden')||!visible(p))continue;for(const m of t.textContent.matchAll(/\S+/gu)){const a=document.createRange();a.setStart(t,m.index);a.setEnd(t,m.index+m[0].length);const rr=[...a.getClientRects()].filter(q=>q.width>0&&q.height>0);if(!rr.length)continue;const lines=[];for(const q of rr)if(!lines.some(y=>Math.abs(y-q.y)<=2))lines.push(q.y);words.push({word:m[0].slice(0,80),lines:lines.length,clipped:rr.some(q=>q.left<r.x-1.5||q.right>r.right+1.5||q.top<r.y-1.5||q.bottom>r.bottom+1.5)});}}
   const inViewport=r.x>=0&&r.right<=innerWidth&&r.y>=0&&r.bottom<=innerHeight;
   return {label:(e.getAttribute('aria-label')||e.innerText||'').trim().slice(0,90),...r,words,inViewport,hit:!inViewport||e.contains(document.elementFromPoint(r.x+r.w/2,r.y+r.h/2)),textOverflow:e.clientWidth>0?e.scrollWidth-e.clientWidth:0};});
  const overlaps=[];for(let j=0;j<controls.length;j++)for(let k=j+1;k<controls.length;k++){const a=controls[j],b=controls[k];if(Math.min(a.right,b.right)-Math.max(a.x,b.x)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.y,b.y)>1)overlaps.push([a.label,b.label]);}
  return {index:i,label:n.getAttribute('aria-label')||n.className,box:rect(n),scrolling:/auto|scroll/.test(getComputedStyle(n).overflowX),controls,overlaps};
 });
 return {innerWidth,innerHeight,dpr:devicePixelRatio,overflow:document.documentElement.scrollWidth-innerWidth,activeH1:[...document.querySelectorAll('h1')].filter(visible).map(x=>x.textContent.trim()),totalH1:document.querySelectorAll('h1').length,lang:document.documentElement.lang,theme:document.body.getAttribute('data-md-color-scheme'),homeLight:document.documentElement.hasAttribute('data-light'),scale:getComputedStyle(document.documentElement).getPropertyValue('--abp-scale').trim(),groups};
}
try{
 b=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
 for(const profile of profiles){
  const c=await b.newContext({viewport:{width:profile.w,height:profile.h},hasTouch:profile.touch,isMobile:profile.touch,serviceWorkers:'block',reducedMotion:'reduce',forcedColors:profile.forced?'active':'none',colorScheme:profile.display==='dark'?'dark':'light'});
  await c.addInitScript(p=>{localStorage.setItem('abp-language',p.lang);localStorage.setItem('dhc-blend-display',p.display);localStorage.setItem('abp-a11y',JSON.stringify({text:p.text,contrast:!!p.contrast,motion:true}));},profile);
  await c.route('**/*',r=>r.request().url().startsWith(base)&&r.request().resourceType()!=='media'&&!/\.(?:mp3|m4a|ogg|wav|mp4|webm)(?:[?#]|$)/i.test(r.request().url())?r.continue():r.abort());
  try{for(const route of routes){const p=await c.newPage(),errors=[],bad=[];const id=profile.id+'-'+route.replace(/[^a-z0-9]+/gi,'-');p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.url().startsWith(base)&&r.status()>=400)bad.push({url:r.url(),status:r.status()});});let g;
   try{
    assert((await p.goto(base+route,{waitUntil:'domcontentloaded'})).ok(),id+' HTTP');
    if(route.startsWith('#')){await p.waitForFunction(room=>!!document.querySelector(`[data-room="${room}"]:not([hidden])`),route.slice(1));}
    else{await p.waitForFunction(()=>!!document.querySelector('#abp-navigation[data-ready]')&&!!window.abpI18n);await p.evaluate(async()=>{await window.abpI18n.ready;await window.abpI18n.languageReady;});await p.waitForFunction(lang=>document.documentElement.lang===lang&&window.abpI18n.language===lang,profile.lang,{timeout:30000});if(route==='panchang/')await p.waitForFunction(()=>document.querySelector('[data-panchang-status]')?.dataset.state==='ready');}
    await p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
    g=await p.evaluate(geometry,navs);records.push({id,profile,route,g,errors,bad,pass:null});await save();
    assert.equal(g.innerWidth,profile.w,id+' actual CSS viewport width');assert.equal(g.innerHeight,profile.h,id+' actual CSS viewport height');
    assert(g.overflow<=1,id+' document overflow '+g.overflow);assert.equal(g.activeH1.length,1,id+' exactly one visible H1');
    if(!route.startsWith('#')){assert.equal(g.lang,profile.lang);assert.equal(g.theme,profile.display==='dark'?'abp-dark':'abp-light');assert.equal(g.scale||'1',profile.text===3?'1.5':'1');}
    assert(g.groups.length>0,id+' visible navigation missing');
    for(const group of g.groups){assert.deepEqual(group.overlaps,[],id+' navigation overlap '+JSON.stringify(group));for(const control of group.controls){assert(control.hit,id+' obscured navigation target '+JSON.stringify(control));assert(control.textOverflow<=1,id+' navigation overflow '+JSON.stringify(control));assert(control.words.every(w=>w.lines<=1&&!w.clipped),id+' navigation word fragment or clipping '+JSON.stringify(control));if(!group.scrolling)assert(control.x>=-1&&control.right<=g.innerWidth+1,id+' offscreen navigation target '+JSON.stringify(control));}}
    assert.deepEqual(errors,[],id+' page errors');assert.deepEqual(bad,[],id+' same-origin HTTP errors');
    records.at(-1).pass=true;await save();
   }catch(e){failures.push({id,error:String(e.stack||e)});if(records.at(-1)?.id===id)records.at(-1).pass=false;else records.push({id,profile,route,g,errors,bad,pass:false});await captureResponsiveFailure(p,'family-'+id,e,{geometry:g,errors,bad});await save();}finally{await p.close();}
  }}finally{await c.close();}
 }
 assert.equal(records.length,profiles.length*routes.length,'complete bounded pairwise inventory');assert.deepEqual(failures,[],'expanded family failures; see exact geometry and screenshots');console.log('PASS expanded family cases',records.length);
}finally{await save();await b?.close();proc.kill();}
