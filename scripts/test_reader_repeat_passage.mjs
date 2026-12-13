import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT || 'playwright');
const root=new URL('..',import.meta.url);
const js=readFileSync(new URL('docs/javascripts/abp-practice.js',root));
const fixture=flag=>execFileSync('python3',['-c',`
from hooks import reader_books as b
b.gita_recording = lambda: dict(file="fixture.wav", title="Fixture", credit="Fixture", sourceUrl="#",
                                licenseUrl="#", license="Fixture", changes="")
print('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1" />')
print('<section data-reader data-reader-book="bhagavad-gita">')
print(b.listen_panel({"id":"bhagavad-gita"},{"chapter":{"number":1},"part":1},lambda x:"/"+x+"/"))
print(b.controls())
print('<p data-reader-status></p>')
for i,word in enumerate(("FIRST","SECOND"),1):
    print(f'<article id="gita-1-{i}" data-reader-passage><h2>Passage {i}</h2><p class="hdc-verse" lang="sa">{word}</p></article>')
print('</section><script src="/devotional/javascripts/abp-practice.js"></script>')
`],{cwd:root,encoding:'utf8',env:{...process.env,HDC_ROUND2_PREVIEW:String(flag)}});
const preview=fixture(1), baseline=fixture(0);
const server=createServer((req,res)=>{
  if(req.url.endsWith('.js')){res.setHeader('Content-Type','text/javascript');res.end(js);}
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
    window.utterances=[];
    Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[{lang:'sa',localService:true}],cancel(){},
      speak(u){window.utterances.push(u);u.onstart();}}});
    Object.defineProperty(window,'SpeechSynthesisUtterance',{value:function(text){this.text=text;}});
  });
  await page.goto(url+'?baseline');
  assert.equal(await page.getByRole('checkbox',{name:'Repeat this passage'}).count(),0);
  await page.goto(url);
  const panel=page.locator('[data-reader-listen]'), outer=panel.locator(':scope > summary');
  await outer.click();await panel.locator('[data-listen-device] summary').click();
  const repeat=panel.getByRole('checkbox',{name:'Repeat this passage'});
  assert.equal(await repeat.isChecked(),false);
  assert.equal(await panel.locator('[data-listen-human] input[type=checkbox]').count(),0);
  await repeat.focus();await page.keyboard.press('Space');
  assert.equal(await repeat.isChecked(),true);
  const queue=()=>page.evaluate(()=>utterances.map(u=>u.text));
  const finish=()=>page.evaluate(()=>utterances.at(-1).onend());
  assert.deepEqual(await queue(),[]);
  await panel.getByRole('button',{name:'Play',exact:true}).click();
  await finish();await finish();
  assert.deepEqual(await queue(),['FIRST','FIRST','FIRST']);
  await repeat.uncheck();await finish();
  assert.deepEqual(await queue(),['FIRST','FIRST','FIRST','SECOND']);
  await repeat.check();await finish();assert.equal((await queue()).at(-1),'SECOND');
  await panel.getByRole('button',{name:'Pause',exact:true}).click();
  const last=await queue();await finish();assert.deepEqual(await queue(),last);
  await outer.click();await outer.click();
  assert.equal(await repeat.isChecked(),false);
  await repeat.check();
  await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide')));
  assert.equal(await repeat.isChecked(),false);
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('PASS '+width+'px: repeat off by default, explicit start, same passage, normal advance, pause stale event, close/navigation reset, human recording unaffected');
 }
}finally{await browser.close();server.close();}
