import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createReadStream, statSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve, sep, extname} from 'node:path';
const {chromium}=createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT||'playwright');
const site=resolve(process.env.HDC_SITE_DIR||'site');
const type={'.html':'text/html;charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.json':'application/json'};
const server=createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(!url.pathname.startsWith('/devotional/'))return res.writeHead(404).end();
 const rel=decodeURIComponent(url.pathname.slice('/devotional/'.length));
 const file=resolve(site,rel.endsWith('/')||!rel?rel+'index.html':rel);
 if(!file.startsWith(site+sep))return res.writeHead(404).end();
 try{if(!statSync(file).isFile())return res.writeHead(404).end()}catch{return res.writeHead(404).end()}
 res.writeHead(200,{'Content-Type':type[extname(file)]||'application/octet-stream'});createReadStream(file).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port+'/devotional/';
const browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
try {
 const sources = new Set([
  'https://maavaishnodevi.org/live',
  'https://www.siddhivinayak.org/live-darshan/',
  'https://somnath.org/somnath-live-darshan',
  'https://www.shrimahakaleshwar.mp.gov.in/live-darshan',
 ]);
 for (const width of [320, 390, 800, 1440]) {
  const context = await browser.newContext({
   viewport: {width, height: 880}, serviceWorkers: 'block', reducedMotion: 'reduce',
  });
  const externalRequests = [];
  await context.route('**/*', route => {
   const url = route.request().url();
   if (url.startsWith(base)) return route.continue();
   if (sources.has(url)) externalRequests.push(url);
   return route.abort();
  });
  const page = await context.newPage();
  const entry = page.getByRole('link', {name: 'Official Online Darshan', exact: true});
  if (process.env.HDC_DARSHAN_EXPECT_DISABLED === '1') {
   const toolsStatus = (await context.request.get(base + 'tools/')).status();
   assert([200, 404].includes(toolsStatus), `Unexpected Site tools status ${toolsStatus}`);
   if (toolsStatus === 200) {
    await page.goto(base + 'tools/');
    assert.equal(await entry.count(), 0);
   }
   assert.equal((await context.request.get(base + 'tools/online-darshan/')).status(), 404);
   await context.close();
   continue;
  }
  assert.equal((await page.goto(base + 'tools/')).status(), 200);
  await entry.click();
  await page.waitForURL(base + 'tools/online-darshan/');
  assert.equal(await page.locator('h1').count(), 1);
  assert(await page.getByRole('heading', {name: 'Official Online Darshan', exact: true}).isVisible());
  assert(await page.getByRole('heading', {name: 'Daily darshan media', exact: true}).isVisible());
  assert.match(await page.locator('.md-content__inner').innerText(), /does not mean the feed is on now/i);
  const links = page.getByRole('link', {name: /^Open .+ official (daily )?darshan page$/});
  assert.equal(await links.count(), sources.size);
  const visited = new Set();
  for (const link of await links.all()) {
   const address = await link.getAttribute('href');
   assert(sources.has(address));
   assert(!visited.has(address));
   visited.add(address);
   assert.notEqual(await link.getAttribute('target'), '_blank');
   await link.focus();
   assert(await link.evaluate(el => el.matches(':focus-visible')));
   assert((await link.boundingBox()).height >= 44);
  }
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.equal(await page.locator('.md-content__inner iframe, .md-content__inner video, .md-content__inner audio').count(), 0);
  assert.deepEqual(externalRequests, []);
  await page.getByRole('link', {name: 'Back to Site tools'}).click();
  await page.waitForURL(base + 'tools/');
  await context.close();
 }
 console.log('Official Online Darshan: preview gate or navigation, heading, sources, touch and keyboard checks passed.');
} finally {
 await browser.close();
 server.close();
}
