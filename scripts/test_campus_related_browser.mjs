/* Actual built-site guest regression for citation-backed paths. */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
const root=process.env.HDC_SITE_DIR || 'site', port=Number(process.env.HDC_CAMPUS_PORT||4469);
const server=spawn(process.execPath,['scripts/serve_header_preview.mjs'],{env:{...process.env,HDC_SITE_DIR:root,HDC_PREVIEW_PORT:String(port)},stdio:['ignore','pipe','inherit']});
await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject)});
const base=`http://127.0.0.1:${port}/devotional/`;
const browser=await chromium.launch({headless:true,executablePath:process.env.HDC_CHROME||undefined,args:['--no-sandbox']});
const routes=['categories/01-deities-sub-deities-and-divine-forms/hanuman/','categories/01-deities-sub-deities-and-divine-forms/rama/','categories/01-deities-sub-deities-and-divine-forms/shiva-mahesh/','reader/hanuman-chalisa/chapter-1/','works/hanuman-chalisa/','categories/01-deities-sub-deities-and-divine-forms/krishna/','categories/01-deities-sub-deities-and-divine-forms/goda-devi-andal/','categories/04-temples-shakti-peethas-and-sacred-shrines/srivilliputhur-andal-temple/'];
let count=0;
try {
 for(const width of [320,390,1440])for(const js of [false,true]){
  const c=await browser.newContext({viewport:{width,height:850},javaScriptEnabled:js,hasTouch:width<500,reducedMotion:'reduce',serviceWorkers:'block'});
  await c.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
  const page=await c.newPage();
  for(const route of routes){
   await page.goto(base+route,{waitUntil:'domcontentloaded'});
   const panel=page.locator('[data-campus-related]'),summary=panel.locator('summary');
   await summary.scrollIntoViewIfNeeded();await summary.focus();await page.keyboard.press('Enter');
   assert.notEqual(await panel.getAttribute('open'),null);
   const data=await panel.evaluate(p=>{const targets=[p.querySelector('summary'),...p.querySelectorAll('a')];return {count:targets.length,min:Math.min(...targets.map(a=>a.getBoundingClientRect().height)),panelWidth:p.scrollWidth,client:p.clientWidth,overflow:document.documentElement.scrollWidth-innerWidth}});
   assert(data.min>=44&&data.panelWidth<=data.client+1&&data.overflow<=1,JSON.stringify({route,width,js,data}));
   const link=panel.locator('a.hdc-campus-target').first(),href=await link.evaluate(a=>a.href);
   assert(href.startsWith(base));
   await link.scrollIntoViewIfNeeded();if(width<500)await link.tap();else await link.click();
   await page.waitForURL(href);await page.locator('[data-campus-related]').waitFor({state:'visible'});
   count++;console.log('PASS campus',width,js,route,JSON.stringify(data));
  }
  await c.close();
 }
 for(const width of [320,390])for(const scheme of ['light','dark']){
  const c=await browser.newContext({viewport:{width,height:850},hasTouch:true,colorScheme:scheme,reducedMotion:'reduce',serviceWorkers:'block'});
  await c.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
  const p=await c.newPage();await p.addInitScript(mode=>{localStorage.setItem('dhc-blend-display',mode);localStorage.setItem('abp-a11y',JSON.stringify({text:3,motion:true}))},scheme);await p.goto(base+routes[0]);
  assert.equal(await p.locator('body').getAttribute('data-md-color-scheme'),'abp-'+scheme);
  const panel=p.locator('[data-campus-related]');await panel.locator('summary').click();
  // Compute actual opaque background through ancestors. No claim of physical
  // luminance/screen calibration; the panel uses ordinary shared theme tokens.
  const ratios=await panel.evaluate(p=>{
   const cv=document.createElement('canvas').getContext('2d');const rgb=s=>{cv.clearRect(0,0,1,1);cv.fillStyle=s;cv.fillRect(0,0,1,1);return [...cv.getImageData(0,0,1,1).data]};
   const lum=c=>c.slice(0,3).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
   function bg(el){for(let x=el;x;x=x.parentElement){const b=rgb(getComputedStyle(x).backgroundColor);if(b&&b[3]===255)return b;}return null;}
   return [...p.querySelectorAll('summary,a,p,small,.hdc-campus-kind')].map(el=>{const f=rgb(getComputedStyle(el).color),b=bg(el);if(!f||!b)return null;const a=lum(f),z=lum(b);return (Math.max(a,z)+.05)/(Math.min(a,z)+.05);});
  });
  assert(ratios.every(x=>x!==null&&x>=4.5),JSON.stringify({width,scheme,ratios}));
  console.log('PASS campus contrast',width,scheme,Math.min(...ratios));await c.close();
 }
 assert.equal(count,48);
} finally {await browser.close();server.kill()}
