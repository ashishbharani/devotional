// Source-only state contract: execute the actual old local-state helper and new controller.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = process.argv[2];
const state = fs.readFileSync(path.join(base,'docs/javascripts/abp-local-state.js'),'utf8');
const controller = fs.readFileSync(path.join(root,'docs/javascripts/hdc-learning-paths.js'),'utf8');
const key='hdc-learning-paths-v1-ramayana-welcome-friendship-service';
const oldKey='hdc-journey-state-v1';
const initialOld='{"journal":"private journal","sessions":[]}';
function fixture(initial = null){
  const data=new Map([[oldKey, initialOld]]);
  if(initial!==null) data.set(key,initial);
  let readBlocked=false,writeBlocked=false,confirm=true,writes=0;
  const windowHandlers=new Map();
  const el=()=>({hidden:true,checked:false,disabled:false,textContent:'',dataset:{},events:{},attrs:{},
    addEventListener(n,fn){this.events[n]=fn},
    setAttribute(n,v){this.attrs[n]=v},
    removeAttribute(n){delete this.attrs[n]},
    trigger(n='click'){this.events[n]?.()},
    closest(){return this.row ||= el();}
  });
  const ids=['welcome','friendship','service'];
  const marks=ids.map(id=>Object.assign(el(),{dataset:{learningMark:id}}));
  const fields=Object.fromEntries(['status','controls','next','next-row','consent','save','reload','erase','erase-consent'].map(k=>[k,el()]));
  const area=Object.assign(el(),{dataset:{learningPath:'ramayana-welcome-friendship-service'},
    querySelector:n=>fields[n.slice(15,-1)],querySelectorAll:()=>marks});
  const context=vm.createContext({
    document:{readyState:'complete',querySelector:()=>area},
    localStorage:{getItem(k){if(readBlocked)throw Error();return data.get(k)??null;},
      setItem(k,v){if(writeBlocked)throw Error();writes++;data.set(k,v);}},
    addEventListener(n,fn){const list=windowHandlers.get(n)||[];list.push(fn);windowHandlers.set(n,list)},
    confirm:()=>confirm
  });
  vm.runInContext(state,context);
  vm.runInContext(controller,context);
  return {fields,marks,data,writes:()=>writes,
    blocked(v){writeBlocked=v},readBlocked(v){readBlocked=v},confirm(v){confirm=v},
    storage(k){for(const fn of windowHandlers.get('storage')||[])fn({key:k});},
    select(i){marks[i].checked=true;},
    save(){fields.consent.checked=true;fields.consent.trigger('change');fields.save.trigger();},
    erase(){fields['erase-consent'].checked=true;fields['erase-consent'].trigger('change');fields.erase.trigger();},
    old(){assert.equal(data.get(oldKey),initialOld);}
  };
}
{
 const f=fixture(); assert.equal(f.writes(),0); assert.equal(f.fields.save.disabled,true);
 assert.equal(f.fields.next.attrs.href,'#lesson-welcome');
 f.select(1); f.fields.save.trigger(); assert.equal(f.writes(),0);
 f.save(); assert.equal(f.writes(),1);
 assert.deepEqual(JSON.parse(f.data.get(key)),{schema:1,completed:['friendship']});
 assert.equal(f.fields.consent.checked,false); f.old();
 f.select(0); f.save(); assert.equal(f.fields.next.attrs.href,'#lesson-service');
 f.select(2); f.save(); assert.equal(f.fields['next-row'].hidden,true);
 f.fields.erase.trigger(); assert.equal(f.writes(),3);
 f.erase(); assert.deepEqual(JSON.parse(f.data.get(key)),{schema:1,completed:[]});
 assert.equal(f.fields.next.attrs.href,'#lesson-welcome'); f.old();
}
for (const raw of ['{','{"schema":2,"completed":[]}','{"schema":1,"completed":["bogus"]}','{"schema":1,"completed":["welcome","welcome"]}','{"schema":1,"completed":[],"unknown":1}']) {
 const f=fixture(raw); assert.equal(f.fields.save.disabled,true); f.select(0); f.save(); f.erase();
 assert.equal(f.writes(),0); assert.equal(f.data.get(key),raw); f.old();
}
{
 const f=fixture(); f.select(0); f.blocked(true); f.save(); assert.equal(f.writes(),0); assert.equal(f.marks[0].checked,true);
 f.blocked(false); f.save(); assert.equal(f.writes(),1); f.old();
}
{
 const f=fixture(); f.select(0); f.data.set(key,'{"schema":1,"completed":["service"]}'); f.storage(key);
 f.save(); assert.equal(f.writes(),0); assert.equal(f.marks[0].checked,true);
 f.confirm(false); f.fields.reload.trigger(); assert.equal(f.marks[0].checked,true);
 f.confirm(true); f.fields.reload.trigger(); assert.equal(f.marks[0].checked,false); assert.equal(f.marks[2].checked,true);
 f.select(1); f.save(); assert.deepEqual(JSON.parse(f.data.get(key)).completed,['friendship','service']); f.old();
}
{
 const f=fixture(); f.select(0); f.data.set(key,'{"schema":1,"completed":["service"]}'); // no storage event
 f.save(); assert.equal(f.writes(),0); assert.deepEqual(JSON.parse(f.data.get(key)).completed,['service']); f.old();
}
console.log('PASS learning-state: opt-in, resume, scoped erase, five unsupported records, blocked write, cross-tab stale and silent conflict');
