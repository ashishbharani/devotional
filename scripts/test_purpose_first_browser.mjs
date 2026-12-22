import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT||'playwright');
const port=process.env.HDC_PURPOSE_TEST_PORT||'4392';
const server=spawn(process.execPath,['scripts/serve_header_preview.mjs'],{env:{...process.env,HDC_PREVIEW_PORT:port},stdio:['ignore','pipe','inherit']});
await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);});
const browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
const root='http://127.0.0.1:'+port+'/devotional/';
const routes=[
 {route:'library/',query:'#hdc-library-query',heading:/Scriptures.*Books Library/i,links:['reader/bhagavad-gita/','reader/valmiki-ramayana/','reader/ramcharitmanas/','reader/mahabharata/']},
 {route:'date-converter/',query:'#abp-convert-gregorian',heading:/Hindu Date Converter/i,links:['panchang/','hindu-calendar/','#sc-main-tools']}
];
try {
 for(const width of [320,390,768,1440])for(const c of routes){
  const ctx=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',reducedMotion:'reduce'});
  await ctx.route('https://fonts.googleapis.com/**',r=>r.fulfill({body:'',contentType:'text/css'}));
  const page=await ctx.newPage();
  await page.goto(root+c.route,{waitUntil:'domcontentloaded'});
  const heading=page.locator('main h1'),query=page.locator(c.query),rail=page.locator('.sc-room-rail');
  assert.equal(await heading.count(),1);assert.match(await heading.innerText(),c.heading);
  await query.waitFor({state:'visible'});
  assert.equal(await rail.count(),1);
  const order=await page.evaluate(selector=>{
   const h=document.querySelector('main h1'),q=document.querySelector(selector),r=document.querySelector('.sc-room-rail');
   return {hBeforeRail:!!(h.compareDocumentPosition(r)&Node.DOCUMENT_POSITION_FOLLOWING),qBeforeRail:!!(q.compareDocumentPosition(r)&Node.DOCUMENT_POSITION_FOLLOWING),
    headingTop:h.getBoundingClientRect().top,headingBottom:h.getBoundingClientRect().bottom,viewport:innerHeight,
    firstHeading:document.querySelector('main :is(h1,h2,h3)')?.tagName,
    railBackground:getComputedStyle(r.querySelector('.sc-rail-art')).backgroundImage};
  },c.query);
  assert.ok(order.hBeforeRail&&order.qBeforeRail,c.route+' actual task precedes rail in DOM order');
  assert.equal(order.firstHeading,'H1');
  assert.ok(order.headingTop>=0&&order.headingBottom<=order.viewport,c.route+' title is immediately visible');
  assert.notEqual(order.railBackground,'none','original scenic artwork retained');
  const actualLinks=await rail.locator('nav a').evaluateAll(xs=>xs.map(x=>{const u=new URL(x.href);return u.hash||u.pathname.replace('/devotional/','')}));
  assert.deepEqual(actualLinks,c.links);
  await heading.focus();
  let reached=false;const trace=[];
  for(let i=0;i<24;i++){
   await page.keyboard.press('Tab');
   const focus=await page.evaluate(sel=>{const x=document.activeElement;return {id:x.id,tag:x.tagName,insideRail:!!x.closest('.sc-room-rail'),matches:x.matches(sel),text:(x.innerText||x.getAttribute('aria-label')||'').trim().slice(0,50)};},c.query);
   trace.push(focus);assert.ok(!focus.insideRail,'scenic navigation cannot intercept keyboard before primary control');
   if(focus.matches){reached=true;break;}
  }
  assert.ok(reached,c.route+' reachable by real Tab from page heading');
  if(c.route==='library/'){
   await page.keyboard.type('Rig Veda');await page.waitForFunction(()=>{const cards=[...document.querySelectorAll('.abp-book:not([hidden])')];return cards.length>0&&cards.every(x=>/rig.*veda/i.test(x.querySelector('h3')?.textContent||''));});
   await page.locator('[data-library-filter]').getByRole('button',{name:'Clear',exact:true}).click();
   assert.equal(await query.inputValue(),'');
  }else {
   assert.equal(await query.getAttribute('type'),'date');
   assert.equal(await page.locator('[data-convert-gregorian-button]').count(),1);
  }
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  console.log(JSON.stringify({route:c.route,width,order,tabsToPrimary:trace.length,trace,links:actualLinks}));
  await ctx.close();
 }
} finally {await browser.close();server.kill();}

