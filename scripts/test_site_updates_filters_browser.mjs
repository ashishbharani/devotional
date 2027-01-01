import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';

const root='http://127.0.0.1:4393/devotional/';
const server=spawn(process.execPath,['scripts/serve_header_preview.mjs'],{
  env:{...process.env,HDC_PREVIEW_PORT:'4393'},stdio:['ignore','pipe','inherit'],
});
let browser;
try {
  await new Promise((resolve,reject)=>{
    server.stdout.once('data',resolve);
    server.once('error',reject);
    server.once('exit',code=>reject(Error('preview server exited: '+code)));
  });
  browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
  for(const [width,javaScriptEnabled] of [[320,true],[768,true],[390,false]]) {
    const context=await browser.newContext({viewport:{width,height:900},javaScriptEnabled,serviceWorkers:'block'});
    await context.route('**/*',r=>r.request().url().startsWith(root)?r.continue():r.abort());
    const p=await context.newPage();
    await p.goto(root+'tools/');
    await p.getByRole('link',{name:'What’s new on Divine Hindu Cosmos',exact:true}).click();
    await p.waitForURL(root+'site-updates/');
    await p.getByRole('heading',{name:'What’s new on Divine Hindu Cosmos',level:1}).waitFor();
    const visible=p.locator('[data-site-update]:visible');
    assert.equal(await visible.count(),8);
    const form=p.locator('[data-updates-filter]');
    if(javaScriptEnabled) {
      await form.waitFor();
      for(const control of await form.locator('select, button').all()) {
        assert.ok((await control.boundingBox()).height>=44);
      }
      await p.getByLabel('Content language').selectOption('english');
      await p.getByLabel('Tool',{exact:true}).selectOption('reader');
      await p.getByRole('button',{name:'Apply filters'}).click();
      assert.equal(await visible.count(),2);
      const brahma=visible.filter({has:p.getByRole('heading',{name:'More English reading alongside the original Sanskrit',exact:true})});
      const gita=visible.filter({has:p.getByRole('heading',{name:'Reviewed English for Bhagavad Gītā 2.47',exact:true})});
      assert.equal(await brahma.count(),1);
      assert.equal(await gita.count(),1);
      assert.match(await brahma.innerText(),/selected passages alongside the original Sanskrit, not for the full work/);
      assert.match(await gita.innerText(),/one reviewed English passage/);
      assert.equal(await brahma.getByRole('link',{name:'Open Sacred Reader',exact:true}).evaluate(a=>new URL(a.href).pathname),'/devotional/reader/');
      assert.equal(await gita.getByRole('link',{name:'Read Bhagavad Gītā 2.47',exact:true}).evaluate(a=>new URL(a.href).pathname+new URL(a.href).hash),'/devotional/reader/bhagavad-gita/chapter-2/#gita-2-47');
      await p.getByLabel('Topic').selectOption('darshan');
      await p.getByRole('button',{name:'Apply filters'}).click();
      assert.equal(await visible.count(),0);
      assert.match(await form.getByRole('status').textContent(),/No matching updates/);
      await p.getByRole('button',{name:'Clear filters'}).click();
      await p.waitForFunction(()=>document.querySelector('[data-updates-count]').textContent==='8 updates');
      assert.equal(await visible.count(),8);
      assert.deepEqual(await form.locator('select').evaluateAll(nodes=>nodes.map(node=>node.value)),['','','']);
    } else assert.equal(await form.isVisible(),false);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await context.close();
    console.log('PASS Guest updates filters '+width+'px JS='+javaScriptEnabled);
  }
} finally {
  await browser?.close();
  server.kill();
}
