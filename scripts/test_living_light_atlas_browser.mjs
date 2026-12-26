/* Responsive thumbnails: witness actual image requests, full approved scenes and offline fallback. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {readFile,stat,readdir} from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';
const site=path.resolve(process.env.HDC_SITE_DIR||'site');
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const server=createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://localhost');
 if(!u.pathname.startsWith('/devotional/'))return res.writeHead(404).end();
 let f=path.resolve(site,decodeURIComponent(u.pathname.slice(12)));
 if(f!==site&&!f.startsWith(site+path.sep))return res.writeHead(403).end();
 if((await stat(f)).isDirectory())f=path.join(f,'index.html');
 res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream'}).end(await readFile(f));
}catch{res.writeHead(404).end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port+'/devotional/';
const browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
const masters={find:'cba36562bab55481.webp',reader:'dhc-reader-lamp-room.webp',panchang:'9c861220c8d146bc.webp'};
const selectors={find:'#find .feature-art img',reader:'#reader .reader-lamp-scene img[src="assets/images/dhc-reader-lamp-room.webp"]',panchang:'#panchang .feature-art img'};
const widths=[[320,2],[390,2],[390,3],[768,2],[1440,1],[1440,2]];
const inkPath='assets/images/reader-manuscript-ink-1e6e128b92175055.png';
for(const [asset,sha] of [['assets/images/dhc-reader-lamp-room.webp','e35f74ffe45364c1a89c62f88688915c6b69bdbbaf7a91ffa7512b6a4f9e2ff1'],[inkPath,'1e6e128b92175055afcc9b074075ccb4cf997d0b34473de8abbe2c5a8ca44d7f']]) assert.equal(createHash('sha256').update(await readFile(path.join(site,asset))).digest('hex'),sha,'exact approved Reader artwork bytes: '+asset);
async function verifyReaderInk(page){
 const ink=page.locator('#reader .reader-lamp-scene img.hdc-reader-manuscript-ink');
 assert.equal(await ink.count(),1,'one exact decorative manuscript ink overlay');
 assert.equal(await ink.getAttribute('src'),inkPath);
 assert.equal(await ink.getAttribute('alt'),'','decorative ink must not repeat the accessible manuscript description');
 const bounds=await ink.evaluate(async el=>{await el.decode();const r=el.getBoundingClientRect(),art=el.parentElement.querySelector('img:not(.hdc-reader-manuscript-ink)'),a=art.getBoundingClientRect(),css=getComputedStyle(el);return {width:el.naturalWidth,height:el.naturalHeight,position:css.position,pointer:css.pointerEvents,delta:[r.x-a.x,r.y-a.y,r.width-a.width,r.height-a.height]};});
 assert.deepEqual([bounds.width,bounds.height,bounds.position,bounds.pointer],[1672,941,'absolute','none']);
 assert.ok(bounds.delta.every(x=>Math.abs(x)<1.5),'static decorative ink preserves base art geometry: '+JSON.stringify(bounds.delta));
 assert.equal(await page.locator('#reader .reader-lamp-scene').getByRole('img').count(),1,'only the original descriptive hero is exposed as an image');
}
// Panchang can atomically replace its original image with a same-size, computed
// clean sky source after the first decode. Retry only a confirmed source change.
async function decodeFullHero(hero,room){
 await hero.scrollIntoViewIfNeeded();
 assert.ok(await hero.evaluate(async img=>{
   for(let i=0;i<3;i++){
     const before=img.src;
     try{await img.decode();return img.naturalWidth>=1536;}
     catch(error){if(img.src===before)throw error;}
   }
   throw Error('Hero source remained unstable');
 }), 'decoded full-width original or source-registered illustration: '+room);
}
async function exerciseAtlas(page,room,dpr,fallback=false){
 for(const tile of await page.locator('.atlas-tile').all()){
   await tile.scrollIntoViewIfNeeded();
   const id=await tile.getAttribute('data-room-link'),img=tile.locator('.atlas-thumb img');
   assert.equal(await img.count(),1,id+' has one complete atlas view');
   const box=await img.evaluate(async el=>{try{await el.decode();}catch(e){throw Error('Could not decode '+(el.currentSrc||el.src));}const b=el.getBoundingClientRect();return {src:el.currentSrc,natural:el.naturalWidth,w:b.width,h:b.height,fit:getComputedStyle(el).objectFit};});
   assert.ok(box.natural>0&&box.fit==='contain'&&Math.abs(box.w/box.h-16/9)<.05,id+' full uncropped view');
   if(masters[id]&&!fallback){
     if(id===room)assert.ok(box.src.endsWith(masters[id]),'active tile reuses original scene');
     else {
       const physical=box.src.match(/-(320|480|640)-[a-f\d]{16}\.webp$/);
       assert.ok(physical&&+physical[1]>=Math.min(640,Math.floor(box.w*dpr)-2),'responsive atlas source covers tile density: '+JSON.stringify({id,box,dpr}));
     }
   }
 }
}
try{
 let cases=0;
 for(const [width,dpr] of widths)for(const room of ['welcome','darshan','find','reader','panchang']){
   const context=await browser.newContext({viewport:{width,height:844},deviceScaleFactor:dpr,serviceWorkers:'block',reducedMotion:'reduce'});
   await context.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
   const p=await context.newPage(),requests=[],errors=[];
   p.on('request',r=>requests.push(new URL(r.url()).pathname));p.on('pageerror',e=>errors.push(e.message));
   assert.equal((await p.goto(base+(room==='welcome'?'':'#'+room))).status(),200);
   await p.waitForFunction(room=>document.documentElement.dataset.roomActive===room,room);
   if(selectors[room]){
      const hero=p.locator(selectors[room]);await decodeFullHero(hero,room);
   }
   if(room==='reader')await verifyReaderInk(p);
   await exerciseAtlas(p,room,dpr);
   for(const [id,name] of Object.entries(masters)){
     assert.equal(requests.some(r=>r.endsWith('/'+name)),id===room,'full master downloaded only for active room '+id);
     if(id===room)assert.ok(!requests.some(r=>r.includes('/dhc-atlas-'+id+'-')),'no duplicate derivative request for active '+id);
   }
   assert.equal(requests.some(r=>r.endsWith('/1a4c877e0e4094ea.webp')),false,'hidden Library original remains demand-only');
   assert.deepEqual(errors,[]);cases++;await context.close();
 }
 const noJs=await browser.newContext({viewport:{width:390,height:844},javaScriptEnabled:false,serviceWorkers:'block'});
 const guest=await noJs.newPage();await guest.goto(base);await exerciseAtlas(guest,'welcome',1,true);await noJs.close();
 const offline=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,serviceWorkers:'allow',reducedMotion:'reduce'});
 const p=await offline.newPage();await p.goto(base);await p.evaluate(()=>navigator.serviceWorker.ready);await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
 const names=(await readdir(path.join(site,'assets/images'))).filter(n=>/^dhc-atlas-(find|reader|panchang)-(320|480|640)-[a-f\d]{16}\.webp$/.test(n));
 assert.equal(names.length,9);
 for(const n of names)assert.ok(await p.evaluate(u=>caches.match(u).then(Boolean),base+'assets/images/'+n),n+' precached for offline');
 for(const approved of ['assets/images/hdc-brand/header-living-light-128-77fbaeefa5654685.webp','assets/images/hdc-brand/header-living-light-256-cb9931cfb9037f4d.webp','assets/living-light/31adb186ec68cff4.png','assets/living-light/c143acafc1a27244.webp','assets/living-light/cba36562bab55481.webp','assets/living-light/9c861220c8d146bc.webp'])assert.ok(await p.evaluate(u=>caches.match(u).then(Boolean),base+approved),approved+' precached original');
 assert.equal(await p.evaluate(u=>caches.match(u).then(Boolean),base+'assets/living-light/1a4c877e0e4094ea.webp'),false,'full Library manuscript remains demand-only');
 await offline.setOffline(true);
 for(const room of ['darshan','find','reader','panchang']){
   await p.goto(base+'#'+room);await p.reload();await p.waitForFunction(room=>document.documentElement.dataset.roomActive===room,room);
   const hero=p.locator(selectors[room]||'#shrine-plate');await decodeFullHero(hero,'actual offline '+room);
   await exerciseAtlas(p,room,2);
 }
 await offline.close();
 console.log('PASS',cases,'responsive direct-room loads; no duplicate active atlas derivative; all five no-JS tiles and nine offline variants');
}finally{await browser.close();server.close();}
