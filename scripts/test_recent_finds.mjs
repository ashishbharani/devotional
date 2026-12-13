import assert from 'node:assert/strict';
import {rememberRecent,recentState} from '../docs/javascripts/dhc-recent-finds.mjs';
const root=new URL('https://example.test/devotional/');
const record=(n)=>({id:'HDC-'+n,title:'Work '+n,path:'/devotional/categories/example/#work-HDC-'+n});
assert.equal(recentState(null,root).enabled,false);
let s={enabled:false,items:[]};
assert.deepEqual(rememberRecent(s,record(1),root),s);
s={enabled:true,items:[]};
for(let n=0;n<14;n++)s=rememberRecent(s,record(n),root);
assert.equal(s.items.length,8);
assert.deepEqual(s.items.map(x=>x.id),[13,12,11,10,9,8,7,6].map(n=>'HDC-'+n));
s=rememberRecent(s,record(8),root);
assert.equal(s.items[0].id,'HDC-8');
assert.equal(s.items.filter(x=>x.id==='HDC-8').length,1);
for(const path of ['https://evil.test/devotional/categories/example/#work-HDC-0','//evil.test/example/#work-HDC-0',
 '/devotional/tools/example/#work-HDC-0','/devotional/categories/../account/#work-HDC-0',
 '/devotional/categories/example/?query=secret#work-HDC-0','/devotional/categories/example/#work-HDC-1',
 'javascript:alert(1)']){
 const bad={...record(0),path};
 assert.equal(rememberRecent(s,bad,root),s,path);
}
const stored=recentState(JSON.stringify({enabled:true,items:[{...record(3),extra:'ignored'},record(3),record(4)],query:'secret'}),root);
assert.deepEqual(stored.items,[record(3),record(4)]);
assert.deepEqual(recentState('x'.repeat(18000),root),{enabled:false,items:[]});
console.log('PASS recent finds opt-in, bounded MRU, normalization, and strict same-site catalogue anchors');
