import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';

const base = 'http://127.0.0.1:4389/devotional/';
const server = spawn(process.execPath, ['scripts/serve_header_preview.mjs'], {
  env: {...process.env, HDC_PREVIEW_PORT: '4389'}, stdio: ['ignore','pipe','inherit'],
});
let browser;
try {
  await new Promise((resolve,reject) => {
    server.stdout.once('data',resolve);
    server.once('error',reject);
    server.once('exit',code => reject(Error('Preview exited: ' + code)));
  });
  browser = await chromium.launch({executablePath: process.env.HDC_CHROME || undefined});
  for (const [width, javaScriptEnabled] of [[320,true],[768,true],[390,false]]) {
    const context = await browser.newContext({viewport:{width,height:900},javaScriptEnabled,serviceWorkers:'block'});
    await context.route('**/*',route => route.request().url().startsWith(base) ? route.continue() : route.abort());
    const page = await context.newPage();
    await page.goto(base+'reader/');
    const guide = page.locator('[data-reader-level-guide]');
    await guide.locator('summary').click();
    const select = guide.getByLabel('Reading level',{exact:true});
    const groups = guide.locator('[data-reader-level]:visible');
    assert.equal(await groups.count(),3);
    if (javaScriptEnabled) {
      assert.ok((await select.boundingBox()).height >= 44);
      for (const level of ['introductory','intermediate','specialist']) {
        await select.selectOption(level);
        assert.equal(await groups.count(),1);
        assert.equal(await groups.first().getAttribute('data-reader-level'),level);
        assert.equal(await guide.getByRole('status').textContent(),'2 reading suggestions');
      }
      await select.selectOption('');
      assert.equal(await groups.count(),3);
    } else assert.equal(await select.isVisible(),false);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await guide.getByRole('link',{name:'Read one passage on action and its fruits'}).click();
    await page.waitForURL(base+'reader/bhagavad-gita/chapter-2/#gita-2-47');
    await page.locator('#gita-2-47').waitFor({state:'attached'});
    const shortcuts=page.getByRole('navigation',{name:'Reading shortcuts'});
    await shortcuts.getByRole('link',{name:'Jump to first passage'}).click();
    await page.waitForURL(base+'reader/bhagavad-gita/chapter-2/#gita-2-1');
    await page.locator('#gita-2-1').getByRole('link',{name:'Next passage'}).click();
    await page.waitForURL(base+'reader/bhagavad-gita/chapter-2/#gita-2-2');
    const listening=shortcuts.getByRole('link',{name:'Jump to listening controls'});
    assert.equal(await listening.isVisible(),javaScriptEnabled);
    if(javaScriptEnabled){
      await listening.click();
      await page.waitForURL(base+'reader/bhagavad-gita/chapter-2/#reader-listen-shortcut-target');
      await page.locator('[data-reader-listen][open]').waitFor();
      assert.equal(await page.locator('[data-reader-listen]').getAttribute('open'),'');
    }
    await shortcuts.getByRole('link',{name:'Jump to edition sources'}).click();
    await page.waitForURL(base+'reader/bhagavad-gita/chapter-2/#reader-edition-sources');
    await page.getByRole('heading',{name:'Edition sources'}).waitFor();
    const offline=page.locator('[data-offline-save]');
    assert.equal(await offline.locator('a[download]').count(),0);
    assert.equal(await page.getByRole('link',{name:/Download Sanskrit chapter/}).count(),0);
    const save=offline.locator('[data-save-offline]');
    if(javaScriptEnabled) await save.waitFor({state:'visible'});
    else assert.equal(await save.isVisible(),false);
    assert.equal(await save.getAttribute('data-offline-chapter'),'2');
    const declaredSize=Number(await save.getAttribute('data-size'));
    const payloadURL=base+'assets/reader-offline/bhagavad-gita-chapter-2.txt';
    const payload=await context.request.get(payloadURL);
    assert.equal(payload.status(),200);
    const bytes=await payload.body();
    assert.equal(bytes.length,declaredSize);
    const {createHash}=await import('node:crypto');
    assert.equal(createHash('sha256').update(bytes).digest('hex'), await save.getAttribute('data-sha256'));
    assert.match(bytes.toString('utf8'),/कर्मण्येवाधिकारस्ते/);
    assert.match(bytes.toString('utf8'),/unlicense[.]org/);
    for(const [guide,link,destination] of [
      ['prayer-stories','Chaupai 9','hanuman-chalisa/chapter-1/#chalisa-chaupai-9'],
      ['sacred-symbols','Bhagavad Gita 5.10','bhagavad-gita/chapter-5/#gita-5-10'],
    ]){
      await page.goto(base+'reader/'+guide+'/');
      await page.getByRole('link',{name:link,exact:true}).click();
      await page.waitForURL(base+'reader/'+destination);
      await page.locator('#'+destination.split('#')[1]).waitFor();
    }
    await context.close();
    console.log('PASS reading levels and exact passage link',width,javaScriptEnabled);
  }
} finally {
  await browser?.close();
  server.kill();
}
