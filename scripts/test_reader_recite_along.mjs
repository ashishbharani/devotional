import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT || 'playwright');
const root=new URL('..',import.meta.url);
const js=readFileSync(new URL('docs/javascripts/abp-practice.js',root));
const local=readFileSync(new URL('docs/javascripts/abp-local-state.js',root));
const css=readFileSync(new URL('docs/stylesheets/practice.css',root));
const fixture=flag=>execFileSync('python3',['-c',`
from hooks import reader_books as b
b.gita_recording = lambda: dict(file="fixture.wav", title="Fixture", credit="Fixture", sourceUrl="#",
                                licenseUrl="#", license="Fixture", changes="")
print('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1" />')
print('<link rel="stylesheet" href="/fixture.css"><section class="hdc-reader" data-reader data-reader-book="bhagavad-gita">')
print(b.listen_panel({"id":"bhagavad-gita"},{"chapter":{"number":1},"part":1},lambda x:"/"+x+"/"))
print(b.controls())
print('<p data-reader-status></p>')
for i,word in enumerate(("FIRST","SECOND"),1):
    print(f'<article id="gita-1-{i}" data-reader-passage><h2>Passage {i}</h2><p class="hdc-verse" lang="sa">{word}</p></article>')
print('</section><script src="/devotional/javascripts/abp-local-state.js"></script><script src="/devotional/javascripts/abp-practice.js"></script>')
`],{cwd:root,encoding:'utf8',env:{...process.env,HDC_ROUND2_PREVIEW:String(flag)}});
const preview=fixture(1), baseline=fixture(0);
const server=createServer((req,res)=>{
  if(req.url.endsWith('.css')){res.setHeader('Content-Type','text/css');res.end(css);}
  else if(req.url.endsWith('abp-local-state.js')){res.setHeader('Content-Type','text/javascript');res.end(local);}
  else if(req.url.endsWith('.js')){res.setHeader('Content-Type','text/javascript');res.end(js);}
  else if(req.url.includes('.wav')){res.writeHead(404).end();}
  else{res.setHeader('Content-Type','text/html; charset=utf-8');res.end(req.url.endsWith('?baseline')?baseline:preview);}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const url='http://127.0.0.1:'+server.address().port+'/devotional/reader/bhagavad-gita/chapter-1/';
const browser=await chromium.launch({executablePath:process.env.HDC_CHROMIUM || undefined,args:['--no-sandbox']});
try{
 for(const width of [320,1440]){
  const page=await browser.newPage({viewport:{width,height:800}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    window.queue=[];window.microphoneRequests=0;
    navigator.mediaDevices.getUserMedia=()=>{window.microphoneRequests++;return Promise.reject(Error('Not used'));};
    Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[{lang:'sa',localService:true}],cancel(){},
      speak(u){window.queue.push(u);u.onstart();}}});
    Object.defineProperty(window,'SpeechSynthesisUtterance',{value:function(text){this.text=text;}});
  });
  await page.goto(url+'?baseline');assert.equal(await page.getByRole('checkbox',{name:'Recite along'}).count(),0);
  await page.goto(url);
  const panel=page.locator('[data-reader-listen]'), outer=panel.locator(':scope > summary');
  await outer.click();await panel.locator('[data-listen-device] summary').click();
  const recite=panel.getByRole('checkbox',{name:'Recite along'}),repeat=panel.getByRole('checkbox',{name:'Repeat this passage'});
  const continueVoice=panel.getByRole('button',{name:'Play next passage',exact:true});
  const finish=()=>page.evaluate(()=>queue.at(-1).onend());
  const speech=()=>page.evaluate(()=>queue.map(u=>u.text));
  assert.equal(await recite.isChecked(),false);
  await repeat.check();await recite.check();assert.equal(await repeat.isChecked(),false);
  assert.deepEqual(await speech(),[]);
  await panel.getByRole('button',{name:'Play',exact:true}).click();
  await finish();
  assert.deepEqual(await speech(),['FIRST']);
  assert.match(await panel.locator('[data-listen-status]').textContent(),/Your turn to recite/);
  assert(await continueVoice.isVisible());assert((await continueVoice.boundingBox()).height>=44);
  await continueVoice.focus();await page.keyboard.press('Enter');
  assert.deepEqual(await speech(),['FIRST','SECOND']);
  assert.equal(await continueVoice.isVisible(),false);
  assert(await panel.getByRole('button',{name:'Pause',exact:true}).evaluate(e=>e===document.activeElement));
  await finish();assert.deepEqual(await speech(),['FIRST','SECOND']);
  assert.match(await panel.locator('[data-listen-status]').textContent(),/last passage/);
  assert(await panel.getByRole('button',{name:'Play this passage again',exact:true}).isVisible());
  assert.equal(await continueVoice.isVisible(),false);
  await repeat.check();assert.equal(await recite.isChecked(),false);
  assert(await panel.getByRole('button',{name:'Play',exact:true}).isVisible());
  await recite.check();await outer.click();await outer.click();
  assert.equal(await recite.isChecked(),false);
  assert.equal(await page.evaluate(()=>microphoneRequests),0);
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('PASS '+width+'px: manual recitation wait, exact progression, no audio or microphone on toggle, keyboard focus, last passage, repeat exclusivity and reset');
 }
}finally{await browser.close();server.close();}
