/* Real original-text Reader, explicit reversible single-passage controls. */
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {resolve} from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT||'playwright');
const root=resolve(process.env.HDC_SITE_DIR||'site'),port=Number(process.env.HDC_QUIET_PORT||4426);
const server=spawn(process.execPath,['scripts/serve_header_preview.mjs'],{env:{...process.env,HDC_SITE_DIR:root,HDC_PREVIEW_PORT:String(port)},stdio:['ignore','pipe','inherit']});
await new Promise((r,j)=>{server.stdout.once('data',r);server.once('error',j)});
const base='http://127.0.0.1:'+port+'/devotional/',browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
const verse='[data-reader-passage]', toggle='[data-reader-quiet-toggle]', nav='[data-reader-quiet-nav]';
const readState=p=>p.evaluate(()=>localStorage.getItem('hdc-reader-v1'));
const identity=p=>p.locator(verse).evaluateAll(rows=>rows.map(a=>({id:a.id,sha:a.dataset.readerSourceSha256,original:a.querySelector(':scope > .hdc-verse')?.textContent,source:[...a.querySelectorAll('[data-reader-passage-source] a')].map(l=>l.href)})));
const visible=p=>p.locator(verse+':visible');
async function context(width,mode,js=true){
 const c=await browser.newContext({viewport:{width,height:850},reducedMotion:'reduce',serviceWorkers:'block',javaScriptEnabled:js});
 await c.addInitScript(mode=>{localStorage.setItem('dhc-blend-display',mode)},mode);
 await c.route('**/*',r=>r.request().url().startsWith(base)&&r.request().resourceType()!=='media'&&!/\.(mp3|wav|ogg|m4a|mp4|webm|flac)(\?|$)/i.test(r.request().url())?r.continue():r.abort());
 return c;
}
async function exact(p,id){
 const url=new URL(p.url());url.hash=id;await p.waitForURL(url.href,{waitUntil:'commit',timeout:5000});
 assert.equal(await p.evaluate(()=>location.hash),'#'+id);
 assert.equal(await visible(p).count(),1);
 assert.equal(await visible(p).first().getAttribute('id'),id);
 assert.equal(await p.locator(nav).evaluate(e=>e.previousElementSibling?.id),id,'navigation adjacent to selected original');
}
async function geometry(p){
 const r=await p.locator(nav).evaluate(e=>({overflow:document.documentElement.scrollWidth-innerWidth,
  buttons:[...e.querySelectorAll('button')].map(b=>{const r=b.getBoundingClientRect();return {w:r.width,h:r.height}}),
  rect:e.getBoundingClientRect().toJSON(),height:document.documentElement.scrollHeight}));
 assert(r.overflow<=1);assert(r.buttons.every(b=>b.w>=44&&b.h>=44));return r;
}
try{
 for(const [width,mode] of [[320,'soft'],[390,'dark'],[1440,'soft']]){
  const c=await context(width,mode);try{
   const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
   const url=base+'reader/bhagavad-gita/chapter-2/#gita-2-47';
   assert((await p.goto(url)).ok());
   await p.locator(toggle).waitFor();await p.evaluate(()=>document.fonts.ready);
   const before=await identity(p),saved=await readState(p),count=before.length;
   assert.equal(count,72);assert.equal(await visible(p).count(),count);
   const initialHeight=await p.evaluate(()=>document.documentElement.scrollHeight);
   await p.locator(toggle).focus();await p.keyboard.press('Space');await exact(p,'gita-2-47');
   const measured=await geometry(p);
   assert.equal(await p.locator(nav+' [role="status"]').count(),1);
   assert.equal(await p.locator(nav+' [data-reader-quiet-position]').textContent(),'Passage 47 of 72 · Bhagavad Gita 2.47');
   await p.locator('[data-reader-quiet-prev]').click();await exact(p,'gita-2-46');
   await p.locator('[data-reader-quiet-next]').focus();await p.keyboard.press('Enter');await exact(p,'gita-2-47');
   await p.locator('[data-reader-select]').selectOption('gita-2-50');await exact(p,'gita-2-50');
   await p.goBack();await exact(p,'gita-2-47');
   await p.goForward();await exact(p,'gita-2-50');await p.goBack();await exact(p,'gita-2-47');
   // Exact original content and source link identities stay in the DOM.
   assert.deepEqual(await identity(p),before);
   assert.equal(await readState(p),saved,'focus navigation must not write progress');
   // Print media shows all originals and no focus controls.
   await p.emulateMedia({media:'print'});assert.equal(await visible(p).count(),count);assert(!(await p.locator(nav).isVisible()));
   await p.emulateMedia({media:'screen'});await exact(p,'gita-2-47');
   const details=p.locator('[data-reader-options]');if(!await details.evaluate(el=>el.open))await details.locator('summary').click();
   await p.locator('[data-reader-query]').fill('Bhagavad Gita 2.50');
   assert(!(await p.locator(toggle).isChecked()));assert.equal(await visible(p).count(),1);assert.equal(await visible(p).first().getAttribute('id'),'gita-2-50');
   await p.locator(toggle).check();await exact(p,'gita-2-50');assert.equal(await p.locator('[data-reader-query]').inputValue(),'');
   await p.locator('[data-reader-quiet-exit]').click();assert.equal(await visible(p).count(),count);assert(!(await p.locator(toggle).isChecked()));
   assert.equal(await readState(p),saved);assert.deepEqual(await identity(p),before);assert.deepEqual(errors,[]);
   if(width===390){
    await p.locator(toggle).check();await exact(p,'gita-2-50');
    await p.getByRole('link',{name:/Next reading page/i}).first().click();await p.waitForURL('**/reader/bhagavad-gita/chapter-3/');await p.locator('#gita-3-1').waitFor({state:'attached'});
    await p.locator(toggle).waitFor();assert(!(await p.locator(toggle).isChecked()));assert.equal(await visible(p).count(),await p.locator(verse).count());
    await p.goBack();await p.waitForURL('**/reader/bhagavad-gita/chapter-2/#gita-2-50');await p.locator('#gita-2-50').waitFor({state:'attached'});
    await p.locator(toggle).waitFor();assert(!(await p.locator(toggle).isChecked()));assert.equal(await visible(p).count(),72);
    assert.equal(await readState(p),saved);
   }
   console.log('PASS Quiet Reader',JSON.stringify({width,mode,original:count,focused:1,initialHeight,quietHeight:measured.height,buttons:measured.buttons}));
  }finally{await c.close()}
 }
 const c=await context(390,'soft');
 try{
  const p=await c.newPage();await p.goto(base+'reader/kaivalya-upanishad/chapter-1/#kaivalya-adyar-21');await p.locator(toggle).waitFor();
  const before=await identity(p);const original=before.find(x=>x.id==='kaivalya-adyar-21');assert(original.source.length>0);
  await p.locator(toggle).check();await exact(p,'kaivalya-adyar-21');
  assert.deepEqual(await identity(p),before);
  await p.locator('[data-reader-quiet-next]').click();await exact(p,'kaivalya-adyar-22');
  await p.goto(base+'reader/valmiki-ramayana/chapter-1/');
  await p.locator('[data-reader-prog'+'ress]').waitFor();assert.equal(await p.locator(toggle).count(),0);assert.equal(await visible(p).count(),1);
  console.log('PASS source-linked Kaivalya and single-passage chapter')
 }finally{await c.close()}
 const n=await context(390,'soft',false);
 try{const p=await n.newPage();await p.goto(base+'reader/bhagavad-gita/chapter-2/#gita-2-47');assert.equal(await p.locator(toggle).count(),0);assert.equal(await visible(p).count(),72);console.log('PASS no-JavaScript complete original remains visible');}finally{await n.close()}
}finally{await browser.close();server.kill()}
