import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createRequire} from "node:module";
const {chromium} = createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT || "playwright");

const port = process.env.HDC_PREVIEW_PORT || '4389';
const base = `http://127.0.0.1:${port}/devotional/`;
const server = spawn(process.execPath, ['scripts/serve_header_preview.mjs'], {
  env: {...process.env, HDC_PREVIEW_PORT: port}, stdio: ['ignore', 'pipe', 'inherit']
});
let browser;
try {
  await new Promise((resolve, reject) => {
    server.stdout.once('data', resolve);
    server.once('error', reject);
    server.once('exit', code => reject(new Error(`Preview server exited: ${code}`)));
  });
  browser = await chromium.launch(process.env.HDC_CHROME ? {executablePath: process.env.HDC_CHROME} : {});
  for (const [width, javaScriptEnabled] of [[320,true], [375,true], [768,true], [320,false], [375,false], [768,false]]) {
    const context = await browser.newContext({viewport: {width, height: 900}, javaScriptEnabled, reducedMotion: 'reduce', serviceWorkers: 'block'});
    await context.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    assert.equal((await page.goto(base+'tools/')).status(), 200);
    const link = page.locator('main').getByRole('link', {name:'Install on your phone or tablet'});
    assert.equal(await link.count(),1);
    await link.click();
    assert.equal(page.url(),base+'tools/install-help/');
    await page.getByRole('heading',{name:'Install on your phone or tablet',level:1}).waitFor();
    const article = page.locator('main article');
    assert.equal(await article.locator('ol li').count(),8);
    assert.ok(await article.getByRole('heading',{name:'Android · Chrome',level:2}).isVisible());
    assert.ok(await article.getByRole('heading',{name:'iPhone or iPad · Safari',level:2}).isVisible());
    assert.match(await article.innerText(),/Create shortcut/);
    assert.match(await article.innerText(),/On iPad, tap View More/);
    assert.match(await article.innerText(),/On iPhone, if Add to Home Screen is missing, scroll to Edit Actions/);
    assert.match(await article.innerText(),/YouTube and other external links still need an internet connection/);
    assert.equal(await article.getByRole('link',{name:'Divine Hindu Cosmos',exact:true}).count(),2);
    for (const home of await article.getByRole('link',{name:'Divine Hindu Cosmos',exact:true}).all()) {
      assert.equal(await home.evaluate(node=>node.href),base);
    }
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth + 1),'no horizontal overflow');
    await article.getByRole('link',{name:'Back to Site tools'}).click();
    assert.equal(page.url(),base+'tools/');
    const updates=page.locator('main').getByRole('link',{name:'What’s new on Divine Hindu Cosmos',exact:true});
    await updates.waitFor({state:'visible'});
    assert.equal(await updates.count(),1);
    await updates.click();
    await page.waitForURL(base+'site-updates/');
    await page.getByRole('heading',{name:'What’s new on Divine Hindu Cosmos',level:1}).waitFor();
    const links=await page.locator('main article a').evaluateAll(els=>els.map(a=>a.href));
    for (const path of ['catalogue-updates/','find/#browse-without-typing','','tools/online-darshan/',
                        'tools/install-help/','reader/source-explorer/','tools/']) {
      assert.ok(links.includes(new URL(path,base).href),path);
    }
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth + 1),'updates must not overflow');
    await page.locator('main').getByRole('link',{name:'Back to Site tools',exact:true}).click();
    await page.waitForURL(base+'tools/');
    assert.deepEqual(errors,[]);
    await context.close();
    console.log(`PASS Tools → phone install guide → Tools at ${width}px (scripts ${javaScriptEnabled?'on':'off'})`);
  }
} finally {
  await browser?.close();
  server.kill();
}
