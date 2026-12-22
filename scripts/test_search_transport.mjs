import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {gzipSync} from 'node:zlib';
import {expandSearchIndex} from '../docs/javascripts/search-transport.mjs';
import {SearchEngine} from '../docs/javascripts/search-core.mjs';
const root=resolve(process.env.HDC_TEST_SITE||'site','assets');
const bytes=async name=>readFile(resolve(root,name+'.json'));
const [compactRaw,fullRaw,liteRaw]=await Promise.all(['works-index','universal-search','universal-search-lite'].map(bytes));
const [compact,full,lite]=[compactRaw,fullRaw,liteRaw].map(b=>JSON.parse(b));
const rebuilt=await expandSearchIndex(compact,lite);
assert.equal(lite.compactDigest,full.compactDigest);
assert.deepEqual(rebuilt.nodes,full.nodes);
assert.deepEqual({...rebuilt.postings},full.postings);
assert.deepEqual({...rebuilt.nodePostings},full.nodePostings);
for (const key of Object.keys(full)) if (!['nodes','postings','nodePostings'].includes(key))assert.deepEqual(rebuilt[key],full[key],key);
const old=new SearchEngine(compact,full),next=new SearchEngine(compact,rebuilt);
for(const [query,filters] of [['Hanuman Chalisa',{}],['Shri Krishna Bhajan',{}],['शिव कवच',{}],['Balaji',{}],['Durga Saptashati',{}],['ॐ नमः शिवाय',{}],['zzqqxx',{}],['Ganesha',{country:'IN'}],['Krishna Bhajan',{language:0}],['',{category:1}],['Krishna',{literal:true}]]){
 const a=old.search(query,filters),b=next.search(query,filters);delete a.elapsedMs;delete b.elapsedMs;assert.deepEqual(a,b,query);
}
await assert.rejects(expandSearchIndex(compact,{...lite,rebuildDigest:'f'.repeat(64)}),/integrity mismatch/);
assert.equal(await expandSearchIndex(compact,full),full,'legacy complete index remains compatible');
const size=b=>gzipSync(b,{level:6}).length;
const oldSize=size(fullRaw)+size(compactRaw),newSize=size(liteRaw)+size(compactRaw);
assert.ok(newSize<=4500000&&newSize<oldSize*.6,'materially smaller complete transport');
console.log('PASS exact index reconstruction, semantic parity, corrupt proof rejection, offline fallback compatibility;',oldSize,'→',newSize,'gzip bytes');
