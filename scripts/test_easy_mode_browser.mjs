/* Exercise the approved HTML entry point and real MkDocs destinations, with no remote dependencies. */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createReadStream, statSync } from "node:fs";
import { resolve, extname, sep } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.HDC_PLAYWRIGHT || "playwright");
const build = resolve(process.env.HDC_SITE_DIR || "site");
const mime = {".html":"text/html;charset=utf-8", ".css":"text/css", ".js":"text/javascript", ".mjs":"text/javascript", ".json":"application/json",
  ".webp":"image/webp", ".png":"image/png", ".svg":"image/svg+xml", ".webmanifest":"application/manifest+json", ".xml":"application/xml"};
const prefix = "/devotional/";
const server = createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (!url.pathname.startsWith(prefix)) return res.writeHead(404).end();
  const local = decodeURIComponent(url.pathname.slice(prefix.length));
  const filename = resolve(build, !local || local.endsWith("/") ? local + "index.html" : local);
  if (!filename.startsWith(build + sep)) return res.writeHead(404).end();
  try {
    if (!statSync(filename).isFile()) return res.writeHead(404).end();
  } catch { return res.writeHead(404).end(); }
  res.writeHead(200, {"Content-Type":mime[extname(filename)] || "application/octet-stream"});
  createReadStream(filename).pipe(res);
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const base = "http://127.0.0.1:" + server.address().port + prefix;
const browser = await chromium.launch({executablePath:process.env.HDC_CHROME || undefined});

