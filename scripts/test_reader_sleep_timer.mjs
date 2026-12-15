import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';

const require = createRequire(import.meta.url);
const {chromium} = require(process.env.HDC_PLAYWRIGHT || 'playwright');
const js = readFileSync(new URL('../docs/javascripts/abp-practice.js', import.meta.url));
const render = enabled => {
  const r = spawnSync('python3', ['-c', `
from hooks import reader_books as b
b.gita_recording = lambda: dict(file="fixture.wav", title="Fixture", credit="Fixture", sourceUrl="#",
                                licenseUrl="#", license="Fixture", changes="")
print('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">')
print('<section data-reader data-reader-book="bhagavad-gita">')
print(b.listen_panel({"id":"bhagavad-gita"}, {"chapter":{"number":1},"part":1}, lambda x:"/"+x+"/"))
print(b.controls())
print('<p data-reader-status></p><article id="gita-1-1" data-reader-passage><h2>First passage</h2><p class="hdc-verse" lang="sa">Text fixture.</p></article></section>')
print('<script src="/devotional/javascripts/abp-practice.js"></script>')
`], {encoding:'utf8',env:{...process.env,HDC_ROUND2_PREVIEW:enabled?'1':'0'}});
  assert.equal(r.status,0,r.stderr); return r.stdout;
};
const fixture=render(true), baseline=render(false);
const server=createServer((req,res)=>{
  if(req.url.includes('.js')) {res.setHeader('Content-Type','text/javascript');res.end(js);}
  else if(req.url.includes('.wav')) {res.writeHead(404);res.end();}
  else {res.setHeader('Content-Type','text/html; charset=utf-8');res.end(req.url.endsWith('?disabled')?baseline:fixture);}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const url='http://127.0.0.1:'+server.address().port+'/devotional/reader/bhagavad-gita/chapter-1/';
const browser=await chromium.launch({executablePath:process.env.HDC_CHROMIUM || undefined,args:['--no-sandbox']});
try {
for(const width of [320,1440]){
  const page=await browser.newPage({viewport:{width,height:800}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.clock.install();
  await page.addInitScript(()=>{
    window.fixture={plays:0,pauses:0,speaks:0,cancels:0};
    const media=HTMLMediaElement.prototype;
    Object.defineProperty(media,'paused',{configurable:true,get(){return !this._active}});
    Object.defineProperty(media,'currentTime',{configurable:true,get(){return this._time||0},set(v){this._time=v}});
    media.play=function(){window.fixture.plays++;this._active=true;this.dispatchEvent(new Event('play'));return Promise.resolve();};
    media.pause=function(){window.fixture.pauses++;this._active=false;this.dispatchEvent(new Event('pause'));};
    Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[{lang:'sa',localService:true}],
      speak(utterance){window.fixture.speaks++;window.fixture.lastUtterance=utterance;utterance.onstart();},cancel(){window.fixture.cancels++;}}});
    Object.defineProperty(window,'SpeechSynthesisUtterance',{value:function(text){this.text=text;}});
  });
  await page.goto(url+'?disabled'); assert.equal(await page.getByLabel('Sleep timer',{exact:true}).count(),0);
  await page.goto(url);
  const panel=page.locator('[data-reader-listen]');
  await panel.locator(':scope > summary').click();
  const minutes=page.getByLabel('Sleep timer',{exact:true}), start=page.getByRole('button',{name:'Start sleep timer'}),
    cancel=page.getByRole('button',{name:'Cancel timer'}), status=page.locator('[data-listen-timer-status]');
  await start.focus();await page.keyboard.press('Enter');
  assert.match(await status.textContent(),/5 minutes/);
  assert.equal(await page.evaluate(()=>fixture.plays+fixture.speaks),0);
  await cancel.click();assert.match(await status.textContent(),/cancelled/);
  const audio=page.locator('audio');
  await panel.locator('[data-listen-human] summary').click();
  await audio.evaluate(a=>{a.currentTime=42;return a.play();});
  await minutes.selectOption('15');await start.click();
  await page.clock.fastForward(14*60000);assert.equal(await audio.evaluate(a=>a.paused),false);
  await page.clock.fastForward(60000);assert.equal(await audio.evaluate(a=>a.paused),true);
  assert.match(await status.textContent(),/Playback stopped/);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('hdc-listen-recording-gita-1-v1')).time),42);
  await panel.locator('[data-listen-device] summary').click();
  const repeat=panel.getByRole('checkbox',{name:'Repeat this passage'});
  await repeat.check();
  await panel.getByRole('button',{name:'Play',exact:true}).click();
  await minutes.selectOption('30');await start.click();
  await page.clock.fastForward(29*60000);assert.equal(await page.evaluate(()=>fixture.cancels),0);
  await page.clock.fastForward(60000);assert.equal(await page.evaluate(()=>fixture.cancels),1);
  assert.match(await status.textContent(),/Playback stopped/);
  assert.equal(await page.evaluate(()=>Object.values(JSON.parse(localStorage.getItem('hdc-listen-v1')).places)[0]),'gita-1-1');
  assert.equal(await repeat.isChecked(),false);
  const speechCount=await page.evaluate(()=>fixture.speaks);
  await page.evaluate(()=>fixture.lastUtterance.onend());
  assert.equal(await page.evaluate(()=>fixture.speaks),speechCount);
  assert(await panel.getByRole('button',{name:'Play',exact:true}).isVisible());
  await minutes.selectOption('chapter');await start.click();
  assert.match(await status.textContent(),/end of this chapter/);
  await repeat.check();await panel.getByRole('button',{name:'Play',exact:true}).click();
  const chapterSpeechCount=await page.evaluate(()=>fixture.speaks);
  await page.evaluate(()=>fixture.lastUtterance.onend());
  assert.equal(await page.evaluate(()=>fixture.speaks),chapterSpeechCount);
  assert.match(await status.textContent(),/Playback stopped/);
  assert.equal(await repeat.isChecked(),false);
  await start.click();
  await audio.evaluate(async a=>{await a.play();a.dispatchEvent(new Event('ended'));});
  assert.match(await status.textContent(),/Playback stopped/);
  assert.equal(await audio.evaluate(a=>a.paused),true);
  await start.click(); await panel.locator(':scope > summary').click();
  await page.clock.runFor(10); await panel.locator(':scope > summary').click();
  assert.equal(await status.textContent(),'');assert.equal(await cancel.isDisabled(),true);
  await start.click();await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide')));
  assert.equal(await status.textContent(),'');assert.equal(await cancel.isDisabled(),true);
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('PASS '+width+'px Reader sleep timer: gated timed and chapter-end stops for recordings and device speech, explicit start, cancellation and cleanup');
}
} finally {await browser.close();server.close();}
