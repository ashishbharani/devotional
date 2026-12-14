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
    await context.close();
    console.log('PASS reading levels and exact passage link',width,javaScriptEnabled);
  }
} finally {
  await browser?.close();
  server.kill();
}
