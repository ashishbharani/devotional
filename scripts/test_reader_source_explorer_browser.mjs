import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT||'playwright');
const port='4391';
const server=spawn(process.execPath,['scripts/serve_header_preview.mjs'],
  {env:{...process.env,HDC_PREVIEW_PORT:port},stdio:['ignore','pipe','inherit']});
await new Promise((resolve,reject)=>{
  server.stdout.once('data',resolve);
  server.once('error',reject);
  server.once('exit',c=>reject(Error('preview server exited: '+c)));
});
const browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
const root='http://127.0.0.1:'+port+'/devotional/';
const route='reader/source-explorer/';
try {
  for (const [width,javaScriptEnabled] of [[320,true],[768,true],[390,false]]) {
    const ctx=await browser.newContext({viewport:{width,height:850},javaScriptEnabled,serviceWorkers:'block'});
    let creditRequests=0;
    await ctx.route('**/*',r=>{
      if (r.request().url().startsWith(root)) return r.continue();
      if (/gretil|creativecommons|github\.com|sanskritlibrary|wikisource/i.test(r.request().url())) creditRequests++;
      return r.abort();
    });
    const p=await ctx.newPage();
    await p.goto(root+'tools/');
    await p.getByRole('link',{name:'Source Explorer',exact:true}).click();
    await p.waitForURL(root+route);
    await p.getByRole('heading',{name:'Source Explorer',exact:true}).waitFor();
    const books=p.locator('details[id^="source-"]');
    assert.equal(await books.count(),22);
    const book=p.locator('#source-hanuman-chalisa');
    const title=book.locator('summary');
    await title.focus();
    await p.keyboard.press('Enter');
    assert.equal(await book.getAttribute('open'),'');
    assert.ok(await book.getByRole('link',{name:'MIT',exact:true}).isVisible());
    const target=await book.getByRole('link',{name:'Open Hanuman Chalisa in Sacred Reader',exact:true}).getAttribute('href');
    assert.equal(new URL(target,p.url()).href,root+'reader/hanuman-chalisa/');
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    assert.equal(creditRequests,0,'Reading credits must not make external requests');
    await book.getByRole('link',{name:'Open Hanuman Chalisa in Sacred Reader',exact:true}).click();
    await p.waitForURL(root+'reader/hanuman-chalisa/');
    await p.getByRole('link',{name:'All books',exact:true}).click();
    await p.waitForURL(root+'reader/');
    await p.getByRole('link',{name:/Source Explorer: editions, credits and reuse/}).click();
    await p.waitForURL(root+route);
    await ctx.close();
    console.log('PASS Source Explorer links, keyboard and credit privacy: '+width+'px JS='+javaScriptEnabled);
  }
} finally {await browser.close();server.kill();}
