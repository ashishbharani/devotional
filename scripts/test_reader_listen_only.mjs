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
    window.spoken=[];window.cancels=0;
    Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[{lang:'sa',localService:true}],cancel(){window.cancels++},
      speak(u){window.spoken.push(u.text);u.onstart();}}});
    Object.defineProperty(window,'SpeechSynthesisUtterance',{value:function(text){this.text=text;}});
  });
  await page.goto(url+'?baseline');assert.equal(await page.getByRole('button',{name:'Listen-only view'}).count(),0);
  await page.goto(url);
  const panel=page.locator('[data-reader-listen]'), disclosure=panel.locator(':scope > summary');
  await disclosure.click();await panel.locator('[data-listen-device] summary').click();
  const button=panel.getByRole('button',{name:'Listen-only view'});
  const reading=page.locator('#gita-1-1 .hdc-verse'), selected=page.locator('[data-reader-select]');
  assert(await reading.isVisible());assert.equal(await button.getAttribute('aria-pressed'),'false');
  assert((await button.boundingBox()).height>=44);
  await selected.selectOption('gita-1-2');
  await page.locator('[data-bookmark]').click();
  const before=await page.evaluate(()=>JSON.stringify(Object.fromEntries(Object.entries(localStorage))));
  await button.focus();await page.keyboard.press('Space');
  assert(await button.evaluate(e=>e===document.activeElement));
  assert.equal(await button.getAttribute('aria-pressed'),'true');
  assert.equal(await reading.isVisible(),false);
  assert(await panel.getByRole('button',{name:'Play',exact:true}).isVisible());
  assert(await panel.getByLabel('Sleep timer',{exact:true}).isVisible());
  assert(await panel.getByRole('checkbox',{name:'Repeat this passage'}).isVisible());
  assert.deepEqual(await page.evaluate(()=>window.spoken),[]);
  assert.equal(await page.evaluate(()=>JSON.stringify(Object.fromEntries(Object.entries(localStorage)))),before);
  await page.emulateMedia({media:'print'});assert(await reading.isVisible());await page.emulateMedia({media:'screen'});
  await panel.getByRole('button',{name:'Play',exact:true}).click();
  assert.deepEqual(await page.evaluate(()=>window.spoken),['SECOND']);
  await button.click();assert(await reading.isVisible());
  assert.equal(await selected.inputValue(),'gita-1-2');
  assert(await page.getByRole('button',{name:'Remove bookmark'}).isVisible());
  assert(await panel.getByRole('button',{name:'Pause',exact:true}).isVisible());
  await button.click();await disclosure.click();
  await reading.waitFor({state:'visible'});
  assert.equal(await page.evaluate(()=>window.cancels),1);
  await disclosure.click();assert.equal(await button.getAttribute('aria-pressed'),'false');
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('PASS '+width+'px: optional listening view, keyboard focus, no autoplay or state writes, print/text return, preserved passage and playback, reset and stop on close');
 }
 const nojs=await browser.newPage({javaScriptEnabled:false,viewport:{width:320,height:800}});
 await nojs.goto(url);
 assert(await nojs.locator('#gita-1-1 .hdc-verse').isVisible());
 assert.equal(await nojs.getByRole('button',{name:'Listen-only view'}).count(),0);
 await nojs.close();console.log('PASS no-JS preserves written text');
}finally{await browser.close();server.close();}
