import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
const {chromium} = createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT || 'playwright');
const data = JSON.parse(await readFile('site/assets/reader-first-lines.json', 'utf8'));
assert.deepEqual([data.openings.filter(a=>a[0]==='bhagavad-gita').length,
  data.openings.filter(a=>a[0]==='hanuman-chalisa').length],[701,43]);
for (const [,route,id] of data.openings) {
  const html = await readFile(`site/reader/${route}index.html`,'utf8');
  assert.ok(html.includes(`id="${id}"`),id);
}
const server=spawn(process.execPath,['scripts/serve_header_preview.mjs'],{env:{...process.env,HDC_PREVIEW_PORT:'4319'},stdio:['ignore','pipe','inherit']});
await new Promise((res,rej)=>{server.stdout.once('data',res);server.once('error',rej);});
const browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
try {
 const url='http://127.0.0.1:4319/devotional/find/';
 for (const width of [320,1440]) {
   const ctx=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block'});
   let fail=true, requests=0;
   await ctx.route('**/reader-first-lines.json',route=>{
     requests++;
     return fail ? route.abort() : route.continue();
   });
   await ctx.route('**/works-index.json', route=>route.abort());
   const page=await ctx.newPage();
   await page.goto(url,{waitUntil:'domcontentloaded'});
   const panel=page.locator('#reader-first-line');
   await panel.getByText('Find a verse by its first line',{exact:true}).click();
   const input=panel.getByRole('searchbox'), status=panel.getByRole('status');
   const submit=panel.getByRole('button',{name:'Find verse'});
   assert.equal(requests,0,'no load on opening');
   await input.fill('karma');
   await submit.click();
   await status.getByText('Enter at least two words in Devanagari.').waitFor();
   assert.equal(requests,0,'invalid input must not fetch');
   await input.fill('कर्मण्येवाधिकारस्ते मा');
   await input.press('Enter');
   await status.getByText('Verse lookup could not load.',{exact:false}).waitFor();
   assert.equal(requests,1);
   fail=false;
   await input.press('Enter');
   const gita=panel.getByRole('link',{name:'Bhagavad Gita 2.47'});
   await gita.waitFor();
   assert.ok((await gita.getAttribute('href')).endsWith('/reader/bhagavad-gita/chapter-2/#gita-2-47'));
   await input.fill('श्रीगुरु चरन');
   await submit.click();
   const chalisa=panel.getByRole('link',{name:'Hanuman Chalisa · Doha 1',exact:true});
   await chalisa.waitFor();
   assert.ok((await chalisa.getAttribute('href')).endsWith('/reader/hanuman-chalisa/chapter-1/#chalisa-doha-1'));
   await input.fill('जय हनुमान ज्ञान गुन');
   await submit.click();
   const chaupai=panel.getByRole('link',{name:'Hanuman Chalisa · Chaupai 1',exact:true});
   await chaupai.waitFor();
   assert.ok((await chaupai.getAttribute('href')).endsWith('/reader/hanuman-chalisa/chapter-1/#chalisa-chaupai-1'));
   const renderedWidth=await page.evaluate(()=>document.documentElement.scrollWidth);
   assert.ok(renderedWidth<=width+1,'no horizontal overflow');
   await input.fill('अज्ञात शब्द परीक्षण');
   await submit.click();
   await status.getByText('No opening matches.',{exact:false}).waitFor();
   assert.equal(await panel.locator('[data-first-line-results] li').count(),0);
   assert.equal(requests,2,'successful response reused for new local queries');
   assert.equal(page.url(),url,'query not placed into URL');
   await input.fill('धर्मक्षेत्रे कुरुक्षेत्रे');
   await input.press('Enter');
   const opening=panel.getByRole('link',{name:'Bhagavad Gita 1.1',exact:true});
   await opening.click();
   await page.locator('#gita-1-1').waitFor();
   assert.ok(page.url().endsWith('/reader/bhagavad-gita/chapter-1/#gita-1-1'));
   await ctx.close();
   console.log(`PASS ${width}px first-line, lazy/offline retry, original edition anchors and input privacy`);
 }
 const nojs=await browser.newContext({javaScriptEnabled:false});
 const page=await nojs.newPage();
 await page.goto(url);
 await page.locator('#reader-first-line summary').click();
 assert.equal(await page.locator('[data-first-line-form]').isVisible(),false);
 await page.locator('#reader-first-line').getByRole('link',{name:'Browse Sacred Reader'}).waitFor();
 console.log('PASS no-JS Reader browsing fallback; all 744 generated anchors resolve');
} finally {await browser.close();server.kill();}
