import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { createHash } from 'node:crypto';
import { resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { SearchEngine, normalize, tokens, editDistance } from '../docs/javascripts/search-core.mjs';
import { romanizeIndic, phoneticKey } from '../docs/javascripts/search-normalize.mjs';

const site = process.env.HDC_TEST_SITE
  ? pathToFileURL(resolve(process.env.HDC_TEST_SITE) + sep)
  : new URL('../site/', import.meta.url);
const json = async name => JSON.parse(await readFile(new URL('assets/' + name, site), 'utf8'));
const compact = await json('works-index.json'), index = await json('universal-search.json');
const graph = await json('identity-graph.json');
const edition = JSON.parse(await readFile(new URL('../data/hdc-v15-edition.json', import.meta.url), 'utf8'));
for (const file of ['javascripts/abp.js', 'javascripts/universal-search.js', 'javascripts/search-core.mjs', 'javascripts/search-normalize.mjs', 'javascripts/search-worker.mjs', 'stylesheets/search.css']) {
  assert.deepEqual(await readFile(new URL('../docs/' + file, import.meta.url)), await readFile(new URL(file, site)), 'built search asset matches source: ' + file);
}
assert.equal(createHash('sha256').update(await readFile(new URL('assets/works-index.json', site))).digest('hex'), index.compactDigest, 'work rows and postings are a matching version');
const start = performance.now(), engine = new SearchEngine(compact, index);
const benchmark = JSON.parse(await readFile(new URL('./find-benchmark.json', import.meta.url), 'utf8'));
let benchmarkCount = benchmark.original.length;
for (const [kind, rows] of Object.entries(benchmark.identity)) {
  let rankOne = 0;
  for (const [query, expected] of rows) {
    const top = engine.search(query).identities.slice(0, 3).map(result => result.name);
    if (top[0] === expected) rankOne++;
    assert.equal(top[0], expected, kind + ': first verified identity for ' + query);
    benchmarkCount++;
  }
  console.log('Find benchmark ' + kind + ': rank 1 = ' + rankOne + '/' + rows.length);
}
for (const [query, expected] of benchmark.ambiguous) {
  const top = engine.search(query).identities.slice(0, 3);
  for (const name of expected) {
    assert.ok(top.some(result => result.name === name && result.ambiguous),
      query + ': preserve distinct ambiguous identity ' + name);
  }
  benchmarkCount++;
}
assert.equal(benchmarkCount, 60, 'five search classes and curated original-source fixtures');
if(process.env.HDC_PRACTICE_PREVIEW==='1'){
// Validate the queries emitted by the actual featured identity cards. Compound
// catalogue labels are preserved for display, but are not necessarily aliases.
const exploration=await readFile(new URL('explore/index.html',site),'utf8');
const cardQueries=[...exploration.matchAll(/href="\.\.\/find\/\?w=([^"<>]+)">Documented aliases and related identities/g)].map(match=>decodeURIComponent(match[1].replaceAll('+',' ')));
assert.deepEqual(cardQueries,['Ganesha','Shiva','Vishnu','Hanuman']);
for(const query of cardQueries)assert.ok(engine.search(query,{}).identities.some(e=>e.name===query),'featured card reaches its real canonical identity: '+query);

}
console.log('Engine startup ms:', +(performance.now() - start).toFixed(2));
const overlay=JSON.parse(await readFile(new URL('../data/worldwide-works.json', import.meta.url),'utf8')).records;
assert.equal(compact.works.length, edition.work_count+overlay.length);
assert.equal(compact.works.filter(row=>row.length===7).length,edition.work_count);
assert.equal(compact.countries.baseline,'IN');
assert.equal(engine.facets.country.get('IN').size,edition.work_count+overlay.filter(row=>row.countries.some(tag=>tag.code==='IN')).length);
assert.equal(index.coverage.categories, edition.category_count);
assert.equal(index.coverage.sections, edition.groups);
assert.equal(new Set(compact.works.map(w => w[6])).size, compact.works.length);
for (let i = 0; i < compact.works.length; i++) {
  const work = compact.works[i];
  assert.ok(engine.titleRows.get(tokens(work[0]).join(' ')).includes(i), 'every canonical title directly indexed');
  for (const token of new Set(tokens(work[0]))) assert.ok(index.postings[token].includes(i), 'every canonical title token indexed');
}
const ids = new Set([...index.nodes.map(n => n.id), ...index.entities.map(e => e.id), ...index.aliases.map(a => a.id), ...compact.works.map(w => w[6])]);
for (const edge of graph) {
  assert.ok(ids.has(edge.from) && ids.has(edge.to), 'graph has no dangling references');
  assert.ok(edge.source);
}
for (const node of index.nodes) {
  assert.ok(node.works.length && node.works.every(i => i >= 0 && i < compact.works.length));
  assert.ok(node.url.startsWith('categories/') && !node.url.includes('..'));
  for (const token of new Set(tokens(node.name))) assert.ok(index.nodePostings[token].some(i => index.nodes[i].id === node.id));
}
console.log('PASS all records, canonical IDs, hierarchy nodes, postings and graph references');
assert.equal(normalize('Śiva Kṛṣṇa'), 'siva krsna');
assert.equal(normalize('शिव कवच'), 'शिव कवच');
assert.notEqual(normalize('क'), normalize('की'));
assert.equal(normalize('aि'), 'aि', 'Indic marks beside Latin letters are not discarded');
assert.equal(normalize('x\u0301'), 'x', 'decomposed Latin accents fold consistently');
assert.deepEqual(tokens('शिव स्तोत्र'), ['शिव', 'स्तोत्र']);
assert.equal(editDistance('bake bihari', 'banke bihari'), 1);
assert.equal(romanizeIndic('शिव'), 'shiva');
assert.equal(phoneticKey('Bholenaath'), phoneticKey('Bholenath'));
assert.ok(engine.search('Bholenaath').identities.some(e => e.id === 'deity:shiva'));
const accepted = [
  ['Bake Bihari', 'banke-bihari'], ['Banke Bihari', 'banke-bihari'], ['बाँके बिहारी', 'banke-bihari'],
  ['Kanhaiya', 'krishna'], ['Gopal', 'krishna'], ['Mahesh', 'shiva'], ['Bholenath', 'shiva'],
  ['शिव', 'shiva'], ['சிவன்', 'shiva'], ['Bajrangbali', 'hanuman'], ['Anjaneya', 'hanuman'],
  ['Pillaiyar', 'ganesha'], ['Ganapati', 'ganesha'], ['Murugan', 'murugan'], ['Ranganatha', 'ranganatha'],
];
for (const [query, expected] of accepted) {
  const result = engine.search(query);
  assert.ok(result.identities.some(e => e.id === 'deity:' + expected), query + ': identity');
  assert.ok(result.hits.length, query + ': canonical works');
}
assert.ok(engine.search('Bake Bihari').identities[0].parents.some(e => e.id === 'deity:krishna'));
assert.ok(engine.search('Bake Bihari').identities[0].parents.some(e => e.edgeFrom === 'deity:banke-bihari' && e.edgeTo === 'deity:krishna'), 'relationship direction remains explicit');
assert.ok(engine.search('Krishna').identities[0].children.some(e => e.id === 'deity:banke-bihari'));
assert.ok(engine.suggest('bake bi').some(s => /Banke Bihari.*Krishna/.test(s.label)));
for (const query of ['bholen', 'anjane', 'बाँके']) assert.ok(engine.suggest(query).length);
for (const query of ['Balaji', 'Madhava', 'Shyam']) assert.ok(engine.search(query).identities.length > 1, query + ': ambiguity retained');
assert.deepEqual(engine.search('Shyam Baba').identities.map(e => e.id), ['deity:khatu-shyam']);
for (const query of ['Krishna Bhajan', 'Banke Bihari Aarti', 'शिव कवच', 'Vishnu Sahasranama', 'Navagraha', 'Jyotirlinga', 'Shiva स्तोत्र']) {
  const result = engine.search(query);
  assert.ok(result.hits.length || result.nodes.length, query + ': results');
  assert.equal(new Set(result.hits.map(h => compact.works[h.index][6])).size, result.hits.length, 'deduplication');
  assert.ok(result.hits.every((hit, i) => !i || result.hits[i - 1].score >= hit.score));
}
for (const category of new Set(compact.places.map(p => p[1]))) {
  const result = engine.search('', { category });
  assert.ok(result.hits.length && result.hits.every(h => compact.places[compact.works[h.index][5]][1] === category));
  const sample = compact.works[result.hits[0].index];
  assert.ok(engine.search(sample[0], { category }).hits.some(h => compact.works[h.index][6] === sample[6]));
}
const filtered = engine.search('Krishna Bhajan', { form: 'Kavach' });
assert.ok(filtered.hits.every(hit => engine.formMatches.get('bhajan').has(compact.works[hit.index][3]) && engine.formMatches.get('kavach').has(compact.works[hit.index][3])), 'typed and selected form filters intersect rather than override each other');
const sampleRow = compact.works[0], sampleCategory = compact.places[sampleRow[5]][1];
const multiple = engine.search(sampleRow[0], { category: sampleCategory, language: sampleRow[2], tier: sampleRow[4], form: compact.forms[sampleRow[3]] });
assert.ok(multiple.hits.some(hit => hit.index === 0), 'all four filters preserve a matching exact title');
assert.ok(multiple.hits.every(hit => {
  const w = compact.works[hit.index];
  return compact.places[w[5]][1] === sampleCategory && w[2] === sampleRow[2] && w[4] === sampleRow[4] && engine.formMatches.get(tokens(compact.forms[sampleRow[3]]).join(' ')).has(w[3]);
}));
assert.equal(engine.search('a-completely-unpublished-word-zzqqxx').hits.length, 0);
assert.equal(engine.search('<script>alert("xss")</script>').hits.length, 0);
assert.doesNotThrow(() => engine.search('constructor'), 'prototype-named tokens are ordinary text');
assert.ok(engine.suggest('Hanuman Chal').some(s => /Hanuman Chalisa/i.test(s.label)), 'canonical work-title autocomplete');
for (const query of ["Durga Saptashati", "Durgā Saptaśatī", "दुर्गासप्तशती"]) {
  const named = index.aliases.filter(v => v.text === query && v.work && v.status === "verified");
  assert(named.length >= 2, "preserve distinct sourced catalogue recitations");
  assert(named.every(v => v.canonical === "Devi Mahatmyam" &&
    v.source === "https://sanskritdocuments.org/doc_devii/durga700.html"));
  const hits = engine.search(query).hits;
  assert(named.every(a => hits.some(h => compact.works[h.index][6] === a.work)), "alternate title reaches exact records");
}
const aliasFixture = { ...index, aliases: [...index.aliases, { text: 'Devotional work alternative test', work: compact.works[0][6], source: 'test-only', status: 'verified' }] };
const hanumanOriginals = compact.works
  .filter(w => w[0] === "Hanuman Chalisa" && compact.forms[w[3]] === "Chalisa" && compact.langs[w[2]] === "Awadhi")
  .map(w => w[6]).sort();
assert.equal(hanumanOriginals.length, 8, "Keep separate catalogue versions of the Awadhi Chalisa");
for (const [script, query] of [
  ["gujarati","હનુમાન ચાલીસા"], ["bengali","হনুমান চালীসা"], ["kannada","ಹನುಮಾನ ಚಾಲೀಸಾ"],
  ["telugu","హనుమాన చాలీసా"], ["tamil","ஹநுமாந சாலீஸா"],
]) {
  const named = index.aliases.filter(v => v.text === query && v.status === "verified" &&
    v.source === `https://sanskritdocuments.org/${script}/hindi/`);
  assert.deepEqual(named.map(v => v.work).sort(), hanumanOriginals, `source-bound ${script} lookup excludes translations and homa`);
  const actual = new Set(engine.search(query).hits.map(hit => compact.works[hit.index][6]));
  assert(hanumanOriginals.every(id => actual.has(id)), `${script} title reaches the same exact catalogue records`);
}
for (const query of ["Hanuman Chalisa", "हनुमान चालीसा"]) {
  const actual = new Set(engine.search(query).hits.map(hit => compact.works[hit.index][6]));
  assert(hanumanOriginals.every(id => actual.has(id)), `original query still reaches the same records: ${query}`);
}
// Native spellings are reviewed narrowly: query-language metadata remains
// separate from the script used to write a title. No canonical rows change.
const hitIds = result => result.hits.map(h => compact.works[h.index][6]).sort();
const nativeTamil = "ஹனுமான் சாலிசா", nativeGujarati = "ગુજરાતી આરતી";
const nativeTamilAliases = index.aliases.filter(a => a.text === nativeTamil && a.status === "verified");
assert.deepEqual(nativeTamilAliases.map(a => a.work).sort(), hanumanOriginals,
  "Tamil-script spelling points to only the exact original Awadhi catalogue records");
assert.ok(nativeTamilAliases.every(a =>
  a.source === "https://www.astroved.com/articles/hanuman-chalisa-tamil" &&
  a.scope.includes("not a Tamil translation")));
assert.deepEqual(hitIds(engine.search(nativeTamil)), hanumanOriginals);
assert.deepEqual(hitIds(engine.search(nativeGujarati)), hitIds(engine.search("Gujarati Aarti")));
assert.equal(engine.search(nativeGujarati).hits.length, 129);
assert.equal(index.forms.find(f => f.name === "Aarti").alias_sources["આરતી"],
  "https://download.kids.baps.org/Data/Sites/1/Media/DownloadableFile/422Satsang_Vihar_1___Guj.pdf#page=55");
for (const [native, english] of [
  ["ગુજરાતી આરતી Krishna", "Gujarati Aarti Krishna"], ["આરતી Gujarati", "Aarti Gujarati"],
  ["ગુજરાતી આરતી Durga", "Gujarati Aarti Durga"], ["ગુજરાતી આરતી zzqqxx", "Gujarati Aarti zzqqxx"],
  ["આરતી Balaji", "Aarti Balaji"], ["આરતી Shyam", "Aarti Shyam"],
  ["ગુજરાતી આરતી Sanskrit", "Gujarati Aarti Sanskrit"],
]) {
  const a = engine.search(native), b = engine.search(english);
  assert.deepEqual(hitIds(a), hitIds(b), native);
  assert.deepEqual(a.identities.map(i => i.id), b.identities.map(i => i.id), native + ": identity scope");
  assert.deepEqual(a.parsed.forms, b.parsed.forms);
  assert.deepEqual(a.parsed.residual, b.parsed.residual);
}
for (const query of [
  "தமிழ் ஹனுமான் சாலிசா", "ஹனுமான் சாலிசா தமிழ்", "Tamil ஹனுமான் சாலிசா",
  "ஹனுமான் சாலிசா Sanskrit", "ஹனுமான் சாலிசா zzqqxx", "ગુજરાતી આરતી zzqqxx",
]) assert.equal(engine.search(query).hits.length, 0, query + ": preserve language and residual restrictions");
for (const filters of [
  {language:compact.langs.indexOf("Sanskrit")}, {language:compact.langs.indexOf("Tamil")},
  {language:compact.langs.indexOf("Awadhi")}, {form:"Bhajan"}, {country:"IN"}, {country:"US"},
  {category:1}, {tier:"A"},
]) {
  assert.deepEqual(hitIds(engine.search(nativeTamil, filters)), hitIds(engine.search("હનુમાન ચાલીસા", filters)));
  assert.deepEqual(hitIds(engine.search(nativeGujarati, filters)), hitIds(engine.search("Gujarati Aarti", filters)));
}
assert.equal(engine.search("தமிழ் பஜனை").hits.length, 492);
assert.equal(engine.search("ગુજરાતી ભજન").hits.length, 500);
console.log("PASS narrow Gujarati form and Tamil-script Awadhi title recognition, compound/filter/negative controls");
const fixtureEngine = new SearchEngine(compact, aliasFixture);
assert.equal(fixtureEngine.search('Devotional work alternative test').hits[0].index, 0, 'work aliases resolve a CWID, not a guessed substring');
const measurements = [];
for (let i = 0; i < 5; i++) for (const query of ['Bake Bihari', 'शिव कवच', 'Krishna Bhajan', 'Balaji', 'Navagraha', 'Hanuman Chalisa Hindi']) {
  const began = performance.now(); engine.search(query); measurements.push(performance.now() - began);
}
measurements.sort((a, b) => a - b);
console.log(JSON.stringify({ coverage: index.coverage, aliases: index.aliases.length, graphEdges: graph.length,
  measuredQueries: measurements.length, p50ms: measurements[Math.floor(measurements.length * .5)], p95ms: measurements[Math.floor(measurements.length * .95)] }, null, 2));
console.log('PASS multilingual aliases, typo tolerance, ambiguity, combined queries, ranking and all-category filtering');

// HDC-01: 500 bounded intent grammar cases, distinct from full-catalogue ranking.
const intentNames = ['Hanuman','Shiva','Ganesha','Vishnu','Krishna','Banke Bihari','Balaji','Bholenath','Anjaneya','Pillaiyar'];
const intentLanguages = ['Hindi','English','Sanskrit','Marathi','Gujarati','Bengali','Punjabi','Tamil','Telugu','Kannada'];
const intentPrefixes = ['find me','show me','search for','look for','i want to find'];
let intentCases = 0;
for (const deity of intentNames) for (const language of intentLanguages) for (const prefix of intentPrefixes) {
  const query = prefix + ' ' + deity + ' prayers in ' + language;
  assert.deepEqual(engine.interpretIntent(query), {query: deity.toLowerCase(), language}, query);
  intentCases++;
}
assert.equal(intentCases, 500);
for (const query of ['Hanuman Chalisa','Balaji','Shyam Baba','शिव कवच','in Hindi','find me a-completely-unpublished-word-zzqqxx']) assert.equal(engine.interpretIntent(query), null, query);
assert.deepEqual(engine.interpretIntent('मुझे शिव की आरती हिंदी में दिखाओ'), {query:'शिव आरती',language:'Hindi'});
assert.deepEqual(engine.interpretIntent('Show me Hanuman bhajans in Hindi'), {query:'hanuman bhajan',language:'Hindi'});
const natural = engine.search('Find me Hanuman prayers in Hindi');
assert.ok(natural.hits.length, 'natural-language request reaches actual catalogue');
assert.ok(natural.hits.every(hit => (' ' + normalize(compact.langs[compact.works[hit.index][2]]) + ' ').includes(' hindi ')), 'explicit intent language constrains all results');
assert.deepEqual(natural.identities.map(e=>e.id),engine.search('Hanuman').identities.map(e=>e.id));
assert.ok(engine.search('Show me Balaji prayers in Hindi').identities.length > 1,'natural language preserves ambiguous identities');
assert.equal(engine.search('Find me Hanuman prayers in Hindi',{literal:true}).intent,null);
assert.equal(engine.search('',{literal:true}).hits.length,0,'literal mode alone never opens the entire catalogue');
assert.equal(engine.search('Find me Hanuman prayers in Hindi',{language:-1}).hits.length,0,'explicit unavailable filter does not broaden an interpreted query');
console.log('PASS 500 bounded grammar cases and actual catalogue intent, ambiguity and constraint checks');

// Post-release audit regressions: exact regional identities, honorific intent and subject relevance.
const regionalAudit = [['श्री कृष्ण','krishna'],['श्रीकृष्ण','krishna'],['శ్రీ కృష్ణ','krishna'],['శ్రీకృష్ణ','krishna'],['కృష్ణ','krishna'],['ಶ್ರೀ ಕೃಷ್ಣ','krishna'],['ಶ್ರೀಕೃಷ್ಣ','krishna'],['শ্রী কৃষ্ণ','krishna'],['শ্রীকৃষ্ণ','krishna'],['கிருஷ்ணா','krishna'],['ഹനുമാൻ','hanuman']];
const auditGroup = i => compact.places[compact.works[i][5]][2].split(' › ',1)[0];
for (const [query,name] of regionalAudit) {
  const result=engine.search(query);
  assert.ok(result.identities.some(e=>e.id==='deity:'+name), query+': identity');
  assert.ok(result.hits.length, query+': nonempty');
  assert.deepEqual(result.parsed.residual, [], query+': exact regional alias');
  const groupName=name.toUpperCase();
  const first=result.hits.find(h=>auditGroup(h.index)===groupName);
  assert.ok(first && result.hits.indexOf(first)<5,query+': direct group before incidental');
  const constrained=engine.search(query,{category:1,country:'IN'});
  assert.ok(constrained.hits.length && constrained.hits.every(h=>compact.places[compact.works[h.index][5]][1]===1 && engine.countryCodes(compact.works[h.index]).includes('IN')),query+': country/category constraints');
  const selected=constrained.hits.find(h=>auditGroup(h.index)===groupName);
  assert.ok(selected,query+': primary group under filters');
  const sample=compact.works[selected.index];
  const strict=engine.search(query,{category:compact.places[sample[5]][1],country:'IN',language:sample[2],form:compact.forms[sample[3]]});
  assert.ok(strict.hits.some(h=>compact.works[h.index][6]===sample[6]),query+': chosen exact source ID stays reachable under all filters');
  assert.ok(strict.hits.every(h=>compact.works[h.index][2]===sample[2] && engine.countryCodes(compact.works[h.index]).includes('IN') && engine.formMatches.get(tokens(compact.forms[sample[3]]).join(' ')).has(compact.works[h.index][3])));
  assert.equal(engine.search(query+' zzqqxxauditabsentword').hits.length,0,query+': unknown residual not erased');
}
for (const [query,group] of [['Krishna','KRISHNA'],['Shiva','SHIVA / MAHESH']]) {
  const r=engine.search(query);
  const primary=r.hits.find(h=>auditGroup(h.index)===group);
  const incidental=r.hits.find(h=>auditGroup(h.index)==='GANESHA' && h.reason==='Work title match');
  assert.ok(primary && incidental && primary.score>incidental.score,query+': actual direct devotional section outranks incidental Ganesha title');
  const exactTitle=compact.works[incidental.index][0], exact=engine.search(exactTitle);
  assert.ok(exact.hits.some(h=>h.index===incidental.index && h.score===1500),'same exact title remains highest priority');
}
for (const [query,name] of [['श्री हनुमान','hanuman'],['Sri Ganesh','ganesha'],['श्रीगणेश','ganesha']]) {
  const result=engine.search(query);
  assert.ok(result.hits.length,query+': original title or known identity');
  if(engine.titleRows.has(tokens(query).join(' '))) assert.ok(result.hits.some(h=>h.score===1500),query+': preserve literal title');
  else assert.ok(result.identities.some(a=>a.id==='deity:'+name),query+': standalone honorific matches a reviewed identity');
}
const auditAlias={text:'audit deity alias zq',entity:'deity:hanuman',status:'verified',source:'synthetic test'};
const honorificFixture=new SearchEngine(compact,{...index,aliases:[...index.aliases,auditAlias,{...auditAlias,text:'audit ambiguous alias zq'},{...auditAlias,text:'audit ambiguous alias zq',entity:'deity:ganesha'}]});
assert.deepEqual(honorificFixture.search('Sri audit deity alias zq').identities.map(a=>a.id),['deity:hanuman']);
assert.deepEqual(honorificFixture.search('श्री audit deity alias zq').parsed.residual,[]);
assert.equal(honorificFixture.search('Sri audit deity alias zq zzznotcatalogue').hits.length,0);
assert.deepEqual(new Set(honorificFixture.search('Sri audit ambiguous alias zq').identities.map(a=>a.id)),new Set(['deity:hanuman','deity:ganesha']));
assert.equal(engine.search('श्री हनुमान',{language:-1}).hits.length,0);
assert.equal(engine.search('శ్రీ zzqqxxauditabsentword').hits.length,0);
assert.ok(engine.search('శ్రీ కృష్ణ',{country:'unverified'}).hits.every(h=>engine.countryCodes(compact.works[h.index]).length===0));
console.log('PASS audit regional honorific aliases, ambiguity, filters and recorded devotional section priority');

// Second post-release search audit: compound honorifics and curated relevance.
for (const [query, id, group] of [['શ્રી ગણેશ','ganesha','GANESHA'],['શ્રી કૃષ્ણ','krishna','KRISHNA'],['ਸ੍ਰੀ ਕ੍ਰਿਸ਼ਨ','krishna','KRISHNA'],['माँ दुर्गा','durga','DURGA'],['मां दुर्गा','durga','DURGA'],['Maa Durga','durga','DURGA']]) {
  const r=engine.search(query); assert.ok(r.hits.length && r.identities.some(e=>e.id==='deity:'+id),query);
  assert.deepEqual(r.parsed.residual,[],query);assert.ok(r.hits.slice(0,5).some(h=>auditGroup(h.index)===group),query);
  assert.equal(engine.search(query+' zzqqxxauditabsentword').hits.length,0,query);
}
const caseIds = q => engine.search(q).hits.map(h=>compact.works[h.index][6]).sort();
for (const query of ['Shri Krishna bhajan','Sri Krishna bhajan','कृष्ण भजन','श्री कृष्ण भजन','ಶ್ರೀ ಕೃಷ್ಣ ಭಜನೆ','ಕೃಷ್ಣ ಭಜನೆ','கிருஷ்ண பஜனை','ਸ੍ਰੀ ਕ੍ਰਿਸ਼ਨ ਭਜਨ','శ్రీ కృష్ణ భజన','কৃষ্ণ ভজন']) {
  const r=engine.search(query);assert.deepEqual(r.parsed.residual,[],query);assert.ok(r.parsed.forms.includes('bhajan'),query);assert.equal(auditGroup(r.hits[0].index),'KRISHNA',query);
  assert.deepEqual(caseIds(query),caseIds('Krishna bhajan'),query+': identical IDs independent of script/honorific');
  assert.equal(engine.search(query+' zzqqxxauditabsentword').hits.length,0);
}
for (const query of ['Sri Krishna devotional works','prayers for Shri Krishna','prayers for Sri Krishna']) assert.deepEqual(caseIds(query),caseIds('Krishna'),query);
for (const [query,group] of [['Shiva kavach','SHIVA / MAHESH'],['Ganesh aarti','GANESHA'],['Krishna kavach','KRISHNA'],['Durga stotra','DURGA']]) {
  const r=engine.search(query), p=r.hits.find(h=>auditGroup(h.index)===group&&h.reason==='Recorded devotional section for this deity');
  assert.ok(r.hits.length,query);assert.ok(r.hits.slice(0,5).some(h=>auditGroup(h.index)===group),query);
  if (p) assert.ok(r.hits.every(h=>h.reason!=='Work title match'||h.score<p.score),query+': primary curated subject above incidental mentions');
  for (const i of engine.titleRows.get(tokens(query).join(' '))||[])assert.ok(r.hits.some(h=>h.index===i&&h.score===1500),query+': all exact titles preserved');
}
for(const [query,title] of [['ॐ नमः शिवाय','Om Namah Shivaya'],['ओम नमः शिवाय','Om Namah Shivaya'],['नमः शिवाय','Namah Shivaya'],['जय श्री राम','Jai Shri Ram']]) {
  const r=engine.search(query), expected=engine.titleRows.get(tokens(title).join(' '));assert.ok(expected.length&&r.hits.length,query);
  assert.deepEqual(r.hits.map(h=>h.index).sort((a,b)=>a-b),[...expected].sort((a,b)=>a-b),query+': all exact recorded title IDs, no guessed editions');
  assert.ok(r.hits.every(h=>h.reason==='Verified alternative work title'&&h.score===1400),query);
  assert.equal(engine.search(query,{language:-1}).hits.length,0,query+': unavailable language never broadens');
}
const compoundHindi=engine.search('find Shri Krishna bhajans in Hindi',{category:1,country:'IN'}); assert.ok(compoundHindi.hits.length);assert.ok(compoundHindi.hits.every(h=>auditGroup(h.index)&&compact.places[compact.works[h.index][5]][1]===1&&engine.countryCodes(compact.works[h.index]).includes('IN')&&tokens(compact.langs[compact.works[h.index][2]]).includes('hindi')));
assert.ok(engine.search('Sri Balaji bhajan').identities.length>1,'honorific compound preserves ambiguity');
assert.equal(engine.search('Sri zzqqxxauditabsentword bhajan').hits.length,0);
console.log('PASS second-audit compound and multilingual search, exact work title aliases, subject relevance and constrained IDs');
