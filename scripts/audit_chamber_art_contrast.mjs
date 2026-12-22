import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createRequire} from 'node:module';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(path.join(process.cwd(),'package.json'))(process.env.HDC_PLAYWRIGHT||'playwright');
const out=process.argv[2]||'/tmp/dhc139-integrated';
await mkdir(out,{recursive:true});
const port=process.env.HDC_CHAMBER_PORT||4491;
const server=spawn(process.execPath,['scripts/serve_header_preview.mjs'],{env:{...process.env,HDC_PREVIEW_PORT:port},stdio:['ignore','pipe','inherit']});
await once(server.stdout,'data');const base='http://127.0.0.1:'+port+'/devotional/';
const browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
const meta=[],stress=[],css=process.env.HDC_CHAMBER_OVERLAY?await readFile(process.env.HDC_CHAMBER_OVERLAY,'utf8'):'';
const rooms=['find','library','reader','panchang'];
async function setup(w,mode,large=false){
 const page=await browser.newPage({viewport:{width:w,height:900},hasTouch:w<768,isMobile:w<768,deviceScaleFactor:1,serviceWorkers:'block',reducedMotion:'reduce'});
 await page.addInitScript(({mode,large})=>{localStorage.setItem('dhc-blend-display',mode==='soft'?'light':'dark');if(large)localStorage.setItem('dhc-preview-comfort-size','largest')},{mode,large});
 await page.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
 return page;
}
async function open(p,room,mode){
 await p.goto(base+'#'+room);const panel=p.locator('#'+room);await panel.waitFor({state:'visible'});
 if(css)await p.addStyleTag({content:css});
 assert.equal(await p.locator('#light-mode').getAttribute('aria-pressed'),mode==='soft'?'true':'false');
 const target=panel.locator(room==='reader'?'.reader-threshold-copy':'.gal-copy');
 await target.waitFor();await target.scrollIntoViewIfNeeded();await p.evaluate(()=>document.fonts.ready);
 return target;
}
try{
 await Promise.all([320,390,768,1440].flatMap(w=>['soft','dark'].map(async mode=>{
  const p=await setup(w,mode);
  for(const room of rooms){
   const target=await open(p,room,mode),id=room+'-'+w+'-'+mode;
   await target.screenshot({path:path.join(out,id+'.png'),animations:'disabled'});
   const info=await target.evaluate(el=>{const root=el.getBoundingClientRect();return {root:root.toJSON(),items:[...el.querySelectorAll('h1,h2,h3,p,a,span.eyebrow,span.archive-mark,button,label')].filter(x=>x.getClientRects().length&&x.textContent.trim()).map(x=>{const r=document.createRange();r.selectNodeContents(x);const q=r.getBoundingClientRect();const s=getComputedStyle(x);return {tag:x.tagName,text:x.textContent.trim(),color:s.color,font:s.fontSize,weight:s.fontWeight,opacity:s.opacity,x:q.x-root.x,y:q.y-root.y,w:q.width,h:q.height}})}});
   // Remove only actual glyph paint, preserving the computed image/scene/scrim and all geometry.
   const s=await p.addStyleTag({content:'#'+room+' '+(room==='reader'?'.reader-threshold-copy':'.gal-copy')+' *{-webkit-text-fill-color:transparent!important;text-shadow:none!important;}'});
   await target.screenshot({path:path.join(out,id+'-background.png'),animations:'disabled'});
   await s.evaluate(x=>x.remove());
   meta.push({id,room,w,mode,...info});
  }
  await p.close();
  const q=await setup(w,mode,true);
  for(const room of rooms){
   const target=await open(q,room,mode);
   assert.equal(await q.locator('html').getAttribute('data-comfort'),'largest');
   // Synthetic stress only; never alter canonical text or live data.
   await target.evaluate(el=>{el.querySelector('.eyebrow').textContent='பாரம்பரிய ஆன்மிக நூல்கள் மற்றும் புனித வழிபாட்டுக்கான விரிவான ஆய்வகம்';if(el.querySelector('.archive-mark'))el.querySelector('.archive-mark').textContent='स्थान · तिथि · स्थानीय पंचाङ्ग और पर्वों का विस्तृत समय';});
   const metrics=await target.evaluate(el=>{const r=el.getBoundingClientRect();const es=[...el.querySelectorAll('.eyebrow,.archive-mark,h1,p,a,button')].filter(e=>e.getClientRects().length);return {overflow:document.documentElement.scrollWidth-innerWidth,items:es.map(e=>{const range=document.createRange();range.selectNodeContents(e);let boxes=[...range.getClientRects()];return {cl:e.className,spill:Math.max(0,...boxes.map(q=>Math.max(q.right-r.right,r.left-q.left,q.bottom-r.bottom,r.top-q.top)))}})}});
   assert.ok(metrics.overflow<=1&&metrics.items.every(x=>x.spill<=1),JSON.stringify({room,w,mode,metrics}));
   stress.push({room,w,mode,...metrics});
  }
  await q.close();
 })));
 assert.equal(meta.length,32);assert.equal(stress.length,32);
 await writeFile(path.join(out,'meta.json'),JSON.stringify(meta));
 await writeFile(path.join(out,'stress.json'),JSON.stringify(stress));
 console.log('PASS captured 32 paired art/text screenshots; 32 largest-text long Indic layout stress cases');
}finally{await browser.close();server.kill();}
