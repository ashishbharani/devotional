import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createReadStream, statSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve, sep, extname} from 'node:path';
const {chromium}=createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT||'playwright');
const site=resolve(process.env.HDC_SITE_DIR||'site');
const type={'.html':'text/html;charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.json':'application/json'};
const server=createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(!url.pathname.startsWith('/devotional/'))return res.writeHead(404).end();
 const rel=decodeURIComponent(url.pathname.slice('/devotional/'.length));
 const file=resolve(site,rel.endsWith('/')||!rel?rel+'index.html':rel);
 if(!file.startsWith(site+sep))return res.writeHead(404).end();
 try{if(!statSync(file).isFile())return res.writeHead(404).end()}catch{return res.writeHead(404).end()}
 res.writeHead(200,{'Content-Type':type[extname(file)]||'application/octet-stream'});createReadStream(file).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port+'/devotional/';
const browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
try {
 const verseURL=base+'reader/bhagavad-gita/chapter-2/#gita-2-47';
 const packPath='assets/reader-translations/bhagavad-gita/en.json';
 for(const width of [320,390,1440]){
  const context=await browser.newContext({viewport:{width,height:880},serviceWorkers:'block',reducedMotion:'reduce'});
  await context.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
  const p=await context.newPage(),errors=[],requests=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('request',r=>{if(r.url().includes('/reader-translations/'))requests.push(r.url());});
  const pack=await(await p.request.get(base+packPath)).json();
  assert.equal(pack.review.reviewer,'Independent reviewer (name withheld at their request)');
  assert.equal(Object.keys(pack.translations).length,582);
  assert.equal(pack.reviewCohorts['besant-1922-chapter-2'].review.reviewedOn,'2026-12-26');
  for(const n of [3,26,33,41,64])assert(!Object.hasOwn(pack.translations,'gita-2-'+n));
  await p.goto(verseURL);
  const selector=p.locator('[data-reader-parallel]');
  const verse=p.locator('#gita-2-47'), original=verse.locator('p.hdc-verse');
  const translated=verse.locator('[data-reader-translation]');
  const source=await original.textContent();
  assert.equal(await selector.inputValue(),'original');
  assert.equal(requests.length,0);
  assert.equal(await translated.isVisible(),false);
  await selector.selectOption('en');
  await translated.waitFor({state:'visible'});
  assert.equal(await original.textContent(),source);
  assert.equal(await translated.locator('[data-reader-translation-text]').textContent(),pack.translations['gita-2-47'].text);
  assert.equal(await translated.locator('[data-reader-translation-text]').getAttribute('lang'),'en');
  assert.equal(await p.locator('[data-reader-translation]:visible').count(),67);
  for(const n of [3,26,33,41,64])assert.equal(await p.locator('#gita-2-'+n+' [data-reader-translation]').isVisible(),false);
  const v46=p.locator('#gita-2-46 [data-reader-translation]');
  assert.equal(await v46.locator('[data-reader-translation-text]').textContent(),pack.translations['gita-2-46'].text);
  assert.match(await v46.locator('[data-reader-translation-context]').textContent(),/Edition note:/);
  assert(await v46.locator('a[href*="gita-chapter-2-english"]').count());
  const geometry=await verse.evaluate(a=>{
   const one=a.querySelector('.hdc-verse').getBoundingClientRect(), two=a.querySelector('[data-reader-translation]').getBoundingClientRect();
   return {one:{top:one.top,bottom:one.bottom,right:one.right},two:{top:two.top,left:two.left},layout:getComputedStyle(a).display};
  });
  if(width>=1200){
    assert.equal(geometry.layout,'grid');
    assert(geometry.two.left>=geometry.one.right-1 && Math.abs(geometry.two.top-geometry.one.top)<40,JSON.stringify(geometry));
  }else assert(geometry.two.top>=geometry.one.bottom-1,JSON.stringify(geometry));
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await translated.getByRole('link',{name:'Annie Besant, 1922 · Source and review'}).click();
  await p.waitForURL(base+'reader/review/gita-2-47/');
  assert.match(await p.locator('main').innerText(),/does not cover other verses/);
  assert(!/Sentinel_|chatgpt\.com\/c\//i.test(await p.locator('article').innerText()));
  await p.getByRole('link',{name:'Return to Bhagavad Gita 2.47'}).click();
  await p.waitForURL(verseURL);
  await selector.selectOption('hi');
  await p.waitForFunction(()=>/No reviewed translations/.test(document.querySelector('[data-reader-translation-status]').innerText));
  assert.equal(await translated.isVisible(),false);
  await selector.selectOption('en');
  await translated.waitFor({state:'visible'});
  await selector.selectOption('original');
  assert.equal(await translated.isVisible(),false);
  assert(await original.isVisible());
  await p.goto(base+'reader/bhagavad-gita/chapter-3/#gita-3-1');
  const ch3Selector=p.locator('[data-reader-parallel]');
  await ch3Selector.selectOption('en');
  const v3=p.locator('#gita-3-1');
  await v3.locator('[data-reader-translation]').waitFor({state:'visible'});
  assert.equal(await p.locator('[data-reader-translation]:visible').count(),40);
  assert.equal(await v3.locator('[data-reader-translation-text]').textContent(),pack.translations['gita-3-1'].text);
  for(const n of [19,20,39])assert.equal(await p.locator('#gita-3-'+n+' [data-reader-translation]').isVisible(),false);
  const v32=p.locator('#gita-3-2 [data-reader-translation]');
  assert.match(await v32.locator('[data-reader-translation-context]').textContent(),/Edition note:/);
  assert(await v32.locator('a[href*="gita-chapter-3-english"]').count());
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await p.goto(base+'reader/bhagavad-gita/chapter-4/#gita-4-1');
  await p.locator('[data-reader-parallel]').selectOption('en');
  const v4=p.locator('#gita-4-1');
  await v4.locator('[data-reader-translation]').waitFor({state:'visible'});
  assert.equal(await p.locator('[data-reader-translation]:visible').count(),38);
  assert.equal(await v4.locator('[data-reader-translation-text]').textContent(),pack.translations['gita-4-1'].text);
  for(const n of [19,22,29,39])assert.equal(await p.locator('#gita-4-'+n+' [data-reader-translation]').isVisible(),false);
  assert.match(await v4.locator('[data-reader-translation-context]').textContent(),/Edition note:/);
  assert(await v4.locator('a[href*="gita-chapter-4-english"]').count());
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  for(const [ch,count,held,note] of [[5,27,[8, 18],1],[6,36,[6, 7, 8, 11, 12, 13, 19, 25, 33, 35, 43],1],[7,24,[5, 8, 11, 14, 25, 29],1],[8,23,[2, 4, 7, 18, 28],1]]){
   await p.goto(base+'reader/bhagavad-gita/chapter-'+ch+'/#gita-'+ch+'-1');
   await p.locator('[data-reader-parallel]').selectOption('en');
   const v=p.locator('#gita-'+ch+'-1');
   await v.locator('[data-reader-translation]').waitFor({state:'visible'});
   assert.equal(await p.locator('[data-reader-translation]:visible').count(),count);
   assert.equal(await v.locator('[data-reader-translation-text]').textContent(),pack.translations['gita-'+ch+'-1'].text);
   for(const n of held)assert.equal(await p.locator('#gita-'+ch+'-'+n+' [data-reader-translation]').isVisible(),false);
   const noteElement=p.locator('#gita-'+ch+'-'+note+' [data-reader-translation-context]');
   assert.match(await noteElement.textContent(),/Edition note:/);
   assert(await noteElement.locator('a[href*="gita-chapter-'+ch+'-english"]').count());
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }
  // Exact historical Brahma Sutra headings, independent of other pack selections.
  const brahmaPack=await(await p.request.get(base+'assets/reader-translations/brahma-sutra/en.json')).json();
  const brahmaSelected=[2,4,5,6,10,12], brahmaHeld=[1,3,7,8,9,11,13,14,15,16];
  const brahmaNew=['1-1-1','1-2-17','1-2-24','1-2-30','1-2-31','1-1-2','1-1-3','1-1-4','1-1-5','1-1-6','1-1-7','1-1-8','1-1-10','1-1-11','1-1-12',...Array.from({length:20},(_,i)=>'1-1-'+(i+13)), '1-3-1','1-3-2','1-3-4','1-3-5','1-3-8','1-3-9','1-3-13','1-3-16','1-3-17','1-3-19','1-3-28','1-3-29','1-3-41','1-3-42','1-3-43','1-3-44','1-4-2','1-4-4','1-4-6','1-4-7','1-4-8','1-4-9','1-4-12','1-4-13','1-4-17','1-4-18','1-4-20','1-4-23','1-4-24','1-4-28','1-4-29','2-1-1','2-1-3','2-1-5','2-1-6','2-1-7','2-1-8','2-1-9','2-1-10','2-1-13','2-1-16','2-1-17','2-1-19','2-1-20','2-1-23','2-1-24','2-1-25','2-1-26','2-1-27','2-1-29','2-1-30','2-1-31','2-1-33','2-1-36','2-2-6','2-2-7','2-2-9','2-2-12','2-2-13','2-2-14','2-2-15','2-2-16','2-2-19','2-2-20','2-2-21','2-2-22','2-2-24','2-2-25','2-2-26','2-2-27','2-2-28','2-2-30','2-2-33','2-2-34','2-2-38','2-2-40','2-2-42','2-3-4','2-3-7','2-3-8','2-3-9','2-3-10','2-3-15','2-3-18','2-3-19','2-3-24','2-3-25','2-3-26','2-3-31','2-3-32','2-3-33','2-3-35','2-3-36','2-3-37','2-3-38','2-3-39','2-3-43','2-3-44','2-3-46','2-3-47','2-3-48','2-3-50','2-3-51','2-4-1','2-4-3','2-4-5','2-4-6','2-4-7','2-4-8','2-4-10','2-4-11','2-4-12','2-4-14','2-4-15','2-4-17','2-4-18','3-1-1','3-1-2','3-1-3','3-1-4','3-1-6','3-1-10','3-1-11','3-1-14','3-1-15','3-1-16','3-1-17','3-1-18','3-1-22','3-1-23','3-1-26','3-1-27','3-2-3','3-2-8','3-2-9','3-2-11','3-2-12','3-2-13','3-2-14','3-2-16','3-2-17','3-2-18','3-2-21','3-2-22','3-2-23','3-2-25','3-2-29','3-2-31','3-2-32','3-2-33','3-2-34','3-2-35','3-2-36','3-2-37','3-2-38','3-2-40'];
  const exactNew={
   '1-1-1':['1-1-1',9,'Then therefore the enquiry into Brahman.'],
   '1-2-17':['1-2-16',128,'And on account of the statement of the way of him who has heard the Upanishads.'],
   '1-2-24':['1-2-23',140,'And on account of its form being mentioned.'],
   '1-2-30':['1-2-29',150,'On account of the manifestation, so Âsmarathya opines.'],
   '1-2-31':['1-2-30',151,'On account of remembrance; so Bâdari opines.'],
   "1-1-2":["1-1-2", 15, "(Brahman is that) from which the origin, &c. (i.e. the origin, subsistence, and dissolution) of this (world proceed)."],
   "1-1-3":["1-1-3", 19, "(The omniscience of Brahman follows) from its being the source of Scripture."],
   "1-1-4":["1-1-4", 22, "But that (Brahman is to be known from Scripture), because it is connected (with the Vedânta-texts) as their purport."],
   "1-1-5":["1-1-5", 47, "On account of seeing (i.e. thinking being attributed in the Upanishads. to the cause of the world; the pradhâna) is not (to be identified with the cause indicated by the Upanishads; for) it is not founded on Scripture."],
   "1-1-6":["1-1-6", 53, "If it is said that (the word ‘seeing’) has a figurative meaning, we deny that, on account of the word Self (being applied to the cause of the world)."],
   "1-1-7":["1-1-7", 55, "(The pradhâna cannot be designated by the term ‘Self’) because release is taught of him who takes his stand on that (the Sat)."],
   "1-1-8":["1-1-8", 57, "And (the pradhâna cannot be denoted by the word ‘Self’) because there is no statement of its having to be set aside."],
   "1-1-10":["1-1-9", 59, "On account of (the individual Soul) going to the Self (the Self cannot be the pradhâna)."],
   "1-1-11":["1-1-10", 60, "On account of the uniformity of view (of the Vedânta-texts, Brahman is to be considered the cause)."],
   "1-1-12":["1-1-11", 61, "And because it is directly stated in Scripture (therefore the all-knowing Brahman is the cause of the world)."],
   "1-1-13":["1-1-12", 64, "(The Self) consisting of bliss (is the highest Self) on account of the repetition (of the word ‘bliss,’ as denoting the highest Self)."],
   "1-1-14":["1-1-13", [66, 67], "If (it be objected that the term ânandamaya, consisting of bliss, can) not (denote the highest Self) on account of its being a word denoting a modification (or product); (we declare the objection to be) not (valid) on account of abundance, (the idea of which may be expressed by the affix maya.)"],
   "1-1-15":["1-1-14", 67, "And because he is declared to be the cause of it, (i.e. of bliss; therefore maya is to be taken as denoting abundance.)"],
   "1-1-16":["1-1-15", [67, 68], "Moreover (the ânandamaya is Brahman because) the same (Brahman) which had been referred to in the mantra is sung, (i.e. proclaimed in the Brâhmaṇa passage as the ânandamaya.)"],
   "1-1-17":["1-1-16", 69, "(The Self consisting of bliss is the highest Self,) not the other (i.e. the individual Soul), on account of the impossibility (of the latter assumption)."],
   "1-1-18":["1-1-17", 69, "And on account of the declaration of the difference (of the two, the ânandamaya cannot be the transmigrating soul)."],
   "1-1-19":["1-1-18", 70, "And on account of desire (being mentioned as belonging to the ânandamaya) no regard is to be had to what is inferred, (i.e. to the pradhâna inferred by the Sâṅkhyas.)"],
   "1-1-20":["1-1-19", 71, "And, moreover, it (i.e. Scripture) teaches the joining of this (i.e. the individual soul) with that, (i.e. the Self consisting of bliss), on that (being fully known)."],
   "1-1-21":["1-1-20", 77, "The one within (the sun and the eye) (is the highest Lord), on account of his qualities being declared."],
   "1-1-22":["1-1-21", 81, "And there is another one (i.e. the Lord who is different from the individual souls animating the sun, &c.), on account of the declaration of distinction."],
   "1-1-23":["1-1-22", 81, "The âkâśa, i.e. ether (is Brahman) on account of characteristic marks (of the latter being mentioned)."],
   "1-1-24":["1-1-23", 84, "For the same reason breath (is Brahman)."],
   "1-1-25":["1-1-24", 87, "The ‘light’ (is Brahman), on account of the mention of feet (in a passage which is connected with the passage about the light)."],
   "1-1-26":["1-1-25", 93, "If it be objected that (Brahman is) not (denoted) on account of the metre being denoted; (we reply) not so, because thus (i.e. by means of the metre) the direction of the mind (on Brahman) is declared; for thus it is seen (in other passages also)."],
   "1-1-27":["1-1-26", 95, "And thus also (we must conclude, viz. that Brahman is the subject of the previous passage), because (thus only) the declaration as to the beings, &c. being the feet is possible."],
   "1-1-28":["1-1-27", 96, "The objection that (the Brahman of the former passage cannot be recognised in the latter) on account of the difference of designation, is not valid because in either (designation) there is nothing contrary (to the recognition)."],
   "1-1-29":["1-1-28", 97, "Prâṇa (breath) is Brahman, that being understood from a connected consideration (of the passages referring to prâṇa)."],
   "1-1-30":["1-1-29", 99, "If it be said that (Brahman is) not (denoted) on account of the speaker denoting himself; (we reply that this objection is not valid) because there is in that (chapter) a multitude of references to the interior Self."],
   "1-1-31":["1-1-30", 101, "The declaration (made by Indra about himself, viz. that he is one with Brahman) (is possible) through intuition vouched for by Scripture, as in the case of Vâmadeva."],
   "1-1-32":["1-1-31", 102, "If it be said (that Brahman is) not (meant), on account of characteristic marks of the individual soul and the chief vital air (being mentioned); we say no, on account of the threefoldness of devout meditation (which would result from your interpretation); on account of (the meaning advocated by us) being accepted (elsewhere); and on account of (characteristic marks of Brahman) being connected (with the passage under discussion)."],
   "1-3-1":["1-3-1", 154, "The abode of heaven, earth, and so on (is Brahman), on account of the term 'own,' i. e. Self."],
   "1-3-2":["1-3-2", 157, "And on account of its being designated as that to which the Released have to resort."],
   "1-3-4":["1-3-5", 159, "On account of the declaration of difference."],
   "1-3-5":["1-3-6", 159, "On account of the subject-matter."],
   "1-3-8":["1-3-9", 168, "And on account of the agreement of the attributes (mentioned in the text)."],
   "1-3-9":["1-3-10", 169, "The Imperishable (is Brahman) on account of (its) supporting (all things) up to ether."],
   "1-3-13":["1-3-14", 174, "The small (ether) (is Brahman) on account of the subsequent (arguments)."],
   "1-3-16":["1-3-17", 182, "And on account of the settled meaning."],
   "1-3-17":["1-3-18", 182, "If it be said that the other one (i.e. the individual soul) (is meant) on account of a reference to it (made in a complementary passage), (we say) no, on account of the impossibility."],
   "1-3-19":["1-3-20", 191, "And the reference (to the individual soul) has a different meaning."],
   "1-3-28":["1-3-29", 211, "And from this very reason there follows the eternity of the Veda."],
   "1-3-29":["1-3-30", 211, "And on account of the equality of names and forms there is no contradiction (to the eternity of the word of the Veda) in the renovation (of the world); as is seen from Sruti and Smriti."],
   "1-3-41":["1-3-40", 231, "The light (is Brahman), on account of that (Brahman) being seen (in the scriptural passage)."],
   "1-3-42":["1-3-41", 232, "The ether is (Brahman), as it is designated as something different, &c. (from name and form)."],
   "1-3-43":["1-3-42", 233, "And (on account of the designation) (of the highest Self) as different (from the individual soul) in the states of deep sleep and departing."],
   "1-3-44":["1-3-43", 236, "And on account of such words as Lord, &c."],
   "1-4-2":["1-4-2",241,"But the subtle (body is meant by the term avyakta) on account of its capability (of being so designated)."],
   "1-4-4":["1-4-4",[245,246],"And (the pradhâna cannot be meant) because there is no statement as to (the avyakta) being something to be cognised."],
   "1-4-6":["1-4-6",247,"And there is question and explanation relative to three things only (not to the pradhâna)."],
   "1-4-7":["1-4-7",252,"And (the case of the term avyakta) is like that of the term mahat."],
   "1-4-8":["1-4-8",[252,253],"(It cannot be maintained that ajâ means the pradhâna) because no special characteristic is stated; as in the case of the cup."],
   "1-4-9":["1-4-9",254,"But the (elements) beginning with light (are meant by the term ajâ); for some read so in their text."],
   "1-4-12":["1-4-12",260,"(The pañkajanâh are) the breath and so on, (as is seen) from the complementary passage."],
   "1-4-13":["1-4-13",262,"In the case of (the text of) some (the Kânvas) where food is not mentioned, (the number five is made full) by the light (mentioned in the preceding mantra)."],
   "1-4-17":["1-4-17",271,"If it be said that this is not so, on account of the inferential marks of the individual soul and the chief vital air; we reply that that has already been explained."],
   "1-4-18":["1-4-18",[272,273],"But Jaimini thinks that (the reference to the individual soul) has another purport, on account of the question and answer; and thus some also (read in their text)."],
   "1-4-20":["1-4-20",276,"(The circumstance of the soul being represented as the object of sight) indicates the fulfilment of the promissory statement; so Âsmarathya thinks."],
   "1-4-23":["1-4-23",283,"(Brahman is) the material cause also, on account of (this view) not being in conflict with the promissory statements and the illustrative instances."],
   "1-4-24":["1-4-24",286,"And on account of the statement of reflection (on the part of the Self)."],
   "1-4-28":["1-4-27",288,"And because Brahman is called the source."],
   "1-4-29":["1-4-28",288,"Hereby all (the doctrines concerning the origin of the world which are opposed to the Vedânta) are explained, are explained."],
   "2-1-1":["2-1-1",290,"If it be objected that (from the doctrine expounded hitherto) there would result the fault of there being no room for (certain) Smritis; we do not admit that objection, because (from the rejection of our doctrine) there would result the fault of want of room for other Smritis."],
   "2-1-3":["2-1-3",296,"Thereby the Yoga (Smriti) is refuted."],
   "2-1-5":["2-1-5",303,"But (there takes place) denotation of the superintending (deities), on account of the difference and the connexion."],
   "2-1-6":["2-1-6",305,"But it is seen."],
   "2-1-7":["2-1-7",309,"If (it is said that the effect is) non-existent (before its origination); we do not allow that because it is a mere negation (without an object)."],
   "2-1-8":["2-1-8",[309,310],"On account of such consequences at the time of reabsorption (the doctrine maintained hitherto) is objectionable."],
   "2-1-9":["2-1-9",310,"Not so; as there are parallel instances."],
   "2-1-10":["2-1-10",313,"And because the objections (raised by the Sâṅkhya against the Vedânta doctrine) apply to his view also."],
   "2-1-13":["2-1-12",317,"Thereby those (theories) also which are not accepted by competent persons are explained."],
   "2-1-16":["2-1-15",330,"And because only on the existence (of the cause) (the effect) is observed."],
   "2-1-17":["2-1-16",332,"And on account of that which is posterior (i.e. the effect) being that which is."],
   "2-1-19":["2-1-19",342,"And like a piece of cloth."],
   "2-1-20":["2-1-20",342,"And as in the case of the different vital airs."],
   "2-1-23":["2-1-23",345,"And because the case is analogous to that of stones, &c. (the objections raised) cannot be established."],
   "2-1-24":["2-1-24",346,"If you object on the ground of the observation of the employment (of instruments); (we say), No; because as milk (transforms itself, so Brahman does)."],
   "2-1-25":["2-1-25",347,"And (the case of Brahman is) like that of gods and other beings in ordinary experience."],
   "2-1-26":["2-1-26",349,"Either the consequence of the entire (Brahman undergoing change) has to be accepted, or else a violation of the texts declaring Brahman to be without parts."],
   "2-1-27":["2-1-27",350,"But (this is not so), on account of scriptural passages, and on account of (Brahman) resting on Scripture (only)."],
   "2-1-29":["2-1-29",353,"And because the objection (raised against our view) lies against his (the opponent's) view likewise."],
   "2-1-30":["2-1-30",354,"And (the highest divinity is) endowed with all (powers) because that is seen (from Scripture)."],
   "2-1-31":["2-1-31",355,"If it be said that (Brahman is devoid of powers) on account of the absence of organs; (we reply that) this has been explained (before)."],
   "2-1-33":["2-1-33",356,"But (Brahman's creative activity) is mere sport, such as we see in ordinary life."],
   "2-1-36":["2-1-37",361,"And because all the qualities (required in the cause of the world) are present (in Brahman)."],
   "2-2-6":["2-2-8",374,"And, again, (the pradhâna cannot be active) because the relation of principal (and subordinate matter) is impossible (between the three gunas)."],
   "2-2-7":["2-2-9",375,"And although another inference be made, (the objections remain in force) on account of the (pradhâna) being devoid of the power of intelligence."],
   "2-2-9":["2-2-10",376,"And moreover (the Sâṅkhya doctrine) is objectionable on account of its contradictions."],
   "2-2-12":["2-2-13",389,"And because in consequence of samavâya being admitted a regressus in infinitum results from parity of reasoning."],
   "2-2-13":["2-2-14",390,"And on account of the permanent existence (of activity or non-activity)."],
   "2-2-14":["2-2-15",391,"And on account of the atoms having colour, &c., the reverse (of the Vaiseshika tenet would take place); as thus it is observed."],
   "2-2-15":["2-2-16",393,"And as there are difficulties in both cases."],
   "2-2-16":["2-2-17",394,"And as the (atomic theory) is not accepted (by any authoritative persons) it is to be disregarded altogether."],
   "2-2-19":["2-2-20",407,"(Nor can there be a causal relation between Nescience, &c.), because on the origination of the subsequent (moment) the preceding one ceases to be."],
   "2-2-20":["2-2-21",409,"On the supposition of there being no (cause; while yet the effect takes place), there results contradiction of the admitted principle; otherwise simultaneousness (of cause and effect)."],
   "2-2-21":["2-2-22",410,"Cessation dependent on a sublative act of the mind, and cessation not so dependent cannot be established, there being no (complete) interruption."],
   "2-2-22":["2-2-23",411,"And on account of the objections presenting themselves in either case."],
   "2-2-24":["2-2-25",413,"And on account of remembrance."],
   "2-2-25":["2-2-26",415,"(Entity) does not spring from non-entity on account of that not being observed."],
   "2-2-26":["2-2-27",417,"And thus (on that doctrine) there would be an accomplishment (of ends) in the case of non-active people also."],
   "2-2-27":["2-2-28",418,"The non-existence (of external things) cannot be maintained, on account of (our) consciousness (of them)."],
   "2-2-28":["2-2-29",424,"And on account of their difference of nature (the ideas of the waking state) are not like those of a dream."],
   "2-2-30":["2-2-32",427,"And on account of its general deficiency in probability."],
   "2-2-33":["2-2-35",432,"Nor is non-contradiction to be derived from the succession (of parts acceding to and departing from the soul), on account of the change, &c. (of the soul)."],
   "2-2-34":["2-2-36",433,"And on account of the permanency of the final (size of the soul) and the resulting permanency of the two (preceding sizes) there is no difference (of size, at any time)."],
   "2-2-38":["2-2-41",438,"And (there would follow from that doctrine) either finite duration or absence of omniscience (on the Lord's part)."],
   "2-2-40":["2-2-43",441,"And (it is) not (observed that) the instrument is produced from the agent."],
   "2-2-42":["2-2-45",442,"And on account of contradictions."],
   "2-3-4":["2-3-5",7,"The one (word ‘sprang’) may be (taken in its secondary as well as in its primary sense), like the word ‘Brahman.’"],
   "2-3-7":["2-3-7",13,"But wherever there are effects, there is division; as in ordinary life."],
   "2-3-8":["2-3-8",18,"Hereby air (also) is explained."],
   "2-3-9":["2-3-9",19,"But there is no origin of that which is (i.e. of Brahman), on account of the impossibility (of such an origin)."],
   "2-3-10":["2-3-10",20,"Fire (is produced) thence (i.e. from air); for thus (the text) declares."],
   "2-3-15":["2-3-14",25,"The order (in which the elements are retracted into Brahman) is the reverse of that (i.e. the order in which they are created); this is proved (by its agreement with observation)."],
   "2-3-18":["2-3-17",29,"The (living) Self is not (produced) as there is no scriptural statement, and as it is eternal according to them (i.e. scriptural passages)."],
   "2-3-19":["2-3-18",33,"For this very reason (the individual soul is) intelligent."],
   "2-3-24":["2-3-23",38,"There is no contradiction, as in the case of sandal-ointment."],
   "2-3-25":["2-3-24",38,"If it be said (that the two cases are not parallel), on account of the specialisation of abode (present in the case of the sandal-ointment, absent in the case of the soul); we deny that, on account of the acknowledgment (by scripture, of a special place of the soul), viz. within the heart."],
   "2-3-26":["2-3-25",39,"Or on account of (its) quality (viz. intelligence), as in cases of ordinary experience."],
   "2-3-31":["2-3-31",47,"On account of the appropriateness of the manifestation of that (connexion) which exists (potentially); like virile power."],
   "2-3-32":["2-3-32",48,"Otherwise (if no manas existed) there would result either constant perception or constant non-perception, or else a limitation of either of the two (i.e. of the soul or of the senses)."],
   "2-3-33":["2-3-33",49,"(The soul is) an agent, on account of scripture having a purport (thereby)."],
   "2-3-35":["2-3-36",50,"(The soul is an agent) also because it is designated as such with regard to actions; if it were not such, there would be a change of designation."],
   "2-3-36":["2-3-37",51,"The absence of restriction is as in the case of perception."],
   "2-3-37":["2-3-38",51,"On account of the reversal of power."],
   "2-3-38":["2-3-39",52,"And on account of the impossibility of meditation (samâdhi)."],
   "2-3-39":["2-3-40",52,"And as the carpenter, in double fashion."],
   "2-3-43":["2-3-44",62,"And on account of the mantra."],
   "2-3-44":["2-3-45",63,"Moreover it is so stated in Smriti."],
   "2-3-46":["2-3-47",65,"And the Smritis state (that)."],
   "2-3-47":["2-3-48",66,"(The possibility of) injunctions and prohibitions (results) from the connexion (of the Self) with bodies; as in the case of light and so on."],
   "2-3-48":["2-3-49",68,"And on account of the non-extension (of the individual soul), there is no confusion (of the results of actions)."],
   "2-3-50":["2-3-51",70,"On account of the unseen principle being non-limitative."],
   "2-3-51":["2-3-52",71,"And this is also the case in resolutions, &c."],
   "2-4-1":["2-4-1",74,"Thus the vital airs."],
   "2-4-3":["2-4-4",78,"Because speech is preceded by that (viz. fire and the other elements)."],
   "2-4-5":["2-4-6",80,"But (there are also, in addition to the seven prâṇas mentioned,) the hands and so on. This being a settled matter, therefore (we must) not (conclude) thus (viz. that there are seven prâṇas only)."],
   "2-4-6":["2-4-7",84,"And (they are) minute."],
   "2-4-7":["2-4-8",84,"And the best (i.e. the chief vital air)."],
   "2-4-8":["2-4-9",85,"(The chief prâṇa is) neither air nor function, on account of its being mentioned separately."],
   "2-4-10":["2-4-11",88,"And on account of (its) not being an instrument the objection is not (valid); for thus (scripture) declares."],
   "2-4-11":["2-4-12",89,"It is designated as having five functions like mind."],
   "2-4-12":["2-4-13",90,"And it is minute."],
   "2-4-14":["2-4-16",93,"And on account of the permanence of this (viz. the embodied soul)."],
   "2-4-15":["2-4-17",93,"They (the prâṇas) are senses, on account of being so designated, with the exception of the best (the mukhya prâṇa)."],
   "2-4-17":["2-4-20",96,"But the fashioning of names and forms belongs to him who renders tripartite, on account of the teaching (of scripture)."],
   "2-4-18":["2-4-21",99,"The flesh, &c., originates from earth, according to the scriptural statement; and (so also) in the case of the two other (elements)."],
   "3-1-1":["3-1-1", 101, "In obtaining a different (body) (the soul) goes enveloped (by subtle parts of the elements), (as appears from) question and explanation."],
   "3-1-2":["3-1-2", 104, "But on account of (water) consisting of three (elements) (the soul is enveloped not by water merely; the latter alone is, however, mentioned) on account of preponderance."],
   "3-1-3":["3-1-3", 105, "And on account of the going of the prâṇas."],
   "3-1-4":["3-1-4", 105, "If it be said (that the prâṇas do not go) on account of the scriptural statement as to entering into Agni, &c., we deny this on account of the metaphorical nature (of those statements)."],
   "3-1-6":["3-1-6", 108, "(Should it be said that the souls are not enveloped by water) on account of this not being stated by scripture, we refute the objection on the ground of those who perform ishṭis, &c., being understood."],
   "3-1-10":["3-1-10", 120, "If it be said that purposelessness (of conduct would result therefrom), we deny this on account of the dependence (of work) on that (conduct)."],
   "3-1-11":["3-1-11", 121, "But (karaṇa means) nothing but good and evil works; thus Bâdari opines."],
   "3-1-14":["3-1-14", 123, "The Smritis also declare this."],
   "3-1-15":["3-1-15", 123, "Moreover there are seven (hells)."],
   "3-1-16":["3-1-16", 123, "On account of his activity there also no contradiction exists."],
   "3-1-17":["3-1-17", 123, "But on (the two roads) of knowledge and works, those two being under discussion."],
   "3-1-18":["3-1-18", 125, "Not in (the case of) the third place, as it is thus perceived."],
   "3-1-22":["3-1-22", [126, 127], "(On the part of the soul's descending from the moon) there is entering into similarity of being (with ether and so on); as this (only) is possible."],
   "3-1-23":["3-1-23", 128, "(The soul passes through the stages of its descent) in a not very long time; on account of the special statement."],
   "3-1-26":["3-1-26", 131, "After that (there takes place) conjunction (of the soul) with him who performs the act of generation."],
   "3-1-27":["3-1-27", 132, "From the yoni a (new) body (springs)."],
   "3-2-3":["3-2-3", 134, "But it (viz. the dream world) is mere illusion (mâyâ), on account of its nature not manifesting itself with the totality (of the attributes of reality)."],
   "3-2-8":["3-2-8", 146, "Hence the awaking from that (viz. Brahman)."],
   "3-2-9":["3-2-9", 147, "But the same (soul returns from Brahman); on account of work, remembrance, text, and precept."],
   "3-2-11":["3-2-11", 152, "Not on account of (difference of) place also twofold characteristics can belong to the highest; for everywhere (scripture teaches it to be without any difference)."],
   "3-2-12":["3-2-12", [153,154], "If it be objected that it is not so, on account of the difference (taught by the Veda); we reply that it is not so on account of the declaration of (Brahman) being not such, with reference to each (declaration of difference)."],
   "3-2-13":["3-2-13", 154, "Some also (teach) thus."],
   "3-2-14":["3-2-14", 155, "For (Brahman) is merely devoid of form, on account of this being the main purport of scripture."],
   "3-2-16":["3-2-16", 156, "And (scripture) declares (Brahman) to consist of that (i.e. intelligence)."],
   "3-2-17":["3-2-17", 157, "(This scripture) also shows, and it is likewise stated in Smriti."],
   "3-2-18":["3-2-18", 157, "For this very reason (there are applied to Brahman) comparisons such as that of the images of the sun and the like."],
   "3-2-21":["3-2-22", [166,167], "For (the clause ‘Not so, not so’) denies (of Brahman) the suchness which forms the topic of discussion; and (the text) enounces something more than that."],
   "3-2-22":["3-2-23", 171, "That (Brahman) is unevolved; for (thus scripture) says."],
   "3-2-23":["3-2-24", 171, "And in the state of perfect conciliation also (the Yogins apprehend the highest Brahman), according to Sruti and Smriti."],
   "3-2-25":["3-2-26", 173, "Hence (the soul enters into unity) with the infinite (i.e. the highest Self); for this scripture indicates."],
   "3-2-29":["3-2-30", 174, "And on account of the denial."],
   "3-2-31":["3-2-32", 176, "But (Brahman is called a bank &c.) on account of (a certain) equality."],
   "3-2-32":["3-2-33", 177, "(The statement as to Brahman having size) subserves the purpose of the mind; in the manner of the four feet (quarters)."],
   "3-2-33":["3-2-34", 178, "(The statements concerning connexion and difference) are due to difference of place; in the manner of light and so on."],
   "3-2-34":["3-2-35", 179, "And because (only such a connexion) is possible."],
   "3-2-35":["3-2-36", 179, "(The same thing follows) from the express denial of other (existences)."],
   "3-2-36":["3-2-37", 180, "Thereby the omnipresence (of Brahman is established), in accordance with the statements about (Brahman’s) extent."],
   "3-2-37":["3-2-38", 180, "From him (i.e. the Lord, there comes) the fruit (of works); for (that only) is possible."],
   "3-2-38":["3-2-39", 181, "And because it is declared by scripture."],
   "3-2-40":["3-2-41", 182, "Bâdarâyana, however, thinks the former (i. e. the Lord, to be the cause of the fruits of action), since he is designated as the cause (of the actions themselves)."],
  };
  const pid=suffix=>'brahma-sutra-'+suffix;
  assert.deepEqual(Object.keys(brahmaPack.translations),[...brahmaSelected.map(n=>'1-2-'+n),...brahmaNew].map(pid));
  assert.deepEqual(Object.keys(brahmaPack.heldPassages),[...brahmaHeld.map(n=>pid('1-2-'+n)),pid('1-1-9'),...[3,6,7,10,11,12,14,15,18,20,21,22,23,24,25,26,27,30,...Array.from({length:10},(_,i)=>i+31)].map(n=>pid('1-3-'+n)),...[1,3,5,10,11,14,15,16,19,21,22,25,26,27].map(n=>pid('1-4-'+n)),...[2,4,11,12,14,15,18,21,22,28,32,34,35].map(n=>pid("2-1-"+n)),...[1,2,3,4,5,8,10,11,17,18,23,29,31,32,35,36,37,39,41].map(n=>pid("2-2-"+n)),...[1,2,3,5,6,11,12,13,14,16,17,20,21,22,23,27,28,29,30,34,40,41,42,45,49,52].map(n=>pid("2-3-"+n)),...[2,4,9,13,16,19].map(n=>pid("2-4-"+n)),...[5,7,8,9,12,13,19,20,21,24,25].map(n=>pid("3-1-"+n)),...[1,2,4,5,6,7,10,15,19,20].map(n=>pid("3-2-"+n)),...[24,26,27,28,30,39].map(n=>pid("3-2-"+n))]);
  assert.equal(new Set(Object.values(brahmaPack.translations).map(u=>u.historicalPassageId)).size,197);
  const part2ReviewId="thibaut-1896-part-ii-2-3";
  const part2FourthReviewId="thibaut-1896-part-ii-2-4";
  const part2ThirdAdhyayaId="thibaut-1896-part-ii-3-1";
  const part2RestId="thibaut-1896-part-ii-3-1-rest";
  const part2SecondPadaId="thibaut-1896-part-ii-3-2-first";
  const part2SecondPadaRestId="thibaut-1896-part-ii-3-2-rest";
  const part2Evidence="https://archive.org/download/in.ernet.dli.2015.22559/2015.22559.The-Vedanta-sutras--Part-2.pdf";
  const part2Cohort=brahmaPack.reviewCohorts[part2ReviewId];
  assert.deepEqual(Object.keys(brahmaPack.reviewCohorts),[part2ReviewId,part2FourthReviewId,part2ThirdAdhyayaId,part2RestId,part2SecondPadaId,part2SecondPadaRestId]);
  assert.equal(brahmaPack.reviewCohorts[part2ThirdAdhyayaId].edition.year,1896);
  assert.equal(brahmaPack.reviewCohorts[part2ThirdAdhyayaId].edition.sourcePDFSha256,part2Cohort.edition.sourcePDFSha256);
  assert.equal(brahmaPack.reviewCohorts[part2ThirdAdhyayaId].review.evidence,part2Evidence);
  assert.equal(Object.values(brahmaPack.translations).filter(u=>u.reviewId===part2ThirdAdhyayaId).length,9);
  assert.equal(brahmaPack.reviewCohorts[part2RestId].edition.year,1896);
  assert.equal(brahmaPack.reviewCohorts[part2RestId].edition.sourcePDFSha256,part2Cohort.edition.sourcePDFSha256);
  assert.equal(brahmaPack.reviewCohorts[part2RestId].review.evidence,part2Evidence);
  assert.equal(Object.values(brahmaPack.translations).filter(u=>u.reviewId===part2RestId).length,7);
  assert.equal(brahmaPack.reviewCohorts[part2SecondPadaId].edition.year,1896);
  assert.equal(brahmaPack.reviewCohorts[part2SecondPadaId].edition.sourcePDFSha256,part2Cohort.edition.sourcePDFSha256);
  assert.equal(brahmaPack.reviewCohorts[part2SecondPadaId].review.evidence,part2Evidence);
  assert.equal(Object.values(brahmaPack.translations).filter(u=>u.reviewId===part2SecondPadaId).length,10);
  assert.equal(brahmaPack.reviewCohorts[part2SecondPadaRestId].edition.year,1896);
  assert.equal(brahmaPack.reviewCohorts[part2SecondPadaRestId].edition.sourcePDFSha256,part2Cohort.edition.sourcePDFSha256);
  assert.equal(brahmaPack.reviewCohorts[part2SecondPadaRestId].review.evidence,part2Evidence);
  assert.equal(Object.values(brahmaPack.translations).filter(u=>u.reviewId===part2SecondPadaRestId).length,14);
  assert.equal(brahmaPack.reviewCohorts[part2FourthReviewId].edition.year,1896);
  assert.equal(brahmaPack.reviewCohorts[part2FourthReviewId].edition.sourcePDFSha256,part2Cohort.edition.sourcePDFSha256);
  assert.equal(brahmaPack.reviewCohorts[part2FourthReviewId].review.evidence,part2Evidence);
  assert.equal(Object.values(brahmaPack.translations).filter(u=>u.reviewId===part2FourthReviewId).length,13);
  assert.equal(part2Cohort.edition.year,1896);
  assert.equal(part2Cohort.edition.sourcePDFSha256,"31b1cb13bac9de89f18845a574428c1a8847c4fccf27c6a0b483ef56b93223b5");
  assert.equal(part2Cohort.review.evidence,part2Evidence);
  assert.equal(brahmaPack.edition.year,1890);
  assert.equal(brahmaPack.review.evidence,"https://archive.org/download/india.history.resource.90109/90109.pdf");
  assert.equal(Object.values(brahmaPack.translations).filter(u=>u.reviewId===part2ReviewId).length,26);
  assert.equal(Object.values(brahmaPack.translations).filter(u=>!Object.hasOwn(u,'reviewId')).length,118);
  for(const printNumber of [31,38]) assert(!Object.values(brahmaPack.translations).some(u=>u.historicalPassageId===`brahma-sutra-thibaut-1890-2-2-${printNumber}`));
  assert(brahmaPack.translations[pid("2-2-20")].text.includes("cause; while"));
  assert(brahmaPack.heldPassages[pid("2-2-1")].includes("independently numbered printed headings 1 and 2"));
  assert(brahmaPack.heldPassages[pid("2-2-8")].includes("different antecedent"));
  assert.equal(brahmaPack.translations[pid("2-2-15")].sourceSha256,brahmaPack.translations[pid("2-2-22")].sourceSha256);
  assert.notEqual(brahmaPack.translations[pid("2-2-15")].text,brahmaPack.translations[pid("2-2-22")].text);
  for(const [suffix,[historical,page,heading]] of Object.entries(exactNew)){
   const u=brahmaPack.translations[pid(suffix)];
   assert.equal(u.text,heading);
   const part2=(suffix.startsWith('2-3-')||suffix.startsWith('2-4-')||suffix.startsWith('3-1-')||suffix.startsWith('3-2-')), year=part2?1896:1890, offset=part2?11:130;
   assert.equal(u.historicalPassageId,`brahma-sutra-thibaut-${year}-`+historical);
   if(part2) assert.equal(u.reviewId,suffix.startsWith("3-2-")?(Number(suffix.split("-").at(-1))>=21?part2SecondPadaRestId:part2SecondPadaId):suffix.startsWith("3-1-")?(Number(suffix.split("-").at(-1))>=16?part2RestId:part2ThirdAdhyayaId):suffix.startsWith("2-4-")?part2FourthReviewId:part2ReviewId); else assert(!Object.hasOwn(u,'reviewId'));
   const pages=Array.isArray(page)?page:[page];
   assert.deepEqual(u.printedPages,pages);
   assert.deepEqual(u.sourceLeaves,pages.map(p=>p+offset));
   assert.equal(u.sourceURL,(part2?part2Evidence:brahmaPack.edition.sourceURL)+'#page='+(pages[0]+offset));
   assert(u.editionNote.includes(suffix.replaceAll('-','.')));
   assert(u.editionNote.includes(historical.replaceAll('-','.')));
  }
  assert(brahmaPack.translations[pid('1-3-28')].editionNote.includes("unparenthesized referent 'of the Veda' is supplied"));
  assert(brahmaPack.translations[pid('1-3-29')].editionNote.includes('historical parentheses identify the contextual referents'));
  assert(brahmaPack.heldPassages[pid('1-3-34')].includes('single printed 1.3.35'));
  assert(brahmaPack.heldPassages[pid('1-3-35')].includes('single printed 1.3.35'));
  assert(brahmaPack.heldPassages[pid('1-3-38')].includes('single printed 1.3.38'));
  assert(brahmaPack.heldPassages[pid('1-3-39')].includes('single printed 1.3.38'));
  for(const [route,selected,held] of [
   ['chapter-2/',[...brahmaSelected,17,24].map(n=>'1-2-'+n),[...brahmaHeld,18,19,20,21,22,23,25].map(n=>'1-2-'+n)],
   ['chapter-1/',[1,2,3,4,5,6,7,8,10,11,12,...Array.from({length:13},(_,i)=>i+13)].map(n=>'1-1-'+n),['1-1-9']],
   ['chapter-1/part-2/',Array.from({length:7},(_,i)=>'1-1-'+(i+26)),[]],
   ['chapter-2/part-2/',['1-2-30','1-2-31'],[26,27,28,29,32,33].map(n=>'1-2-'+n)],
   ['chapter-3/',[1,2,4,5,8,9,13,16,17,19].map(n=>'1-3-'+n),[3,6,7,10,11,12,14,15,18,20,21,22,23,24,25].map(n=>'1-3-'+n)],
   ['chapter-3/part-2/',['1-3-28','1-3-29','1-3-41','1-3-42','1-3-43','1-3-44'],[26,27,30,...Array.from({length:10},(_,i)=>i+31)].map(n=>'1-3-'+n)],
   ['chapter-4/',[2,4,6,7,8,9,12,13,17,18,20,23,24].map(n=>'1-4-'+n),[1,3,5,10,11,14,15,16,19,21,22,25].map(n=>'1-4-'+n)],
   ['chapter-4/part-2/',['1-4-28','1-4-29'],['1-4-26','1-4-27']],
   ['chapter-5/',[1,3,5,6,7,8,9,10,13,16,17,19,20,23,24,25].map(n=>'2-1-'+n),[2,4,11,12,14,15,18,21,22].map(n=>'2-1-'+n)],
   ['chapter-5/part-2/',[26,27,29,30,31,33,36].map(n=>'2-1-'+n),[28,32,34,35].map(n=>'2-1-'+n)],
   ['chapter-6/',[6,7,9,12,13,14,15,16,19,20,21,22,24,25].map(n=>'2-2-'+n),[1,2,3,4,5,8,10,11,17,18,23].map(n=>'2-2-'+n)],
   ['chapter-6/part-2/',[26,27,28,30,33,34,38,40,42].map(n=>'2-2-'+n),[29,31,32,35,36,37,39,41].map(n=>'2-2-'+n)],
   ['chapter-7/',[4,7,8,9,10,15,18,19,24,25].map(n=>'2-3-'+n),[1,2,3,5,6,11,12,13,14,16,17,20,21,22,23].map(n=>'2-3-'+n)],
   ['chapter-7/part-2/',[26,31,32,33,35,36,37,38,39,43,44,46,47,48,50].map(n=>'2-3-'+n),[27,28,29,30,34,40,41,42,45,49].map(n=>'2-3-'+n)],
   ['chapter-7/part-3/',[51].map(n=>'2-3-'+n),[52].map(n=>'2-3-'+n)],
   ['chapter-8/',[1,3,5,6,7,8,10,11,12,14,15,17,18].map(n=>'2-4-'+n),[2,4,9,13,16,19].map(n=>'2-4-'+n)],
   ['chapter-9/',[1,2,3,4,6,10,11,14,15,16,17,18,22,23].map(n=>'3-1-'+n),[5,7,8,9,12,13,19,20,21,24,25].map(n=>'3-1-'+n)],
   ['chapter-9/part-2/',[26,27].map(n=>'3-1-'+n),[]],
   ['chapter-10/',[3,8,9,11,12,13,14,16,17,18,21,22,23,25].map(n=>'3-2-'+n),[1,2,4,5,6,7,10,15,19,20,24].map(n=>'3-2-'+n)],
    ['chapter-10/part-2/',[29,31,32,33,34,35,36,37,38,40].map(n=>'3-2-'+n),[26,27,28,30,39].map(n=>'3-2-'+n)]
  ]){
   await p.goto(base+'reader/brahma-sutra/'+route+'#'+pid(selected[0]));
   const brahmaSelector=p.locator('[data-reader-parallel]');
   await brahmaSelector.selectOption('original');
   await p.waitForFunction(()=>!Array.from(document.querySelectorAll('[data-reader-translation]')).some(el=>!el.hidden));
   const originals=new Map();
   for(const suffix of selected){
    const a=p.locator('#'+pid(suffix)), unit=brahmaPack.translations[pid(suffix)];
    assert.equal(await a.getAttribute('data-reader-source-sha256'),unit.sourceSha256);
    originals.set(suffix,await a.locator('.hdc-verse').allTextContents());
   }
   await brahmaSelector.selectOption('en');
   await p.locator('#'+pid(selected[0])+' [data-reader-translation]').waitFor({state:'visible'});
   assert.equal(await p.locator('[data-reader-translation]:visible').count(),selected.length);
   for(const suffix of selected){
    const a=p.locator('#'+pid(suffix)), unit=brahmaPack.translations[pid(suffix)];
    assert.deepEqual(await a.locator('.hdc-verse').allTextContents(),originals.get(suffix));
    assert.equal(await a.locator('[data-reader-translation-text]').textContent(),unit.text);
    const credit=a.locator('[data-reader-translation-context]');
    const part2=(suffix.startsWith('2-3-')||suffix.startsWith('2-4-')||suffix.startsWith('3-1-')||suffix.startsWith('3-2-')), year=part2?1896:1890;
    const creditText=await credit.textContent();
    assert(creditText.includes(`George Thibaut, ${year} · historical English translation`));
    assert(!creditText.includes(`George Thibaut, ${part2?1890:1896}`));
    assert.match(creditText,/Edition note:/);
    assert(creditText.includes(unit.editionNote));
    assert.equal(await credit.getByRole('link',{name:'Source and edition notes'}).getAttribute('href'),part2?part2Evidence:brahmaPack.review.evidence);
   }
   for(const suffix of held){
    const article=p.locator('#'+pid(suffix));
    assert.equal(await article.count(),1);
    assert.equal(await article.locator('[data-reader-translation]').isVisible(),false);
   }
   await brahmaSelector.selectOption('original');
   await p.locator('#'+pid(selected[0])+' [data-reader-translation]').waitFor({state:'hidden'});
   assert.equal(await p.locator('[data-reader-translation]:visible').count(),0);
   if(route==='chapter-1/'){assert.equal(await p.locator('#brahma-sutra-1-1-9').count(),1);assert.equal(await p.locator('#brahma-sutra-1-1-10').count(),1);}
   if(route==='chapter-2/'){
    assert.equal(await p.locator('#brahma-sutra-1-2-16').count(),1);
    assert.equal(await p.locator('#brahma-sutra-1-2-17').count(),1);
   }
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }
  // Every continuation ID is now either reviewed or explicitly held; held IDs remain original-only.
  await p.goto(base+'reader/brahma-sutra/chapter-10/part-2/#'+pid('3-2-29'));
  await p.locator('[data-reader-parallel]').selectOption('en');
  await p.locator('#'+pid('3-2-29')+' [data-reader-translation]').waitFor({state:'visible'});
  assert.equal(await p.locator('[data-reader-translation]:visible').count(),10);
  for(const n of [26,27,28,30,39]){
   const key=pid('3-2-'+n), article=p.locator('#'+key);
   assert.equal(await article.count(),1);
   assert(await article.locator('.hdc-verse').first().isVisible());
   assert.equal(await article.locator('[data-reader-translation]').isVisible(),false);
   assert.equal(await article.locator('[data-reader-translation-text]').textContent(),'');
   assert.equal(await article.locator('[data-reader-translation-text]').getAttribute('lang'),null);
   assert(!Object.hasOwn(brahmaPack.translations,key)&&Object.hasOwn(brahmaPack.heldPassages,key));
  }
  for(const [n,print] of [[4,5],[5,6],[6,4]]) assert(brahmaPack.heldPassages[pid('3-2-'+n)].includes('print 3.2.'+print+','));
  assert(brahmaPack.heldPassages[pid('3-2-20')].includes('print 3.2.20 and 3.2.21'));
  await p.locator('[data-reader-parallel]').selectOption('original');
  for(const n of [26,27]) assert(brahmaPack.heldPassages[pid('1-4-'+n)].includes('single printed 1.4.26'));
  for(const n of [11,12]) assert(brahmaPack.heldPassages[pid('2-1-'+n)].includes('single printed 2.1.11'));
  assert(brahmaPack.heldPassages[pid('2-1-18')].includes('two independently numbered printed headings 2.1.17'));
  assert(brahmaPack.heldPassages[pid('2-1-35')].includes('separately numbered independent headings'));
  assert.equal(brahmaPack.translations[pid('2-1-10')].sourceSha256,brahmaPack.translations[pid('2-1-29')].sourceSha256);
  assert.notEqual(brahmaPack.translations[pid('2-1-10')].text,brahmaPack.translations[pid('2-1-29')].text);
  console.log('PASS '+width+'px actual Brahma Sutra: 197 headings across twenty translated routes, distinct 1890/1896 source attribution, original holds and numbering intact');
  assert.deepEqual(errors,[]);
  await context.close();
  console.log('PASS '+width+'px actual Gita 2.47: original only default, exact English, partial coverage, attribution/privacy, original restoration and review route');
 }
 const nojs=await browser.newPage({javaScriptEnabled:false,viewport:{width:320,height:800}});
 await nojs.goto(verseURL);
 assert(await nojs.locator('#gita-2-47 p.hdc-verse').isVisible());
 assert.equal(await nojs.locator('[data-reader-parallel]').isVisible(),false);
 assert.equal(await nojs.locator('#gita-2-47 [data-reader-translation]').isVisible(),false);
 await nojs.close();
 // All newly approved 1896 headings and representative unchanged 1890 credit
 // must also work in the actual no-JS fallback at all three browser widths.
 for(const width of [320,390,1440]){
  const p=await browser.newPage({javaScriptEnabled:false,viewport:{width,height:800}});
  const pack=await(await p.request.get(base+'assets/reader-translations/brahma-sutra/en.json')).json();
  const cohort=pack.reviewCohorts["thibaut-1896-part-ii-2-3"];
  for(const [route,selected,held] of [
   ['chapter-1/',['1-1-1'],['1-1-9']],
   ['chapter-7/',[4,7,8,9,10,15,18,19,24,25].map(n=>'2-3-'+n),[1,2,3,5,6,11,12,13,14,16,17,20,21,22,23].map(n=>'2-3-'+n)],
   ['chapter-7/part-2/',[26,31,32,33,35,36,37,38,39,43,44,46,47,48,50].map(n=>'2-3-'+n),[27,28,29,30,34,40,41,42,45,49].map(n=>'2-3-'+n)],
   ['chapter-7/part-3/',[51].map(n=>'2-3-'+n),[52].map(n=>'2-3-'+n)],
   ['chapter-8/',[1,3,5,6,7,8,10,11,12,14,15,17,18].map(n=>'2-4-'+n),[2,4,9,13,16,19].map(n=>'2-4-'+n)],
   ['chapter-9/',[1,2,3,4,6,10,11,14,15,16,17,18,22,23].map(n=>'3-1-'+n),[5,7,8,9,12,13,19,20,21,24,25].map(n=>'3-1-'+n)],
   ['chapter-9/part-2/',[26,27].map(n=>'3-1-'+n),[]],
   ['chapter-10/',[3,8,9,11,12,13,14,16,17,18,21,22,23,25].map(n=>'3-2-'+n),[1,2,4,5,6,7,10,15,19,20,24].map(n=>'3-2-'+n)],
    ['chapter-10/part-2/',[29,31,32,33,34,35,36,37,38,40].map(n=>'3-2-'+n),[26,27,28,30,39].map(n=>'3-2-'+n)]
  ]){
   await p.goto(base+'reader/brahma-sutra/'+route+'#brahma-sutra-'+selected[0]);
   assert.equal(await p.locator('[data-reader-parallel]').isVisible(),false);
   for(const suffix of selected){
    const pid='brahma-sutra-'+suffix, article=p.locator('#'+pid), unit=pack.translations[pid];
    assert(await article.locator('.hdc-verse').first().isVisible());
    assert.equal(await article.locator('[data-reader-translation]').isVisible(),false);
    const fallback=p.locator('#'+pid+' + noscript details');
    assert.equal(await fallback.count(),1);
    await fallback.locator('summary').click();
    assert.equal(await fallback.locator('p').first().textContent(),unit.text);
    const historical=await fallback.textContent(), part2=(suffix.startsWith('2-3-')||suffix.startsWith('2-4-')||suffix.startsWith('3-1-')||suffix.startsWith('3-2-'));
    assert(historical.includes(`George Thibaut, ${part2?1896:1890} · historical English translation`));
    assert(!historical.includes(`George Thibaut, ${part2?1890:1896}`));
    assert(historical.includes(unit.editionNote));
    assert.equal(await fallback.getByRole('link',{name:'Source and edition notes'}).getAttribute('href'),part2?cohort.review.evidence:pack.review.evidence);
   }
   for(const suffix of held){
    const pid='brahma-sutra-'+suffix;
    assert.equal(await p.locator('#'+pid).count(),1);
    assert.equal(await p.locator('#'+pid+' [data-reader-translation]').isVisible(),false);
    assert.equal(await p.locator('#'+pid+' + noscript details').count(),0);
   }
  }
  await p.close();
  console.log('PASS '+width+'px no-JS Brahma: exact Part II headings, distinct Part I source and original-only holds');
 }
 console.log('PASS no-JS canonical original and hidden interactive controls');
}finally{await browser.close();server.close()}
