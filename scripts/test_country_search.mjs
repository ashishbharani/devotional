import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {SearchEngine} from '../docs/javascripts/search-core.mjs';
const data=JSON.parse(await readFile('site/assets/works-index.json','utf8'));
const index=JSON.parse(await readFile('site/assets/universal-search.json','utf8'));
const exact=data.works.find(w=>w[4]);
const matrix={...data,works:data.works.map(w=>w)};
const sourceRows=matrix.works.flatMap((w,i)=>w.length===7?[i]:[]);
const sg=sourceRows.at(-1),my=sourceRows.at(-2);
const sample=matrix.works[sg][0],unknown=matrix.works[my][0];
matrix.works[sg]=[...matrix.works[sg],['SG','MY']];
matrix.works[my]=[...matrix.works[my],[]];
const engine=new SearchEngine(matrix,index);
for(const code of ['SG','MY']){
 const h=engine.search(sample,{country:code}).hits;
 assert.ok(h.some(x=>x.index===sg));
 assert.ok(h.every(x=>matrix.works[x.index][7]?.includes(code)),'even exact-title bypass respects country');
}
assert.ok(engine.search(unknown,{country:'unverified'}).hits.some(x=>x.index===my));
assert.ok(engine.search(unknown,{country:'IN'}).hits.every(x=>x.index!==my));
assert.ok(engine.search(exact[0],{tier:exact[4],country:'IN'}).hits.some(x=>matrix.works[x.index][6]===exact[6]));
assert.equal(engine.search(exact[0],{country:'not-a-country'}).hits.length,0);
assert.equal(engine.facets.country.get('IN').size,sourceRows.length-2+data.works.filter(w=>w[7]?.includes('IN')).length);
console.log('PASS Country filtering, multi-country and unverified extensions, legacy Tier compatibility, and exact-title country enforcement.');
