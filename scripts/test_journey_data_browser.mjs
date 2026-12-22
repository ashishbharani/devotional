import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
const key='hdc-journey-state-v1',base='http://127.0.0.1:4354/devotional/';
const server=spawn(process.execPath,['scripts/serve_header_preview.mjs'],{env:{...process.env,HDC_PREVIEW_PORT:'4354'},stdio:['ignore','pipe','inherit']});
await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);});
const browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
try{
 const context=await browser.newContext({viewport:{width:375,height:1000},serviceWorkers:'block'}),page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await context.route('https://fonts.googleapis.com/**',r=>r.fulfill({body:'',contentType:'text/css'}));
 await page.goto(base);
 const original={name:'Stored routine',minutes:5,journal:'Private synthetic note',sessions:[],extraSentinel:{keep:'unknown fields'}};
 await page.evaluate(({key,value})=>localStorage.setItem(key,JSON.stringify(value)),{key,value:original});
 await page.goto(base+'journeys/');
 await page.locator('[data-routine-name]').fill('Edited routine');await page.locator('[data-journey-save]').click();
 let saved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
 assert.deepEqual(saved.extraSentinel,original.extraSentinel,'routine save must preserve unknown saved fields');
 await page.locator('[data-journal-clear]').click();await page.locator('[data-journey-erase-panel="journal"] [data-journey-erase-confirm]').click();await page.locator('[data-session-record]').click();
 saved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
 assert.deepEqual(saved.extraSentinel,original.extraSentinel);assert.equal(saved.journal,'');assert.equal(saved.sessions.length,1);
 for(const raw of ['{broken','[]',JSON.stringify({...original,schema:2}),JSON.stringify({...original,sessions:[{at:'bad',minutes:5}]})]){
  await page.evaluate(({key,raw})=>localStorage.setItem(key,raw),{key,raw});await page.reload();
  await page.locator('[data-routine-name]').fill('Unsaved draft');
  for(const selector of ['[data-journey-save]','[data-journal-clear]','[data-session-record]']){
   await page.locator(selector).click();assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),raw,'invalid/future records must not be overwritten');
  }
  await page.locator('[data-log-erase] summary').click();await page.locator('[data-log-erase-consent]').check();await page.locator('[data-log-erase-confirm]').click();
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),raw,'scoped log erase must preserve unsupported records');
  assert.equal(await page.locator('[data-routine-name]').inputValue(),'Unsaved draft');
 }
 await page.evaluate(({key,value})=>localStorage.setItem(key,JSON.stringify(value)),{key,value:original});await page.reload();
 await page.evaluate(key=>{window.originalJourneyGet=Storage.prototype.getItem;Storage.prototype.getItem=function(k){if(k===key)throw new Error('blocked read fixture');return window.originalJourneyGet.call(this,k);};},key);
 await page.locator('[data-journey-save]').click();await page.locator('[data-session-record]').click();
 await page.evaluate(()=>{Storage.prototype.getItem=window.originalJourneyGet;});
 assert.deepEqual(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key),original,'blocked reads must never overwrite existing data');
 await page.evaluate(key=>{const set=Storage.prototype.setItem;window.restoreJourneyWrites=()=>{Storage.prototype.setItem=set;};Storage.prototype.setItem=function(k,v){if(k===key)throw new Error('blocked fixture');return set.call(this,k,v);};},key);
 await page.locator('[data-session-record]').click();await page.locator('[data-session-record]').click();
 assert.match(await page.locator('[data-journey-summary]').textContent(),/2 self-reported/);
 assert.deepEqual(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key),original);
 const other=await context.newPage();await other.goto(base);const future=JSON.stringify({...original,schema:2});
 await other.evaluate(({key,raw})=>localStorage.setItem(key,raw),{key,raw:future});await page.bringToFront();
 await page.locator('[data-journey-load]').waitFor();await page.evaluate(()=>window.restoreJourneyWrites());
 await page.locator('[data-session-record]').click();assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),future,'visit-only recovery must not overwrite another tab newer schema');
 await page.locator('[data-journey-load]').click();assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),future);
 assert.match(await page.locator('[data-journey-summary]').textContent(),/2 self-reported/,'failed explicit load keeps visit-only history');
 await other.evaluate(({key,value})=>localStorage.setItem(key,JSON.stringify(value)),{key,value:original});await page.bringToFront();
 await page.locator('[data-journey-load]').click();
 assert.equal(await page.locator('[data-routine-name]').inputValue(),original.name,'explicit valid load replaces draft only when requested');
 await page.locator('[data-journey-save]').click();
 assert.deepEqual(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key),original);
 // Both guarded actions must retain a writer that changes the persisted
 // snapshot between the first click and explicit confirmation.
 const lib='hdc-journey-routines-v1',rows={schema:1,routines:[{id:'fixture-a',name:'Fixture A',minutes:5},{id:'fixture-b',name:'Fixture B',minutes:20}],extra:{keep:true}};
 const initial={...original,references:[{type:'passage',id:'gita-2-47',done:true}]};
 await other.evaluate(({key,lib,initial,rows})=>{localStorage.setItem(key,JSON.stringify(initial));localStorage.setItem(lib,JSON.stringify(rows));},{key,lib,initial,rows});
 await page.reload();const journalPanel=page.locator('[data-journey-erase-panel="journal"]'),routinePanel=page.locator('[data-journey-erase-panel="routine"]');
 await page.locator('[data-routine-library]').selectOption('fixture-b');
 const updatedRows={...rows,routines:[...rows.routines,{id:'fixture-c',name:'New in other tab',minutes:10}]};
 await page.locator('[data-routine-library-remove]').click();await routinePanel.waitFor();
 await other.evaluate(({lib,updatedRows})=>localStorage.setItem(lib,JSON.stringify(updatedRows)),{lib,updatedRows});
 await page.locator('[data-journey-load]').waitFor();
 await routinePanel.locator('[data-journey-erase-confirm]').click();
 assert.deepEqual(await page.evaluate(lib=>JSON.parse(localStorage.getItem(lib)),lib),updatedRows);
 assert.equal(await page.locator('[data-routine-library]').inputValue(),'fixture-b','selected scope preserved on conflict');
 assert.match(await page.locator('[data-journey-status]').textContent(),/Nothing was erased or removed/);
 await page.locator('[data-journal]').fill('Unsent synthetic draft');
 const changed={...initial,journal:'New note in other tab'};
 await page.locator('[data-journal-clear]').click();await journalPanel.waitFor();
 await other.evaluate(({key,changed})=>localStorage.setItem(key,JSON.stringify(changed)),{key,changed});
 await page.locator('[data-journey-status]').filter({hasText:'Journey changed in another tab'}).waitFor();
 await journalPanel.locator('[data-journey-erase-confirm]').click();
 assert.deepEqual(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key),changed,'cross-tab note protected');
 assert.equal(await page.locator('[data-journal]').inputValue(),'Unsent synthetic draft','concurrent writer cannot clear unsent draft');
 assert.match(await page.locator('[data-journey-status]').textContent(),/Nothing was erased or removed/);
 // A fresh explicit confirmation may erase the saved note, but not a different draft.
 await page.locator('[data-journal-clear]').click();await journalPanel.locator('[data-journey-erase-confirm]').click();
 assert.deepEqual(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key),{...changed,journal:''});
 assert.equal(await page.locator('[data-journal]').inputValue(),'Unsent synthetic draft');assert.equal(await page.locator('[data-journal-consent]').isChecked(),false);
 // A selection changed while confirmation is open must not remove either routine.
 await page.locator('[data-journey-load]').click();await page.locator('[data-routine-library]').selectOption('fixture-b');
 await page.locator('[data-routine-library-remove]').click();await page.locator('[data-routine-library]').selectOption('fixture-a');
 assert.equal(await routinePanel.isVisible(),false);
 assert.deepEqual(await page.evaluate(lib=>JSON.parse(localStorage.getItem(lib)),lib),updatedRows);
 // Block a persistent delete. An unpersisted deletion must not be presented as success.
 await page.locator('[data-routine-library-remove]').click();
 await page.evaluate(lib=>{const set=Storage.prototype.setItem;window.restoreErase=()=>{Storage.prototype.setItem=set;};Storage.prototype.setItem=function(k,v){if(k===lib)throw new Error('blocked erase fixture');return set.call(this,k,v);};},lib);
 await routinePanel.locator('[data-journey-erase-confirm]').click();await page.evaluate(()=>window.restoreErase());
 assert.deepEqual(await page.evaluate(lib=>JSON.parse(localStorage.getItem(lib)),lib),updatedRows);
 assert.match(await page.locator('[data-journey-status]').textContent(),/could not be removed/);
 // A same-tab draft edit after opening the confirmation must not erase the old note.
 await page.locator('[data-journal]').fill('Synthetic opt-in note');await page.locator('[data-journal-consent]').check();await page.locator('[data-journey-save]').click();
 const optedIn=await page.evaluate(key=>localStorage.getItem(key),key);
 await page.locator('[data-journal-clear]').click();await page.locator('[data-journal]').fill('New unsent text after confirmation');
 await journalPanel.locator('[data-journey-erase-confirm]').click();
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),optedIn);
 assert.equal(await page.locator('[data-journal]').inputValue(),'New unsent text after confirmation');
 await page.locator('[data-journal-clear]').click();
 await page.evaluate(key=>{const set=Storage.prototype.setItem;window.restoreErase=()=>{Storage.prototype.setItem=set;};Storage.prototype.setItem=function(k,v){if(k===key)throw new Error('blocked journal erase');return set.call(this,k,v);};},key);
 await journalPanel.locator('[data-journey-erase-confirm]').click();await page.evaluate(()=>window.restoreErase());
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),optedIn);
 assert.equal(await page.locator('[data-journal]').inputValue(),'New unsent text after confirmation');
 assert.equal(await page.locator('[data-journal-consent]').isChecked(),true);
 assert.match(await page.locator('[data-journey-status]').textContent(),/could not be erased/);
 // Explicit privacy opt-out keeps its existing Save semantics.
 await page.locator('[data-journal-consent]').uncheck();await page.locator('[data-journey-save]').click();
 assert.equal(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).journal,key),'');
 assert.deepEqual(errors,[]);await context.close();console.log('PASS Journey unknown fields, invalid/future records, scoped erase and cross-tab visit-only recovery; guarded concurrent journal/routine actions preserve drafts, selected scope and opt-out');
}finally{await browser.close();server.kill();}
