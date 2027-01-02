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
const expectedEditions=["adhyatma-ramayanam-kilippattu","aitareya-upanishad","ashtavakra-gita","atharvaveda-paippalada","bhagavad-gita","brahma-sutra","chandogya-upanishad","devi-mahatmya","gunamala","hanuman-chalisa","hatha-yoga-pradipika","isha-upanishad","kaivalya-upanishad","kaivalya-upanishad-aiyar-1914","katha-upanishad","kaushitaki-upanishad","kaushitaki-upanishad-cowell-1861","kena-upanishad","kena-upanishad-muller-1879","mahabharata","maitri-upanishad-muller-1884","manache-shlok","manache-shlok-1891","mundaka-upanishad","narayana-upanishad","paduka-panchaka","patanjali-yoga-sutras","prashna-upanishad","ramcharitmanas","sanatsujatiya-telang-1882","shvetashvatara-upanishad","shvetashvatara-upanishad-muller-1884","taittiriya-upanishad","tiruppavai","valmiki-ramayana","yajnavalkya-smriti","yamuna-catuhshloki","yamuna-stotraratna"];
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
    const shelfIsPublished=await p.getByRole('link',{name:'Licensed Recording Shelf',exact:true}).count();
    assert.ok(shelfIsPublished<=1);
    await p.getByRole('link',{name:'Rights and Credits Register',exact:true}).click();
    await p.waitForURL(root+'tools/rights-and-credits/');
    const rights=p.getByRole('main').filter({has:p.getByRole('heading',{name:'Rights and Credits Register',exact:true})});
    await rights.getByRole('heading',{name:'External works and library links'}).waitFor();
    for (const [name,destination] of [
      ['Find devotional works','find/'],
      ['Scriptures & Books Library','library/'],
      ['Report a missing credit or unclear reuse terms','tools/feedback/'],
    ]) {
      const href=await rights.getByRole('link',{name,exact:true}).getAttribute('href');
      assert.equal(new URL(href,p.url()).href,root+destination);
    }
    const shelf=rights.getByRole('link',{name:'Open Licensed Recording Shelf',exact:true});
    assert.equal(await shelf.count(),shelfIsPublished);
    if (await shelf.count()) {
      const url=new URL(await shelf.getAttribute('href'),p.url()).href;
      assert.equal(url,root+'tools/recording-shelf/');
      assert.equal((await ctx.request.get(url)).status(),200);
    }
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    assert.equal(creditRequests,0,'Rights register must not make external credit requests');
    await rights.getByRole('link',{name:'Open Source Explorer',exact:true}).click();
    await p.waitForURL(root+route);
    await p.getByRole('heading',{name:'Source Explorer',exact:true}).waitFor();
    const books=p.locator('details[id^="source-"]');
    assert.deepEqual((await books.evaluateAll(rows=>rows.map(row=>row.id.slice(7)))).sort(),expectedEditions);
    const maitri=p.locator('#source-maitri-upanishad-muller-1884');
    await maitri.locator('summary').focus();
    await p.keyboard.press('Enter');
    assert.equal(await maitri.getAttribute('open'),'');
    assert.equal(await maitri.getByRole('link',{name:'Public domain (historical English translation)',exact:true}).getAttribute('href'),'https://creativecommons.org/publicdomain/mark/1.0/');
    assert.match(await maitri.textContent(),/often purely tentative/);
    assert.match(await maitri.textContent(),/Complete 72 numbered English translation passages/);
    assert.equal(new URL(await maitri.getByRole('link',{name:'Open Maitri Upanishad — Müller (1884) in Sacred Reader',exact:true}).getAttribute('href'),p.url()).href,root+'reader/maitri-upanishad-muller-1884/');
    const kena=p.locator('#source-kena-upanishad-muller-1879');
    await kena.locator('summary').focus();await p.keyboard.press('Enter');
    assert.equal(await kena.getAttribute('open'),'');
    assert.match(await kena.textContent(),/Complete 35 numbered English translation passages/);
    assert.match(await kena.textContent(),/hypothetical/);
    assert.equal(new URL(await kena.getByRole('link',{name:'Open Kena Upanishad — Müller (1879) in Sacred Reader',exact:true}).getAttribute('href'),p.url()).href,root+'reader/kena-upanishad-muller-1879/');
    const narayana=p.locator('#source-narayana-upanishad');
    await narayana.locator('summary').focus();
    await p.keyboard.press('Enter');
    assert.equal(await narayana.getAttribute('open'),'');
    assert.equal(await narayana.getByRole('link',{name:'CC0 1.0 Universal',exact:true}).getAttribute('href'),'https://creativecommons.org/publicdomain/zero/1.0/');
    assert.equal(await narayana.locator('a[href="https://ambuda.org/texts/narayanatharvashiraupanishat/"]').count(),1);
    assert.match(await narayana.textContent(),/five numbered native passages/);
    assert.match(await narayana.textContent(),/four distinct ancillary units/);
    assert.equal(new URL(await narayana.getByRole('link',{name:'Open Narayana Upanishad in Sacred Reader',exact:true}).getAttribute('href'),p.url()).href,root+'reader/narayana-upanishad/');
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
    const editions=p.locator('[data-reader-edition]');
    const counts=await editions.count();
    assert.equal(counts,expectedEditions.length);
    assert.deepEqual((await editions.evaluateAll(rows=>rows.map(row=>row.dataset.readerEdition))).sort(),expectedEditions);
    assert.equal(await p.locator('[data-reader-edition="narayana-upanishad"] [data-reader-edition-status]').textContent(),
      'Original text hosted here. English: 1 of 9 passages reviewed.');
    assert.equal(await p.locator('[data-reader-edition="paduka-panchaka"] [data-reader-edition-status]').textContent(),
      'Original text hosted here. English: 5 of 7 passages reviewed.');
    assert.equal(await editions.locator('[data-reader-edition-status]').count(),counts);
    assert.match(await editions.locator('[data-reader-edition-status]').first().textContent(),/Original text hosted here/);
    assert.match(await p.locator('[data-reader-edition="bhagavad-gita"] [data-reader-edition-status]').textContent(),
      /English: 582 of 701 passages reviewed/);
    assert.match(await p.locator('[data-reader-edition="hanuman-chalisa"] [data-reader-edition-status]').textContent(),
      /No reviewed translation hosted/);
    await p.getByRole('link',{name:/Source Explorer: editions, credits and reuse/}).click();
    await p.waitForURL(root+route);
    await p.goto(root+'library/');
    const libraryLinks=p.locator('a[data-book-link-kind]');
    assert.ok(await libraryLinks.count()>30);
    assert.ok(await libraryLinks.evaluateAll(rows=>rows.every(link=>
      link.querySelector('small')?.textContent.includes('Internet needed') &&
      link.getAttribute('aria-description')?.includes('Internet needed') &&
      new URL(link.href).origin!==location.origin)));
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await ctx.close();
    console.log('PASS Source Explorer links, keyboard and credit privacy: '+width+'px JS='+javaScriptEnabled);
  }
} finally {await browser.close();server.kill();}
