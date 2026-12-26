/* Exact catalogue title spellings are not new religious aliases.
   Run against a built site: HDC_TEST_SITE=site node scripts/test_title_spelling_recovery.mjs */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {SearchEngine,tokens,editDistance} from '../docs/javascripts/search-core.mjs';
const site=pathToFileURL(resolve(process.env.HDC_TEST_SITE||'site')+sep);
const read=async n=>JSON.parse(await readFile(new URL('assets/'+n,site),'utf8'));
const compact=await read('works-index.json'),index=await read('universal-search.json');
const engine=new SearchEngine(compact,index);
const baseline=process.env.HDC_SEARCH_BASELINE_MODULE?
  new (await import(pathToFileURL(resolve(process.env.HDC_SEARCH_BASELINE_MODULE)).href)).SearchEngine(compact,index):null;
function pair(q,filters={}){
  const r=engine.search(q,filters);
  if(baseline){
    const prior=baseline.search(q,filters);
    if(prior.hits.length)assert.deepEqual(r.hits,prior.hits,'positive results/ranking unchanged: '+q);
    assert.deepEqual(r.identities,prior.identities,'no invented religious identity: '+q);
    assert.deepEqual(r.nodes,prior.nodes,'no invented hierarchy: '+q);
    return [r,prior];
  }
  return [r,null];
}
for(const [query,title] of [
  ['Divya Prabadham 0368 - Periyalvar Tirumoli Pasuram','Divya Prabandham 0368 - Periyalvar Tirumoli Pasuram'],
  ['Botad Aksar Bhuvan','Botad Akshar Bhuvan'],
  ['Kumbh Pilgrmage - Ujjain Sacred-River Site','Kumbh Pilgrimage - Ujjain Sacred-River Site'],
]){
  const [r]=pair(query);
  assert(r.hits.some(h=>compact.works[h.index][0]===title),'known contextual correction: '+query);
  const exact=engine.search(title), top=exact.hits[0];
  assert.equal(compact.works[top.index][0],title);
  assert.equal(top.score,1500);
  assert.equal(top.titleSpellingRecovery,undefined,'exact title unchanged');
}
// Independent category-stratified deterministic sample: not the 27-Dec deletion seed.
const seed='DHC-title-recovery-2026-12-27-independent-A2';
const digest=s=>createHash('sha256').update(seed+'|'+s).digest('hex');
const byCat=new Map();
compact.works.forEach((w,i)=>{
  const title=engine.titles[i], words=title.split(' ');
  if(words.length<2||words.length>14||title.length>145||
    engine.titleRows.get(title)?.length!==1||!/^[a-z0-9 ]+$/.test(title)||
    !words.some(p=>/^[a-z]{6,}$/.test(p)))return;
  const cat=compact.places[w[5]][1], h=digest(w[6]);
  if(!byCat.has(cat)||h<byCat.get(cat).h)byCat.set(cat,{i,h,words});
});
assert.equal(byCat.size,43);
const stats={n:0,exact:0,existingTop5:0,top1:0,top5:0,missing:0,recovered:0,wrong:[]};
for(const [cat,{i,h,words}] of [...byCat].sort((a,b)=>a[0]-b[0])){
  const w=compact.works[i], [ex]=pair(w[0]);
  assert.equal(ex.hits[0]?.index,i,'exact canonical title '+w[0]); stats.exact++;
  const [fold]=pair('  '+w[0].toUpperCase().replace(/ +/g,'   ')+'  ');
  assert.equal(fold.hits[0]?.index,i,'case/space identity '+w[0]);
  const eligible=words.flatMap((v,j)=>/^[a-z]{6,}$/.test(v)?[j]:[]);
  const position=eligible[parseInt(h.slice(0,4),16)%eligible.length], token=words[position];
  const at=1+parseInt(h.slice(4,8),16)%(token.length-2);
  const old=token[at], replacement=old==='x'?'z':'x';
  const kind=cat%3;
  const altered=kind===0?token.slice(0,at)+token.slice(at+1):
    kind===1?token.slice(0,at)+replacement+token.slice(at+1):
    token.slice(0,at)+replacement+token.slice(at);
  const query=words.map((v,j)=>j===position?altered:v).join(' ');
  const [r,prior]=pair(query),rank=r.hits.findIndex(x=>x.index===i)+1;
  stats.n++;if(rank===1)stats.top1++;if(rank&&rank<=5)stats.top5++;if(!rank){stats.missing++;stats.wrong.push({cat,query,title:w[0],count:r.hits.length});}
  if(prior?.hits.slice(0,5).some(x=>x.index===i))stats.existingTop5++;
  for(const hit of r.hits.filter(x=>x.reason.startsWith('Possible work-title match'))){
    stats.recovered++;
    assert.equal(editDistance(query,engine.titles[hit.index]),1,'whole normalized title exactly one edit');
    assert.deepEqual(tokens(query).filter(v=>/\\d/.test(v)),tokens(engine.titles[hit.index]).filter(v=>/\\d/.test(v)),'numeric anchors unchanged');
  }
}
assert.equal(stats.n,43);
// Fixture deliberately contains a two-way spelling ambiguity and competing known identity.
const c={works:[
 ['Ritual Kalpana 12','',0,0,'A',0,'a'],['Ritual Kalpata 12','',1,1,'B',1,'b'],
 ['Hymn Sacred Devaka','',0,0,'A',0,'c'],['Hymn Another 13','',0,0,'A',0,'d'],
],places:[['',1,'A'],['',2,'B']],langs:['English','Hindi'],forms:['Stotra','Mantra'],countries:{baseline:'IN'}};
const postings={};c.works.forEach((w,i)=>tokens(w[0]).forEach(t=>(postings[t]??=[]).push(i)));
const ix={version:1,entities:[{id:'identity:devana',name:'Sacred Devana'}],nodes:[],aliases:[{text:'Sacred Devana',entity:'identity:devana',status:'verified'}],languages:[],forms:[{name:'Stotra',aliases:[]},{name:'Mantra',aliases:[]}],postings,relationships:[],entityWorks:{'identity:devana':[2]}};
const mini=new SearchEngine(c,ix),q='ritual kalpaca 12';
const ambiguous=mini.search(q);
assert.deepEqual(ambiguous.hits.map(x=>x.index),[0,1]);
assert(ambiguous.hits.every(x=>x.titleSpellingRecovery===true&&x.reason.includes('review title')&&x.score===400));
assert.deepEqual(ambiguous.identities,[]);
assert.deepEqual(mini.search(q,{category:1}).hits.map(x=>x.index),[0]);
assert.deepEqual(mini.search(q,{language:1}).hits.map(x=>x.index),[1]);
assert.deepEqual(mini.search(q,{form:'Mantra'}).hits.map(x=>x.index),[1]);
assert.deepEqual(mini.search(q,{tier:'A'}).hits.map(x=>x.index),[0]);
assert.deepEqual(mini.search(q,{country:'GB'}).hits,[]);
assert.deepEqual(mini.search(q,{identity:'identity:devana'}).hits,[]);
assert.deepEqual(mini.recoverTitle(q,{}, {language:'Hindi'}).map(x=>x.index),[1]);
assert.deepEqual(mini.recoverTitle('hymn sacred devana',{},null),[],'exact multiword religious identity cannot be rewritten');
for(const negative of ['ritual kalpaca 13','ritual kalpaca 1','rttual kalpaca 12','kalpaca','unrelated kalpaca 12','ritual kalpaca 12 extra','ritual kalpaca 12 99','ritual kalpca 12'])
  assert.deepEqual(mini.recoverTitle(negative,{},null),[],negative);
assert.deepEqual(mini.recoverTitle(q,{literal:true},null),[]);
assert.deepEqual(mini.recoverTitle('ritual kalpana 12',{},null),[]);
const dictionary=JSON.parse(await readFile(new URL('../docs/assets/i18n.json',import.meta.url),'utf8'));
const section=dictionary.sections.find(x=>x.keys.includes('findPossibleTitle'));
assert.deepEqual(section.keys,['findPossibleTitle']);
assert.deepEqual(Object.keys(section.values).sort(),Object.keys(dictionary.localeNames).sort());
for(const [locale,values] of Object.entries(section.values)){
  assert.equal(values.length,1);
  assert(values[0].trim());
  if(locale!=='en')assert.notEqual(values[0],section.values.en[0]);
}
assert.equal(section.values.en[0],ambiguous.hits[0].reason);
console.log('PASS ten registered localized possible-title labels');
console.log('PASS known contextual recovery, 43 exact title/case-space pairs, ambiguous and constrained matches, numeric/identity/no-bypass guards',JSON.stringify(stats));
