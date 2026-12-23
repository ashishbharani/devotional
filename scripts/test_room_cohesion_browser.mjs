import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT||'playwright');
const server=spawn(process.execPath,['scripts/serve_header_preview.mjs'],{env:{...process.env,HDC_PREVIEW_PORT:'0'},stdio:['ignore','pipe','inherit']});
const base=await new Promise((resolve,reject)=>{server.stdout.once('data',d=>resolve(String(d).match(/http:\/\/\S+/)?.[0]));server.once('error',reject)});
const browser=await chromium.launch(process.env.HDC_CHROME?{executablePath:process.env.HDC_CHROME}:{});
const rgb=s=>(s.match(/[\d.]+/g)||[]).slice(0,3).map(Number),l=a=>a.map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((s,x,i)=>s+x*[.2126,.7152,.0722][i],0),contrast=(a,b)=>{const x=l(rgb(a)),y=l(rgb(b));return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
try{
 const rooms={welcome:'#welcome .ghat-home-frame',darshan:'#darshan .sanctuary',find:'#find .gallery',library:'#library .gallery',reader:'#reader .reader-threshold',panchang:'#panchang .gallery'};
 for(const [width,mode] of [[390,'light'],[390,'dark'],[1440,'light'],[1440,'dark']]){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
  await context.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
  await context.addInitScript(mode=>{localStorage.setItem('dhc-blend-display',mode);Object.defineProperty(navigator.connection,'saveData',{get:()=>true})},mode);
  const p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  for(const [room,selector] of Object.entries(rooms)){
   await p.goto(base+'#'+room);const panel=p.locator(selector).first();await panel.waitFor();await panel.scrollIntoViewIfNeeded();
   const heading=panel.locator('h1');if(room==='darshan')await heading.focus();
   const info=await panel.evaluate(e=>{const h=e.querySelector('h1'),c=getComputedStyle(h),bg=getComputedStyle(e),p=e.querySelector('p:not(.eyebrow)'),controls=[...e.querySelectorAll('a.action,button.action')].filter(x=>x.getBoundingClientRect().height>0);return {overflow:document.documentElement.scrollWidth-innerWidth,outline:c.outlineStyle,marker:getComputedStyle(h,'::after').width,focused:document.activeElement===h,title:c.color,body:p&&getComputedStyle(p).color,bg:bg.backgroundColor,scene:bg.getPropertyValue('--room-seam'),min:controls.length?Math.min(...controls.map(x=>x.getBoundingClientRect().height)):44}});
   assert.equal(info.overflow,0);assert(info.min>=44);if(room==='darshan'){assert(info.focused);assert.equal(info.outline,'none');assert.equal(info.marker,'3px')}
   if(info.scene){assert(contrast(info.title,info.bg)>=4.5);assert(contrast(info.body,info.bg)>=4.5)}
   console.log('PASS room cohesion',room,width,mode);
  }
  await p.goto(base+'tools/');await p.locator('.dhc-tools-chamber').waitFor();assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);assert.deepEqual(errors,[]);await context.close();
 }
 const n=await browser.newContext({javaScriptEnabled:false,viewport:{width:320,height:800},serviceWorkers:'block'});await n.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());const page=await n.newPage();await page.goto(base);assert(await page.locator('#welcome .ghat-home-frame').isVisible());await page.goto(base+'tools/');assert(await page.locator('.dhc-tools-chamber').isVisible());assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);await n.close();
}finally{await browser.close();server.kill()}
