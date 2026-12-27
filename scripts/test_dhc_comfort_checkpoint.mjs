import assert from "node:assert/strict";
import {createServer} from "node:http";
import {createReadStream, statSync} from "node:fs";
import {resolve, sep, extname} from "node:path";
import {createRequire} from "node:module";
const {chromium}=createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT||"playwright");
const build=resolve(process.env.HDC_SITE_DIR||"site");
const mime={".html":"text/html;charset=utf-8",".css":"text/css",".js":"text/javascript",".json":"application/json",".woff2":"font/woff2",".webp":"image/webp",".png":"image/png"};
const server=createServer((req,res)=>{
  const u=new URL(req.url,"http://local");
  if(!u.pathname.startsWith("/devotional/"))return res.writeHead(404).end();
  const p=decodeURIComponent(u.pathname.slice("/devotional/".length));
  const f=resolve(build,p.endsWith("/")||!p?p+"index.html":p);
  if(!f.startsWith(build+sep))return res.writeHead(404).end();
  try{if(!statSync(f).isFile())return res.writeHead(404).end();}
  catch{return res.writeHead(404).end();}
  res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});
  createReadStream(f).pipe(res);
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const base="http://127.0.0.1:"+server.address().port+"/devotional/";
const browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});

const reports=[];
const fields=['#diya','#temple-bell','#offer-flowers','#sound','#screen-comfort',...['darshan','find','library','reader','panchang'].map(x=>x==='library'?'.tabs a[data-room-link="library"][href="./library/"]':'.tabs a[href="#'+x+'"]')];
try{
 for(const width of [320,390,640,1440]){
   const p=await browser.newPage({viewport:{width,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
   await p.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
   await p.goto(base);
   await p.keyboard.press('Tab');
   assert.equal(await p.evaluate(()=>document.activeElement.className),'skip');
   await p.keyboard.press('Enter');
   assert.equal(await p.evaluate(()=>location.hash),'#main');
   assert.equal(await p.evaluate(()=>document.activeElement.id),'main');
   await p.getByRole('link',{name:'Enter Darshan',exact:true}).click();
   const comfort=p.locator('#screen-comfort');
   await comfort.focus();
   await p.keyboard.press('Enter');
   assert(await p.locator('#screen-comfort-dialog').evaluate(e=>e.open));
   const words=p.locator('.temple-copy>p').nth(1);
   const before=await words.evaluate(e=>parseFloat(getComputedStyle(e).fontSize));
   await p.getByLabel('Extra large',{exact:true}).focus();
   await p.keyboard.press('Space');
   const after=await words.evaluate(e=>parseFloat(getComputedStyle(e).fontSize));
   assert(after>before);
   await p.keyboard.press('Escape');
   assert.equal(await p.evaluate(()=>document.activeElement.id),'screen-comfort');
   for(const m of ['soft','dark']){
    if(m==='dark'){
     await comfort.click();await p.locator('#light-mode').click();await p.keyboard.press('Escape');
    }
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+' '+m);
    const sizes=[];
    for(const selector of fields) {
      const box=await p.locator(selector).boundingBox();
      assert(box&&box.width>=44&&box.height>=44,JSON.stringify({width,m,selector,box}));
      sizes.push([selector,Math.round(box.width),Math.round(box.height)]);
    }
    const font=await words.evaluate(e=>parseFloat(getComputedStyle(e).fontSize));
    reports.push({width,m,font,sizes});
   }
   await p.reload();
   assert.equal(await words.evaluate(e=>parseFloat(getComputedStyle(e).fontSize)),after);
   await p.close();
 }
 console.log('PASS keyboard skip and modal focus return, persistent extra-large type, all targeted comfort/Darshan/navigation targets at least 44 px; no horizontal overflow in both modes',JSON.stringify(reports));
}finally{await browser.close();server.close();}