async function active(page, home, on) {
  await page.waitForFunction(({home,on})=>{
    const r=document.documentElement;
    if(home) return r.hasAttribute('data-easy')===on &&
      (!on||(r.dataset.comfort==='largest'&&r.hasAttribute('data-clear')&&r.hasAttribute('data-still')));
    return r.classList.contains('abp-easy')===on &&
      (!on||['abp-text-2','abp-hc','abp-spacing','abp-underline','abp-still','abp-cards'].every(c=>r.classList.contains(c)));
  },{home,on});
}
try {
  for (const width of [320,390,768,1440]) {
    const p=await browser.newPage({viewport:{width,height:900},serviceWorkers:'block'});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.abort());
    await p.addInitScript(()=>{
      if(sessionStorage.getItem('easy-test-seeded'))return;
      sessionStorage.setItem('easy-test-seeded','yes');
      localStorage.setItem('abp-a11y',JSON.stringify({text:1,noshortcuts:true,unknownFlag:'keep'}));
    });
    await p.goto(base);
    await p.locator('#screen-comfort').click();
    let easy=p.getByRole('switch',{name:'Easy Mode',exact:true});
    assert.equal(await easy.isChecked(),false);
    const oldBox=await easy.locator('..').boundingBox();
    assert(oldBox&&oldBox.height>=44,width+' Easy Mode touch target');
    await easy.focus(); await p.keyboard.press('Space');
    assert.equal(await easy.isChecked(),true);
    await active(p,true,true);
    assert.equal(await p.locator('#motion').isDisabled(),true);
    await p.keyboard.press('Escape');
    assert.equal(await p.locator('#screen-comfort').evaluate(e=>e===document.activeElement),true);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+' home reflow');
    await p.goto(base+'reader/');
    await active(p,false,true);
    assert(await p.getByRole('heading',{level:1}).isVisible());
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+' reader reflow');
    const opener=p.locator('.abp-a11y-btn');
    await opener.click();
    easy=p.getByRole('switch',{name:'Easy Mode',exact:true});
    assert.equal(await easy.isChecked(),true);
    await easy.focus(); await p.keyboard.press('Space');
    assert.equal(await easy.isChecked(),false);
    await active(p,false,false);
    await p.keyboard.press('Escape');
    assert.equal(await opener.evaluate(e=>e===document.activeElement),true);
    assert(await p.evaluate(()=>document.documentElement.classList.contains('abp-text-1')&&!document.documentElement.classList.contains('abp-still')));
    const stored=await p.evaluate(()=>JSON.parse(localStorage.getItem('abp-a11y')));
    assert.deepEqual(stored,{text:1,noshortcuts:true,unknownFlag:'keep'});
    await p.goto(base);
    await active(p,true,false);
    assert.equal(await p.locator('html').getAttribute('data-comfort'),'large');
    assert.deepEqual(errors,[]);
    await p.close();
  }
  // #86: Sacred Reader's own size/spacing and the site-wide contrast
  // switch must coexist and restore independently after reloading a chapter.
  const reading = await browser.newPage({viewport:{width:390,height:900},serviceWorkers:'block'});
  await reading.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
  const chapter = base+'reader/bhagavad-gita/chapter-2/';
  await reading.goto(chapter);
  await reading.locator('[data-reader-options] > summary').click();
  const size = reading.locator('[data-reader-size]');
  const spacing = reading.locator('[data-reader-spacing]');
  await size.selectOption('1.5');
  await spacing.selectOption('2.2');
  const readingPanel = reading.locator('.abp-a11y-btn');
  const contrast = reading.locator('.abp-a11y-dialog input[name="contrast"]');
  const highContrast = () => reading.locator('html').evaluate(e=>e.classList.contains('abp-hc'));
  assert.equal(await highContrast(),false);
  await readingPanel.click(); await contrast.check(); await reading.keyboard.press('Escape');
  assert.equal(await highContrast(),true);
  assert.equal(await size.inputValue(),'1.5');
  assert.equal(await spacing.inputValue(),'2.2');
  await reading.reload();
  await reading.waitForFunction(()=>document.querySelector('[data-reader-size]').value==='1.5');
  assert.equal(await highContrast(),true);
  assert.equal(await spacing.inputValue(),'2.2');
  await readingPanel.click(); await contrast.uncheck(); await reading.keyboard.press('Escape');
  assert.equal(await highContrast(),false);
  assert.equal(await size.inputValue(),'1.5');
  assert.equal(await spacing.inputValue(),'2.2');
  await reading.close();
  const tabs = await browser.newContext({serviceWorkers:'block'});
  await tabs.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
  const settings = await tabs.newPage();
  const otherTab = await tabs.newPage();
  await settings.goto(base+'reader/');
  await otherTab.goto(base);
  await settings.locator('.abp-a11y-btn').click();
  const panel = settings.locator('.abp-a11y-dialog');
  const newerChoices = {text:3, contrast:true, motion:false, unknownFlag:'keep'};
  await otherTab.evaluate(p=>localStorage.setItem('abp-a11y',JSON.stringify(p)),newerChoices);
  await settings.waitForFunction(()=>document.querySelector('input[name="abp-size"][value="3"]').checked);
  const sharedEasy = panel.getByRole('switch',{name:'Easy Mode',exact:true});
  await sharedEasy.check();
  await active(otherTab,true,true);
  const storedPrefs = () => otherTab.evaluate(()=>JSON.parse(localStorage.getItem('abp-a11y')));
  assert.deepEqual(await storedPrefs(),{...newerChoices,easy:true});
  await otherTab.locator('#screen-comfort').click();
  await otherTab.getByRole('switch',{name:'Easy Mode',exact:true}).uncheck();
  await active(settings,false,false);
  assert.equal(await sharedEasy.isChecked(),false);
  assert.deepEqual(await storedPrefs(),newerChoices);
  await tabs.close();

  const p=await browser.newPage({viewport:{width:320,height:900},serviceWorkers:'block', reducedMotion:'reduce'});
  await p.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.abort());
  await p.addInitScript(()=>{Object.defineProperty(window,'localStorage',{get(){throw new Error('Storage blocked');}})});
  await p.goto(base);
  await p.locator('#screen-comfort').click();
  let e=p.getByRole('switch',{name:'Easy Mode',exact:true});
  await e.check();
  await active(p,true,true);
  await e.uncheck();
  await active(p,true,false);
  assert.equal(await p.locator('html').evaluate(e=>e.hasAttribute('data-still')),true);
  await p.close();
  const staticPage=await browser.newPage({javaScriptEnabled:false,viewport:{width:320,height:900}});
  await staticPage.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.abort());
  await staticPage.goto(base,{waitUntil:'domcontentloaded'});
  const original=staticPage.locator('noscript a').filter({hasText:'Open Sacred Reader'});
  await original.click();
  await staticPage.waitForURL(base+'reader/');
  assert(await staticPage.getByRole('heading',{level:1}).isVisible());
  await staticPage.close();
  console.log('PASS Easy Mode on home and generated Reader at 320/390/768/1440; keyboard, cross-tab preferences, reduced motion, blocked storage and no-JS navigation.');
} finally {
  await browser.close();
  await new Promise(r=>server.close(r));
}
