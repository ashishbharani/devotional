import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,stat,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';

const site=path.resolve(process.env.HDC_SITE_DIR||'site'), brand='Divine Hindu Cosmos';
const shots=process.env.HDC_SCREENSHOTS || 'work/hdc-plugin-audit';
await mkdir(shots,{recursive:true});
const scripts=['universal-search','section-pager','navigation','abp-transliterate','abp-i18n','abp-firebase-config','abp-firebase','abp-favourites','abp-auth','abp','abp-route-features','abp-panchang','abp-ephemeris','abp-pwa','abp-a11y','feedback'];
const server=createServer(async(req,res)=>{try{
  const url=new URL(req.url,'http://localhost');
  assert.ok(url.pathname.startsWith('/devotional/'));
  let file=path.resolve(site,decodeURIComponent(url.pathname.slice(12)));
  assert.ok(file===site || file.startsWith(site+path.sep));
  if((await stat(file)).isDirectory())file=path.join(file,'index.html');
  res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.wasm':'application/wasm'})[path.extname(file)]||'application/octet-stream'}).end(await readFile(file));
}catch{res.writeHead(404).end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base=`http://127.0.0.1:${server.address().port}/devotional/`;
const browser=await chromium.launch();
try {
 for(const width of [390,1440]) {
  const context=await browser.newContext({viewport:{width,height:1000},serviceWorkers:'block',reducedMotion:'reduce',isMobile:width<600,hasTouch:width<600});
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://fonts.googleapis.com/**',r=>r.fulfill({body:'',contentType:'text/css'}));
  // Exercise the real offline/guest path, not a fabricated Firebase user or
  // replacement plugin. Real provider handoff is audited separately, manually.
  await page.route('https://www.gstatic.com/firebasejs/**',r=>r.abort());
  await page.goto(base);
  assert.equal(await page.title(),brand);
  for(const name of scripts)assert.equal(await page.locator(`script[src$="javascripts/${name}.js"]`).count(),1,`connected once: ${name}`);
  assert.equal(await page.locator('script[src$="javascripts/abp-directory.js"]').count(),0,'A–Z not loaded outside its route');
  assert.equal(await page.locator('script[src$="javascripts/abp-japa.js"]').count(),0,'unrelated Home must not load Japa');
  assert.equal(await page.locator('script[src$="javascripts/abp-daily.js"]').count(),1,'Daily-owning base Home retains one controller');
  await page.goto(base+'a-z/');
  await page.locator('.abp-directory[data-ready]').waitFor();
  assert.equal(await page.locator('script[src$="javascripts/abp-directory.js"]').count(),1,'direct A–Z feature connected once');
  await page.locator('.abp-directory [data-letter="A"]').click();
  await page.locator('#abp-directory-results li').first().waitFor({timeout:30000});
  assert.equal(await page.locator('.abp-directory [data-letter="A"]').getAttribute('aria-pressed'),'true');
  await page.goto(base);
  assert.equal(await page.locator('.md-header__topic').first().innerText(),brand);
  assert.equal(await page.locator('a[data-md-component="logo"]').getAttribute('aria-label'),brand);
  assert.doesNotMatch(await page.locator('body').innerText(),/\b(?:UDHC|UHDC)\b|Ultimate Hindu Devotional/i);
  await page.evaluate(()=>localStorage.setItem('abp-japa-state-v1',JSON.stringify({name:'Preserved practice',count:12,target:108,today:12,day:[new Date().getFullYear(),String(new Date().getMonth()+1).padStart(2,'0'),String(new Date().getDate()).padStart(2,'0')].join('-')})));
  await page.goto(base+'japa-counter/');
  assert.equal(await page.locator('script[src$="javascripts/abp-japa.js"]').count(),1,'owning Japa page connects the controller once');
  assert.equal(await page.locator('script[src$="javascripts/abp-daily.js"]').count(),0,'Japa route does not load Daily');
  assert.equal(await page.locator('#abp-japa-count').textContent(),'12','legacy Japa data retained');
  await page.locator('#abp-japa-tap').click();
  assert.equal(await page.locator('#abp-japa-count').textContent(),'13');
  await page.locator('#abp-japa-undo').click();
  await page.reload();
  assert.equal(await page.locator('#abp-japa-count').textContent(),'12','Japa undo and reload persist');
  assert.equal(await page.locator('#abp-japa-name').inputValue(),'Preserved practice');
  await page.goto(base+'categories/01-deities-sub-deities-and-divine-forms/ganesha/');
  const heart=page.locator('.abp-favourite').first();
  await page.waitForFunction(()=>Boolean(window.abpFavourites));
  await heart.click();
  await page.waitForFunction(()=>document.querySelector('.abp-favourite')?.getAttribute('aria-pressed')==='true');
  await page.reload();
  await page.waitForFunction(()=>document.querySelector('.abp-favourite')?.getAttribute('aria-pressed')==='true');
  await page.goto(base+'favourites/');
  await page.waitForFunction(()=>document.querySelectorAll('#abp-favourites-list li').length===1);
  assert.ok(await page.evaluate(async()=>(await indexedDB.databases()).some(db=>db.name==='udhc-favourites')),'legacy favourites DB retained');
  if(width<1200)await page.locator('.abp-menu-toggle').click();
  await page.locator('.abp-language-btn').click();
  await page.locator('[data-lang="hi"]').click();
  await page.reload();
  assert.equal(await page.locator('html').getAttribute('lang'),'hi');
  assert.equal(await page.evaluate(()=>localStorage.getItem('abp-language')),'hi');
  if(width<1200)await page.locator('.abp-menu-toggle').click();
  await page.locator('.abp-language-btn').click();
  await page.locator('[data-lang="en"]').click();
  if(width<1200)await page.locator('.abp-menu-close').click();
  await page.locator('.abp-a11y-btn').click();
  await page.locator('.abp-a11y-dialog [name="motion"]').check();
  await page.locator('.abp-a11y-dialog [data-close]').click();
  await page.reload();
  assert.ok(await page.locator('html').evaluate(el=>el.classList.contains('abp-still')));
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('abp-a11y')).motion),true);
  await page.locator('label[title="Switch to dark (lamp-light) mode"]').click();
  await page.reload();
  assert.equal(await page.locator('body').getAttribute('data-md-color-scheme'),'abp-dark','theme choice survives reload');
  await page.locator('label[title="Switch to light (parchment) mode"]').click();
  await page.reload();
  assert.equal(await page.locator('body').getAttribute('data-md-color-scheme'),'abp-light');
  if(width<=390) {
    await page.goto(base+'tools/indian-ephemeris/');
    const table=page.getByRole('table',{name:/Navagraha positions/});
    await table.waitFor({timeout:60000});
    assert.equal(await table.getByRole('columnheader',{name:'Position within Rashi',exact:true}).count(),1);
    for(const mobileWidth of [320,390]){
     await page.setViewportSize({width:mobileWidth,height:1000});
     const metrics=await table.evaluate(el=>{
       const port=el.closest('.eph-scroll');
       const row=el.tBodies[0].rows[0], bounds=row.getBoundingClientRect();
       const cells=[...row.cells].slice(1).map((cell,i)=>{
         const label=cell.querySelector('.eph-cell-label'), box=cell.getBoundingClientRect();
         return {label:label?.textContent,header:el.tHead.rows[0].cells[i+1].textContent,
           labelVisible:label?.getBoundingClientRect().height>0,
           value:[...cell.childNodes].some(n=>n!==label&&n.textContent.trim()),
           fits:box.left>=bounds.left&&box.right<=bounds.right+1&&box.right<=innerWidth};
       });
       return {overflow:port.scrollWidth-port.clientWidth,cells};
     });
     assert.ok(metrics.overflow<=1,'instant results need no sideways scroll');
     assert.equal(metrics.cells.length,11);
     for(const cell of metrics.cells){
       assert.equal(cell.label,cell.header,'each value repeats its own column heading');
       assert.ok(cell.labelVisible&&cell.value&&cell.fits,JSON.stringify(cell));
     }
     console.log(`PASS Ephemeris mobile labels and value containment at ${mobileWidth}px`);
    }
  }
  if(width===1440) {
    await page.goto(base+'date-converter/');
    await page.waitForFunction(()=>Boolean(document.querySelector('[data-panchang-view="converter"]')?._panchangSettings));
    await page.locator('[data-convert-gregorian]').fill('2026-10-15');
    await page.locator('[data-convert-gregorian-button]').click();
    await page.waitForFunction(()=>document.querySelector('[data-panchang-status]')?.textContent==='Date conversion complete.',null,{timeout:60000});
    assert.ok(await page.locator('[data-converter-output]').isVisible(),'existing converter produces output');
    await page.goto(base+'tools/indian-ephemeris/');
    await page.waitForFunction(()=>document.querySelector('.eph [data-status]')?.textContent.startsWith('Calculation complete.'),null,{timeout:60000});
    assert.equal(await page.locator('.eph-cell-label').first().isVisible(),false,'desktop uses the table header, not duplicate labels');
    const coordinates=await page.locator('.eph [name="latitude"],.eph [name="longitude"],.eph [name="timezone"]').evaluateAll(fields=>fields.map(f=>f.value));
    assert.equal(coordinates.length,3);
    await page.locator('.eph [data-mode="date"]').click();
    await page.locator('.eph [name="date"]').fill('2026-10-15');
    await page.locator('.eph [data-calculate]').click();
    await page.waitForFunction(()=>document.querySelector('.eph [data-status]')?.textContent.startsWith('Calculation complete.'),null,{timeout:60000});
    await page.locator('.eph [data-mode="month"]').click();
    await page.locator('.eph [name="month"]').fill('2026-10');
    await page.locator('.eph [data-calculate]').click();
    await page.waitForFunction(()=>document.querySelector('.eph [data-status]')?.textContent.startsWith('Monthly calculation complete.'),null,{timeout:60000});
    assert.ok(await page.locator('.eph [data-results]').isVisible(),'existing monthly ephemeris produces output');
    // Monthly values now carry a phone-only label. Desktop still presents the
    // original wide comparison with its visible native column headers.
    const monthly = await page.locator('.eph-month').evaluate(table => {
      const headers = [...table.tHead.rows[0].cells];
      const rows = [...table.tBodies[0].rows];
      const cells = rows.flatMap(row => [...row.cells].slice(1).map((cell, index) => {
        const label = cell.querySelector('.eph-cell-label');
        return { matches: label?.textContent === headers[index + 1].textContent,
          hidden: label?.getBoundingClientRect().height === 0,
          value: [...cell.childNodes].some(node => node !== label && node.textContent.trim()) };
      }));
      return { rows: rows.length, columns: headers.length, display: getComputedStyle(table).display,
        headersVisible: headers.every(header => header.getBoundingClientRect().height > 0),
        allLabelsHidden: cells.every(cell => cell.matches && cell.hidden && cell.value) };
    });
    assert.equal(monthly.rows,31);
    assert.ok(monthly.columns>=10&&monthly.display==='table'&&monthly.headersVisible&&monthly.allLabelsHidden,
      'desktop monthly comparison remains a native table, with phone-only labels hidden: '+JSON.stringify(monthly));
    assert.deepEqual(await page.locator('.eph [name="latitude"],.eph [name="longitude"],.eph [name="timezone"]').evaluateAll(fields=>fields.map(f=>f.value)),coordinates,'all three Ephemeris modes retain the same coordinates/timezone');
  }
  for(const route of ['library/','foreword/']) {
    await page.goto(base+route);
    for(const n of ['abp-japa.js','abp-daily.js']) assert.equal(await page.locator(`script[src$="javascripts/${n}"]`).count(),0,'unrelated '+route+' must not load '+n);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'locked layout remains contained');
    for(const cls of ['.abp-account','.abp-language-btn','.abp-a11y-btn'])assert.equal(await page.locator(cls).count(),1,'no duplicate controls after navigation');
    await page.mouse.move(0,0);
    await page.screenshot({path:path.join(shots,`${route.replace('/','')}-${width}.jpg`),type:'jpeg',quality:85});
  }
  assert.deepEqual(errors,[]);
  await context.close();
  console.log(`PASS Divine Hindu Cosmos plugins ${width}px: imports, guest favourites/legacy DB, Japa/legacy state, language, accessibility, persistent theme, navigation, console`);
 }
 const context=await browser.newContext({serviceWorkers:'allow'}),page=await context.newPage();
 await page.route('https://fonts.googleapis.com/**',r=>r.fulfill({body:'',contentType:'text/css'}));
 await page.route('https://www.gstatic.com/firebasejs/**',r=>r.abort());
 await page.goto(base);
 await page.evaluate(()=>navigator.serviceWorker.ready);
 await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));
 for(const n of ['abp-route-features.js','abp-ask-library.js','abp-directory.js','abp-gita-picker.js'])
   assert.ok(await page.evaluate(async u=>!!(await caches.match(u)),base+'javascripts/'+n),'initial offline shell preserves '+n);
 for(const file of ['navigation.css','royal-home.css','sacred-site.css','hdc-header.css']) {
   assert.ok(await page.evaluate(async url=>Boolean(await caches.match(url)),base+'stylesheets/'+file),`makeover stylesheet in first-install shell: ${file}`);
 }
 for(const file of ['navigation-corner-light.webp','navigation-corner-light-right.webp','navigation-corner-dark.webp','navigation-corner-dark-right.webp','navigation-lotus-clear.webp']) {
   assert.ok(await page.evaluate(async url=>Boolean(await caches.match(url)),base+'assets/images/hdc-brand/'+file),`approved header ornament cached offline: ${file}`);
 }
 assert.ok(await page.evaluate(async()=>(await caches.keys()).some(key=>key.startsWith('udhc-shell-'))),'legacy cache protocol retained');
 await context.setOffline(true);await page.reload();
 assert.equal(await page.title(),brand);
 assert.equal(await page.locator('.abp-navigation').evaluate(el=>getComputedStyle(el).borderBottomStyle),'solid','approved navigation style available offline');
 await page.goto(base+'offline/');
 assert.equal(await page.title(),'You are offline | '+brand);
 await context.close();
 console.log('PASS Divine Hindu Cosmos PWA: real first-install precache includes makeover styles; offline homepage, fallback and canonical branding');
}finally{await browser.close();await new Promise(r=>server.close(r));}
