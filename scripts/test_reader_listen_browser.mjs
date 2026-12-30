import assert from "node:assert/strict";
import {createServer} from "node:http";
import {createReadStream, statSync} from "node:fs";
import {resolve, sep, extname} from "node:path";
import {createRequire} from "node:module";
const {chromium}=createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT||"playwright");
const build=resolve(process.env.HDC_SITE_DIR||"site");
const mime={".html":"text/html;charset=utf-8",".css":"text/css",".js":"text/javascript",".json":"application/json",".woff2":"font/woff2",".webp":"image/webp",".png":"image/png",".mp3":"audio/mpeg"};
const server=createServer((req,res)=>{
  const u=new URL(req.url,"http://local");
  if(!u.pathname.startsWith("/devotional/"))return res.writeHead(404).end();
  const p=decodeURIComponent(u.pathname.slice("/devotional/".length));
  const f=resolve(build,p.endsWith("/")||!p?p+"index.html":p);
  if(!f.startsWith(build+sep))return res.writeHead(404).end();
  try{if(!statSync(f).isFile())return res.writeHead(404).end();}
  catch{return res.writeHead(404).end();}
  const size=statSync(f).size, contentType=mime[extname(f)]||"application/octet-stream";
  const bytes=extname(f)==='.mp3' && /^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');
  if(bytes){
    const start=Number(bytes[1]),end=Math.min(size-1,bytes[2]?Number(bytes[2]):size-1);
    if(start>end || start>=size){res.writeHead(416,{"Content-Range":"bytes */"+size});return res.end();}
    res.writeHead(206,{"Content-Type":contentType,"Accept-Ranges":"bytes","Content-Length":end-start+1,"Content-Range":`bytes ${start}-${end}/${size}`});
    return createReadStream(f,{start,end}).pipe(res);
  }
  res.writeHead(200,{"Content-Type":contentType,"Content-Length":size});
  createReadStream(f).pipe(res);
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const base="http://127.0.0.1:"+server.address().port+"/devotional/";
const browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});

