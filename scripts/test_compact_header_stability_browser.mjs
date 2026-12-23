/* Run against actual strict Living Light installed site. Controlled deferred
   script latency makes first-paint and hydration geometry independently visible;
   this is not a field CLS estimate. Existing whole-header regression remains. */
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
const port=Number(process.env.HDC_STABLE_HEADER_PORT||4370);
const preview=spawn(process.execPath,['scripts/serve_header_preview.mjs'],{env:{...process.env,HDC_PREVIEW_PORT:String(port)},stdio:['ignore','pipe','inherit']});
await new Promise((resolve,reject)=>{preview.stdout.once('data',resolve);preview.once('error',reject);});
const base=`http://127.0.0.1:${port}/devotional/`,browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
try{
 for(const route of ['reader/bhagavad-gita/chapter-2/','reader/','tools/']){
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'});
  await context.route('**/*',async r=>{const u=r.request().url();if(!u.startsWith(base))return r.abort();if(u.endsWith('/javascripts/hdc-cinematic-review.js'))await new Promise(done=>setTimeout(done,650));return r.continue();});
  const p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{
   window.stableHeaderFrames=[];
   function snap(){const h=document.querySelector('.hdc-header .md-header__inner');if(h){const r=h.getBoundingClientRect(),style=getComputedStyle(h);if(style.display==='grid'&&style.gridTemplateColumns.split(' ').length===5&&r.height>0){const item=s=>{const e=[...h.querySelectorAll(s)].find(x=>{const r=x.getBoundingClientRect();return r.width&&r.height&&getComputedStyle(x).visibility!=='hidden'});if(!e)return null;const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height]};window.stableHeaderFrames.push({ready:!!h.querySelector('label[for="__search"] .hdc-compact-utility-label'),header:[r.x,r.y,r.width,r.height],palette:item('.md-header__option label:not([hidden])'),search:item('label.md-header__button[for="__search"]'),install:item('.hdc-install-header'),account:item('.abp-account,.ll-header-sign-in'),rows:style.gridTemplateRows})}}
    if(window.stableHeaderFrames.length<180)requestAnimationFrame(snap);
   }
   requestAnimationFrame(snap);
  });
  assert((await p.goto(base+route,{waitUntil:'domcontentloaded'})).ok());await p.waitForFunction(()=>document.querySelector('#abp-navigation[data-ready]')&&document.querySelector('.hdc-compact-utility-label'));
  await p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
  const frames=await p.evaluate(()=>window.stableHeaderFrames),pre=frames.filter(f=>!f.ready&&f.search&&f.install),post=frames.filter(f=>f.ready&&f.palette&&f.search&&f.install&&f.account);assert(pre.length&&post.length,'actual first painted and hydrated frames '+route+' '+JSON.stringify({first:frames[0],last:frames.at(-1),count:frames.length}));
  const a=pre.at(-1),z=post.at(-1);for(const slot of ['install','search'])assert(Math.abs(a[slot][0]-z[slot][0])<=1,`no column hop ${slot} ${route}: ${a[slot][0]} → ${z[slot][0]}`);
  assert(z.palette[0]<z.install[0]&&Math.abs(z.palette[0]+z.palette[2]-z.install[0])<=1,'palette remains in the second column');if(a.palette)assert(Math.abs(a.palette[0]-z.palette[0])<=1,'existing palette does not hop');
  assert(z.account[0]>z.search[0]&&Math.abs(z.account[0]-(z.search[0]+z.search[2]))<=1,'account remains in the fifth column');if(a.account)assert(Math.abs(a.account[0]-z.account[0])<=1,'existing guest fallback does not hop');
  assert(Math.abs(a.header[3]-z.header[3])<=2,`stable header rows ${route}: ${a.header[3]} → ${z.header[3]}`);assert.equal(z.rows.split(' ').length,2,'no empty third mobile row');
  assert.deepEqual(errors,[]);console.log('PASS compact header first-paint geometry',route,JSON.stringify({initial:a,final:z}));await context.close();
 }
}finally{await browser.close();preview.kill();}