const gita='reader/bhagavad-gita/chapter-1/', chalisa='reader/hanuman-chalisa/chapter-1/';
const media=process.env.HDC_EXPECT_GITA_RECITATION==='1';
const allowOnlyLocal=p=>p.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
let count=0;
function setup(p) {
 return p.addInitScript(()=>{
  const calls=[];
  const voices=[
   {lang:'hi-IN',name:'Hindi only',localService:true},
   {lang:'sa-IN',name:'Remote Sanskrit',localService:false},
   {lang:'sa-Latn',name:'Different Sanskrit script',localService:true},
   {lang:'sa',name:'Installed Sanskrit',localService:true}
  ];
  let utterance=null;
  Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class {
   constructor(text){this.text=text;}
  }});
  Object.defineProperty(window,'speechSynthesis',{value:{
   getVoices:()=>voices,
   speak(item){utterance=item;calls.push([item.lang,item.voice.name,item.text,item.rate]);item.onstart?.();},
   cancel(){const item=utterance;utterance=null;item?.onerror?.();}
  }});
  globalThis.listenTest={calls,voices,finish(){const item=utterance;utterance=null;item?.onend?.();}};
 });
}
try {
 for (const width of [320,390,1440]) {
  const p=await browser.newPage({viewport:{width,height:850},reducedMotion:'reduce',serviceWorkers:'block'});
  const errors=[],audioRequests=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('request',r=>{if(r.url().includes('/reader-audio/')) audioRequests.push(r.url());});
  await allowOnlyLocal(p); await setup(p);
  assert((await p.goto(base+gita+'#gita-1-3')).ok());
  const controls=p.locator('[data-reader-listen]');
  const status=controls.locator('[data-listen-status]');
  const play=controls.locator('[data-listen-play]');
  const progress=controls.locator('[data-listen-progress]');
  await controls.locator(':scope > summary').click();
  await controls.getByText('Device read-aloud',{exact:true}).click();
  assert.equal((await p.evaluate(()=>listenTest.calls)).length,0,'speech never autoplays');
  assert.equal(audioRequests.length,0,'audio is not downloaded before intentional play');
  assert.match(await progress.textContent(),/^Passage 3 of /);
  assert.equal(await p.locator('#gita-1-3 .hdc-verse').getAttribute('lang'),'sa');
  // A filter changes the selected start, not an already active chapter queue.
  // No recording or speech may be started by a filter or a start-choice change.
  const searchOptions=p.locator('[data-reader-options]');
  if(!await searchOptions.evaluate(el=>el.open))await searchOptions.locator('summary').click();
  const search=p.locator('[data-reader-query]'), selected=p.locator('[data-reader-select]'), start=controls.locator('[data-listen-start]');
  assert.equal(await start.inputValue(),'selected');
  const readerBefore=await p.evaluate(()=>localStorage.getItem('hdc-reader-v1'));
  await search.fill('Bhagavad Gita 1.4');
  assert(await p.locator('[data-reader-passage]:visible').count()>1);
  assert.equal(await p.locator('#gita-1-3').isVisible(),false);
  const firstMatch=await p.locator('[data-reader-passage]:visible').first().getAttribute('id');
  assert.equal(await selected.inputValue(),firstMatch);
  const matchedHeading=await p.locator('#'+firstMatch+' > h2').textContent();
  assert((await progress.textContent()).includes(matchedHeading.trim()));
  await search.fill('NoSuchReaderPassage000');
  assert.equal(await p.locator('[data-reader-passage]:visible').count(),0);
  assert(await play.isDisabled());assert(await controls.locator('[data-listen-prev]').isDisabled());
  assert(await controls.locator('[data-listen-next]').isDisabled());
  assert.match(await progress.textContent(),/No matching passage is selected/);
  await play.dispatchEvent('click');
  assert.equal((await p.evaluate(()=>listenTest.calls)).length,0);
  await start.selectOption('first');assert(await play.isEnabled());
  assert.match(await progress.textContent(),/^Passage 1 of /);
  await start.selectOption('selected');assert(await play.isDisabled());
  await search.fill('');assert(await play.isEnabled());
  await selected.selectOption('gita-1-3');
  assert.match(await progress.textContent(),/^Passage 3 of /);
  assert.equal(await p.evaluate(()=>localStorage.getItem('hdc-reader-v1')),readerBefore);
  assert.equal((await p.evaluate(()=>listenTest.calls)).length,0);assert.equal(audioRequests.length,0);
  for (const mode of ['abp-light','abp-dark']) {
   await p.evaluate(m=>document.body.setAttribute('data-md-color-scheme',m),mode);
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+'px '+mode+' content fits');
   const dimensions=await play.evaluate(e=>({h:e.getBoundingClientRect().height,w:e.getBoundingClientRect().width}));
   assert(dimensions.h>=44 && dimensions.w>=44,'44×44 button target');
  }
  await play.focus(); await p.keyboard.press('Enter');
  assert.equal(await play.textContent(),'Pause');
  let call=await p.evaluate(()=>listenTest.calls.at(-1));
  assert.deepEqual([call[0],call[1],call[3]],['sa','Installed Sanskrit',1]);
  const original=await p.locator('#gita-1-3 .hdc-verse').innerText();
  assert.equal(call[2].replaceAll(/\s+/g,' ').trim(),original.replaceAll(/\s+/g,' ').trim());
  await p.evaluate(()=>listenTest.finish());
  assert.match(await progress.textContent(),/^Passage 4 of /);
  await play.click();
  assert.equal(await play.textContent(),'Play');
  assert.match(await status.textContent(),/Paused/);
  await controls.locator('[data-listen-speed]').selectOption('0.75');
  await play.click();
  assert.equal((await p.evaluate(()=>listenTest.calls.at(-1)))[3],0.75);
  await controls.locator('[data-listen-next]').click();
  assert.match(await progress.textContent(),/^Passage 5 of /);
  await controls.locator('[data-listen-prev]').click();
  assert.match(await progress.textContent(),/^Passage 4 of /);
  if (media) {
   await controls.getByText('Human recitation',{exact:true}).click();
   const audio=controls.locator('audio');
   assert.equal(await audio.getAttribute('preload'),'none');
   assert.equal(await audio.getAttribute('autoplay'),null);
   assert.equal(await controls.getByRole('link',{name:'CC BY-SA 4.0'}).getAttribute('href'),'https://creativecommons.org/licenses/by-sa/4.0/');
   assert.match(await controls.locator('[data-listen-human]').innerText(),/Soorya Hebbar/);
   await controls.locator('[data-listen-human-speed]').selectOption('0.75');
   assert.equal(await audio.evaluate(e=>e.playbackRate),0.75);
   assert.equal(audioRequests.length,0,'the speed choice cannot start media');
   await audio.evaluate(e=>e.play());
   await p.waitForFunction(()=>document.querySelector('audio').currentTime>0);
   assert.equal(await play.textContent(),'Play','starting human recitation stops device read-aloud');
   assert(audioRequests.every(url=>url.startsWith(base+'assets/reader-audio/')));
   await p.waitForFunction(()=>document.querySelector('audio').seekable.length>0);
   await audio.evaluate(e=>{e.currentTime=25;});
   await p.waitForFunction(()=>{const a=document.querySelector('audio');return !a.seeking&&a.currentTime>=25;});
   await play.click();
   assert(await audio.evaluate(e=>e.paused),'starting read-aloud pauses the human recording');
   await controls.getByRole('button',{name:'Resume recording at 0:25'}).waitFor();
   assert.match(await controls.locator('[data-listen-human-resume]').textContent(),/0:25/);
  }
  await p.goto(base+gita);
  await controls.locator(':scope > summary').click();
  await controls.getByText('Device read-aloud',{exact:true}).click();
  assert.equal(await controls.locator('[data-listen-start]').inputValue(),'saved');
  assert.match(await progress.textContent(),/^Passage 4 of /);
  assert.equal((await p.evaluate(()=>listenTest.calls)).length,0,'resuming still requires an explicit click');
  const savedOptions=p.locator('[data-reader-options]');
  if(!await savedOptions.evaluate(el=>el.open))await savedOptions.locator('summary').click();
  const savedSearch=p.locator('[data-reader-query]');
  await savedSearch.fill('NoSuchReaderPassage000');
  assert.equal(await controls.locator('[data-listen-start]').inputValue(),'saved');
  assert(await play.isEnabled(),'explicit saved start does not depend on the chapter filter');
  assert.match(await progress.textContent(),/^Passage 4 of /);
  await savedSearch.fill('');
  assert.equal((await p.evaluate(()=>listenTest.calls)).length,0);
  if (media) {
    await controls.getByText('Human recitation',{exact:true}).click();
    assert.equal(await controls.locator('[data-listen-human-speed]').inputValue(),'0.75');
    await controls.getByRole('button',{name:'Resume recording at 0:25'}).click();
    await p.waitForFunction(()=>document.querySelector('audio').currentTime>=25);
  }
  await p.goto(base+chalisa+'#chalisa-chaupai-40');
  await controls.locator(':scope > summary').click();
  await controls.getByText('Device read-aloud',{exact:true}).click();
  await play.click();
  assert.match(await status.textContent(),/No installed voice matches this text \(awa\)/);
  assert.equal((await p.evaluate(()=>listenTest.calls)).length,0,'cannot substitute Hindi');
  assert(await controls.locator('[data-listen-text] option[value=reviewed]').evaluate(el=>el.disabled),'no published reviewed translation is not advertised as playable');
  await p.evaluate(()=>{
    const details=document.querySelector('#chalisa-chaupai-40 [data-reader-translation]');
    const text=details.querySelector('[data-reader-translation-text]');
    details.hidden=false;text.lang='en';text.textContent='Fixture-only reviewed text';
    listenTest.voices.push({lang:'en',name:'Installed English',localService:true});
  });
  await controls.locator('[data-listen-text]').selectOption('reviewed');
  await play.click();
  assert.deepEqual((await p.evaluate(()=>listenTest.calls.at(-1))).slice(0,3),['en','Installed English','Fixture-only reviewed text']);
  await p.evaluate(()=>listenTest.finish());
  assert.match(await status.textContent(),/No reviewed translation is available/);
  await controls.locator('[data-listen-text]').selectOption('original');
  await controls.locator('[data-listen-start]').selectOption('first');
  await controls.locator('[data-listen-start]').selectOption('selected');
  await p.evaluate(()=>listenTest.voices.push({lang:'awa',name:'Installed Awadhi',localService:true}));
  await play.click();
  assert.equal((await p.evaluate(()=>listenTest.calls.at(-1)))[1],'Installed Awadhi');
  await p.evaluate(()=>listenTest.finish());
  assert.match(await progress.textContent(),/^Passage 43 of 43/);
  await p.evaluate(()=>listenTest.finish());
  assert.match(await status.textContent(),/End of this reading page/);
  assert.deepEqual(errors,[]);
  await p.close(); count++;
 }
 const without=await browser.newPage({javaScriptEnabled:false,viewport:{width:320,height:800}});
 await allowOnlyLocal(without);
 await without.goto(base+chalisa);
 assert.equal(await without.locator('[data-reader-passage]').count(),43,'original writing remains available without JavaScript');
 assert.equal(await without.locator('[data-reader-listen]').isVisible(),false);
 if(media) {
  await without.goto(base+gita);
  assert(await without.locator('[data-reader-listen]').isVisible(),'native recorder remains accessible without JavaScript');
 }
 await without.close();
 console.log(`PASS real generated Gita and Chalisa, ${count} sizes, both colour schemes, mock browser voices${media?', actual local MP3 decoding/player controls':''}, no-script text`);
} finally { await browser.close(); server.close(); }
