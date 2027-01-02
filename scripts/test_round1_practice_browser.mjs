import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createReadStream, statSync, readFileSync} from 'node:fs';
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
try{
 await checkUnifiedGallery();
 await checkGalleryReturn();
 await checkGalleryHistory();
 await checkGalleryHeadingRace();
 await checkGalleryDocumentHistory();
 for(const width of [320,390,1440]){
  const c=await browser.newContext({viewport:{width,height:880},serviceWorkers:'block',reducedMotion:'reduce'});
  await c.route('**/*', r=>r.request().url().startsWith(base)?r.continue():r.abort());
  const p=await c.newPage();
  const category1='categories/01-deities-sub-deities-and-divine-forms/';
  assert.equal((await p.goto(base+category1)).status(),200);
  await p.locator('[data-deity-browser=category]').waitFor({state:'visible'});
  const durgaTile=p.locator('section.abp-group').filter({has:p.locator('img[src$="/deity-gallery/durga-640.webp"]')});
  const ganeshaTile=p.locator('section.abp-group').filter({has:p.locator('img[src$="/deity-gallery/ganesha-640.webp"]')});
  assert.equal(await durgaTile.count(),1);
  assert.equal(await ganeshaTile.count(),1);
  const durgaSummary=durgaTile.locator('summary'),durgaRoute=durgaTile.locator('a.abp-group__bar');
  assert(!await durgaRoute.isVisible(),'native details closed before explicit expansion');
  await durgaSummary.press('Enter');
  assert(await durgaRoute.isVisible(),'keyboard expansion exposes the same existing group route');
  await durgaRoute.click();
  await p.waitForURL(base+category1+'durga/');
  assert.match(await p.locator('.abp-sacred-intro .abp-deity-portrait').getAttribute('src'),/\/deity-gallery\/durga-640\.webp$/);
  const durgaGallery=p.getByRole('link',{name:'View Durga artwork gallery',exact:true});
  assert((await durgaGallery.boundingBox()).height>=44||width===1440);
  await durgaGallery.click();
  await p.waitForURL(base+'tools/art-gallery/durga/');
  const durgaFigures=p.locator('figure.dhc-art-view');
  assert.equal(await durgaFigures.count(),2);
  assert.match(await durgaFigures.first().locator('img').getAttribute('src'),/\/deities\/durga-1254\.webp$/);
  const jump=p.getByRole('link',{name:'Jump to the additional artwork',exact:true});
  assert((await jump.boundingBox()).height>=44||width===1440);
  await jump.focus();
  assert(await jump.evaluate(el=>document.activeElement===el));
  await jump.press('Enter');
  await p.waitForURL(base+'tools/art-gallery/durga/#additional-gallery-artwork');
  const additional=p.locator('#additional-gallery-artwork img');
  assert.match(await additional.getAttribute('src'),/\/deity-gallery\/durga-640\.webp$/);
  await p.waitForFunction(()=>document.querySelector('#additional-gallery-artwork img')?.naturalWidth>0);
  const inspect=p.getByRole('combobox',{name:'Artwork to inspect',exact:true});
  const zoom=p.getByRole('combobox',{name:'Artwork zoom',exact:true});
  const zoomImage=p.locator('[data-art-image]');
  const stage=p.getByRole('region',{name:'Pannable artwork',exact:true});
  assert.equal(await inspect.inputValue(),'original');
  assert.equal(await p.getByRole('link',{name:/Open full-size original artwork/}).count(),1);
  assert.equal(await p.getByRole('link',{name:'Open full-size artwork of Durga',exact:true}).count(),1);
  for(const [mode,path] of [['additional','deity-gallery'],['original','deities']]){
   await inspect.selectOption(mode);
   await p.waitForFunction(expected=>document.querySelector('[data-art-image]')?.getAttribute('src')?.includes(expected),'/'+path+'/durga-1254.webp');
   // Initial entry stays lazy; explicitly selecting an edition must load it now.
   assert.equal(await zoomImage.getAttribute('loading'),'eager','selected on-demand artwork loads immediately');
   await stage.scrollIntoViewIfNeeded();
   try {
    await p.waitForFunction(expected=>{
     const img=document.querySelector('[data-art-image]');
     return img?.getAttribute('src')?.includes(expected) &&
      img.currentSrc?.includes(expected) && img.complete && img.naturalWidth>0;
    },'/'+path+'/durga-1254.webp');
   } catch (error) {
    const state=await zoomImage.evaluate(img=>({src:img.getAttribute('src'),currentSrc:img.currentSrc,loading:img.loading,complete:img.complete,naturalWidth:img.naturalWidth,box:img.getBoundingClientRect().toJSON(),stage:img.closest('.dhc-art-stage')?.getBoundingClientRect().toJSON(),viewport:[innerWidth,innerHeight]}));
    console.error('Selected artwork failed to decode',JSON.stringify({width,mode,path,state}));
    throw error;
   }
   assert.match(await zoomImage.getAttribute('alt'),new RegExp('Detail of the '+mode+' devotional illustration'));
   if(mode==='original')assert.equal(await zoom.inputValue(),'200','switching artwork preserves zoom choice');
   await zoom.selectOption('200');
   assert.equal(await stage.evaluate(el=>el.style.getPropertyValue('--art-zoom')),'200%');
   assert(await stage.evaluate(el=>el.scrollWidth>el.clientWidth),'both renditions must pan at 200%');
   await stage.evaluate(el=>{el.scrollLeft=0});
   await stage.press('ArrowRight');
   assert(await stage.evaluate(el=>el.scrollLeft>0),'keyboard pan must work with either artwork');
  }

  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await p.goto(base+category1+'ganesha/');
  assert.match(await p.locator('.abp-sacred-intro .abp-deity-portrait').getAttribute('src'),/\/deity-gallery\/ganesha-640\.webp$/);
  assert.equal(await p.locator('.abp-gallery-link').count(),1);
  await p.getByRole('link',{name:'View Ganesha artwork gallery',exact:true}).click();
  await p.waitForURL(base+'tools/art-gallery/ganesha/');
  const ganeshaFigures=p.locator('figure.dhc-art-view');
  assert.equal(await ganeshaFigures.count(),2);
  assert.match(await ganeshaFigures.first().locator('img').getAttribute('src'),/\/deities\/ganesha-1254\.webp$/);
  assert.match(await ganeshaFigures.last().locator('img').getAttribute('src'),/\/deity-gallery\/ganesha-640\.webp$/);
  await p.getByRole('combobox',{name:'Artwork to inspect',exact:true}).selectOption('additional');
  assert.match(await p.locator('[data-art-image]').getAttribute('src'),/\/deity-gallery\/ganesha-1254\.webp$/);
  await p.goto(base+'explore/');
  assert((await p.locator('img[src*="/images/deities/hanuman-640.webp"]').count())>0);
  assert.equal(await p.locator('img[src*="deity-gallery"]').count(),0);
  console.log('PASS Category 1 Durga profile, gallery jump, Ganesha gallery and unchanged Explore at '+width+'px');
  const decemberSubjects = [
   'goda-devi-andal','bhudevi-bhumi','ekadanta-ganapati','mahaganapati','padmanabha',
   'lakshmi-hayagriva','lakshmi-narasimha-vishnu-vishnu-lakshmi-and-forms','varadaraja-vishnu',
  ];
  const venk = 'venkateshwara-balaji-srinivasa';
  const featured = venk+'-lifelike-2026-12-21';
  await p.goto(base+category1);
  await p.locator('[data-deity-browser=category]').waitFor({state:'visible'});
  for (const slug of [...decemberSubjects,venk]) {
   const asset = slug===venk?featured:slug;
   const expected = '/deity-gallery/'+asset+'-256.webp';
   // The approved identity is still uniquely present in the complete DOM,
   // but only the current page hydrates its thumbnail source. Reveal each
   // actual approved portrait with the same search a visitor would use.
   const listing = p.locator('section.abp-group').filter({has:p.locator('img[data-deity-src$="'+expected+'"]')});
   assert.equal(await listing.count(),1);
   const filters=p.locator('.dhc-deity-filter-disclosure');
   if(!await filters.evaluate(e=>e.open))await filters.locator('summary').click();
   await p.locator('[data-gallery-search]').fill(slug.replaceAll('-',' '));
   await listing.waitFor({state:'visible'});
   const portrait = listing.locator('img[data-deity-src$="'+expected+'"]');
   assert((await portrait.getAttribute('src')).endsWith(expected));
  }
  if(width===320||width===1440){
   for(const slug of decemberSubjects) {
    await p.goto(base+'tools/art-gallery/'+slug+'/');
    const figure=p.locator('figure.dhc-art-view');
    assert.equal(await figure.count(),1);
    await figure.locator('img').scrollIntoViewIfNeeded();
    await p.waitForFunction(()=>(document.querySelector('figure.dhc-art-view img')?.naturalWidth||0)>0);
    assert.match(await figure.locator('figcaption').textContent(),/Devotional illustration\./);
    assert.doesNotMatch(await figure.locator('figcaption').textContent(),/AI-generated|image generation tool/);
    assert.equal(await figure.locator('details').count(),0);
    assert.equal(await p.getByRole('link',{name:'Read the Disclaimer & Terms of Access'}).count(),1);
   }
  }
  await p.goto(base+category1+venk+'/');
  assert.match(await p.locator('.abp-sacred-intro .abp-deity-portrait').getAttribute('src'),new RegExp(featured+'-640[.]webp$'));
  await p.goto(base+'tools/art-gallery/'+venk+'/');
  assert.equal(await p.locator('figure.dhc-art-view').count(),3);
  const venkChooser=p.getByLabel('Artwork to inspect');
  assert.deepEqual(await venkChooser.locator('option').allTextContents(),['Original artwork','New artwork','Lifelike artwork']);
  for(const [edition,asset] of [['original','deities/venkateswara'],['additional','deity-gallery/'+venk],['featured','deity-gallery/'+featured]]){
   await venkChooser.selectOption(edition);
   await p.waitForFunction(asset=>{const img=document.querySelector('[data-art-image]');return img?.getAttribute('src')?.endsWith('/'+asset+'-1254.webp') && img.complete && img.naturalWidth>0;},asset);
  }
  console.log('PASS December owner-approved portraits, original and featured gallery scope at '+width+'px');


  await p.goto(base+'tools/');
  await p.getByRole('link',{name:'First Visit',exact:true}).click();
  await p.waitForURL(base+'tools/first-visit/');
  const choices=p.getByRole('navigation',{name:'Three ways to begin'});
  for(const label of ['Pray','Read','Explore'])assert(await choices.getByRole('heading',{name:label,exact:true}).isVisible());
  await choices.getByRole('link',{name:'Start a short practice'}).click();
  await p.waitForURL(base+'tools/todays-practice/');
  assert(await p.getByRole('heading',{name:'Today’s Practice',exact:true}).isVisible());
  const duration=p.getByRole('combobox',{name:'How much time do you have?'});
  assert.equal(await duration.inputValue(),'two-minutes');
  assert((await duration.boundingBox()).height>=44);
  assert(await p.getByRole('heading',{name:'2 minutes: Pause at Darshan'}).isVisible());
  await duration.selectOption('fifteen-minutes');
  assert(await p.getByRole('link',{name:'Read the complete Hanuman Chalisa'}).isVisible());
  assert.equal(await p.getByRole('heading',{name:'2 minutes: Pause at Darshan'}).count(),0);
  assert.match(await p.locator('#practice-time-status').textContent(),/15 minutes/);
  const fiveMinuteUrl=base+'tools/todays-practice/#five-minutes';
  // Exercise the actual same-document transition from the 15-minute selection.
  await p.evaluate(expected => {
   window.__practiceFiveMinuteHashSettled=false;
   const confirmHash=event=>{
    if(event.newURL!==expected)return;
    removeEventListener('hashchange',confirmHash);
    window.__practiceFiveMinuteHashSettled=true;
   };
   addEventListener('hashchange',confirmHash);
  },fiveMinuteUrl);
  await p.goto(fiveMinuteUrl);
  await p.waitForFunction(()=>window.__practiceFiveMinuteHashSettled===true);
  assert.equal(await duration.inputValue(),'five-minutes');
  assert(await p.getByRole('link',{name:'Read Bhagavad Gita 2.47'}).isVisible());

  // A separate full navigation exercises the public deep link as a fresh load.
  await p.goto('about:blank');
  await p.goto(fiveMinuteUrl);
  await duration.waitFor({state:'visible'});
  assert.equal(await duration.inputValue(),'five-minutes');
  assert(await p.getByRole('link',{name:'Read Bhagavad Gita 2.47'}).isVisible());
  await duration.focus();
  assert(await duration.evaluate(el=>document.activeElement===el),'duration is focused before Home');
  await duration.press('Home');
  assert.equal(await duration.inputValue(),'two-minutes');
  // Wait for the actual content switch, not just the native select value.
  const twoMinuteHeading=p.getByRole('heading',{name:'2 minutes: Pause at Darshan'});
  await twoMinuteHeading.waitFor({state:'visible',timeout:4000});
  assert.equal(await p.getByRole('link',{name:'Read Bhagavad Gita 2.47'}).count(),0);
  const ganesha=p.getByRole('link',{name:'Darshan',exact:true}).first();
  assert.equal(await ganesha.getAttribute('target'),'_self');
  await ganesha.click();
  await p.waitForURL(base+'#darshan');
  await p.locator('#udhc-title').waitFor();
  // Guided Darshan was deliberately retired, not the direct Ganesha ritual.
  assert.equal(await p.locator('[data-darshan-guide]').count(),0);
  const href=p.url();
  for(const id of ['diya','temple-bell','offer-flowers']){
   await p.locator('#'+id).focus();
   assert.equal(await p.evaluate(()=>document.activeElement.id),id);
   assert.equal(p.url(),href);
  }
  assert.equal(await p.locator('#diya').getAttribute('aria-pressed'),'false');
  assert.equal(await p.evaluate(()=>typeof bellContext),'undefined');
  assert.equal(await p.locator('.petal-layer .petal').count(),0);
  assert.match(await p.locator('#shrine-plate').getAttribute('src'),/c143acafc1a27244\.webp$/);
  const darshanOpener=p.getByRole('link',{name:'Other deity artworks',exact:true});
  assert.equal(await p.getByRole('link',{name:'Choose deity',exact:true}).count(),0,'No redundant boxed chooser tab');
  assert.equal(await p.locator('#darshan .temple-copy > .shared-view').count(),1,'Single devotional artwork/prayer row');
  assert(await darshanOpener.evaluate(e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();return r.width>=44&&r.height>=44&&s.boxShadow==='none'&&s.textDecorationLine.includes('underline')&&Boolean(e.parentElement.querySelector('a[href$="/ganesha/"]'))}),'Quiet artwork link with accessible touch target shares Ganesha prayer row');
  const artRequests=[];const artObserve=r=>{if(/\/assets\/images\/(?:deities|deity-gallery)\//.test(r.url()))artRequests.push(r.url());};
  p.on('request',artObserve);
  await darshanOpener.focus();await p.keyboard.press('Enter');
  const darshanDialog=p.getByRole('dialog',{name:'Choose deity',exact:true});
  await darshanDialog.waitFor();
  const darshanChoices=darshanDialog.getByLabel('Deity',{exact:true});
  await darshanChoices.locator('option[value="uchchhishta-ganapati"]').waitFor({state:'attached'});
  assert.equal(await darshanChoices.locator('option').count(),55,'Quick choices are the simple default');
  const showAll=darshanDialog.getByRole('checkbox',{name:'Show all deities and forms'});
  assert.equal(await showAll.isChecked(),false);
  await showAll.check();
  assert.equal(await darshanChoices.locator('option').count(),349,'Full approved inventory remains optional');
  await showAll.uncheck();
  assert.equal(await darshanChoices.locator('option').count(),55);
  assert.equal(await darshanChoices.locator('optgroup').first().locator('option').count(),6);
  assert.equal(await artRequests.length,0,'No gallery art requested before selecting a deity');
  await darshanChoices.selectOption('ganesha');
  const darshanView=darshanDialog.locator('figure img');
  await darshanView.evaluate(e=>e.decode());
  assert.match(await darshanView.evaluate(e=>e.currentSrc),/deity-gallery\/ganesha-(640|1254)\.webp$/);
  assert.equal(await darshanDialog.getByLabel('Artwork version').locator('option').count(),2);
  await darshanDialog.getByLabel('Artwork version').selectOption('1');
  await darshanView.evaluate(e=>e.decode());
  assert.match(await darshanView.evaluate(e=>e.currentSrc),/deities\/ganesha-(640|1254)\.webp$/);
  await darshanChoices.selectOption('shiva-mahesh');
  await darshanView.evaluate(e=>e.decode());
  assert.match(await darshanView.evaluate(e=>e.currentSrc),/deity-gallery\/shiva-mahesh-(640|1254)\.webp$/);
  assert.equal(await darshanDialog.getByRole('link',{name:'Devotional works'}).getAttribute('href'),'./categories/01-deities-sub-deities-and-divine-forms/shiva-mahesh/');
  assert.equal(await darshanView.evaluate(e=>getComputedStyle(e).objectFit),'contain');
  assert(await darshanDialog.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  await p.keyboard.press('Escape');
  assert.equal(await darshanDialog.count(),0);
  assert(await darshanOpener.evaluate(el=>document.activeElement===el));
  assert.equal(p.url(),href);
  assert.match(await p.locator('#shrine-plate').getAttribute('src'),/c143acafc1a27244\.webp$/);
  assert.equal(await p.locator('#diya').getAttribute('aria-pressed'),'false');
  p.off('request',artObserve);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await p.goto(base+'tools/');
  await p.getByRole('link',{name:'My Devotional Routine',exact:true}).click();
  await p.waitForURL(base+'tools/my-devotional-routine/');
  const select=p.getByRole('group',{name:'Choose your practices'});
  await select.getByRole('checkbox',{name:'Visit Darshan'}).check();
  await select.getByRole('checkbox',{name:'Do japa'}).check();
  await p.getByRole('button',{name:'Save routine',exact:true}).click();
  const today=p.getByRole('group',{name:'Today’s checklist'});
  await today.getByRole('checkbox',{name:'Do japa'}).check();
  await p.reload();
  assert(await today.getByRole('checkbox',{name:'Do japa'}).isChecked());
  const [file]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name:'Download checklist'}).click()]);
  assert.match(file.suggestedFilename(),/^devotional-routine-\d{4}-\d{2}-\d{2}\.txt$/);
  await p.evaluate(()=>{const key='dhc-devotional-routine-v1', state=JSON.parse(localStorage.getItem(key)); state.day='1990-01-01'; localStorage.setItem(key,JSON.stringify(state))});
  await p.reload();
  assert.equal(await today.getByRole('checkbox',{name:'Do japa'}).isChecked(),false);
  await p.getByRole('button',{name:'Clear routine',exact:true}).click();
  await p.getByRole('button',{name:'Keep my routine',exact:true}).click();
  assert(await today.isVisible());
  await p.getByRole('button',{name:'Clear routine',exact:true}).click();
  await p.getByRole('button',{name:'Yes, clear',exact:true}).click();
  assert.equal(await today.isVisible(),false);
  assert.equal(await p.evaluate(()=>localStorage.getItem('dhc-devotional-routine-v1')),null);
  await p.goto(base+'tools/');
  await p.getByRole('link',{name:'Family Practice Cards',exact:true}).click();
  await p.waitForURL(base+'tools/family-practice-cards/');
  assert(await p.getByRole('heading',{name:'Arjuna Learns Where to Put His Effort'}).isVisible());
  assert(await p.getByRole('heading',{name:'Hanuman Is Ready to Help'}).isVisible());
  await p.getByRole('link',{name:'Bhagavad Gita 2.47 in Sacred Reader'}).click();
  await p.waitForURL(base+'reader/bhagavad-gita/chapter-2/#gita-2-47');
  assert(await p.locator('#gita-2-47').count());
  await p.goBack();
  await p.getByRole('link',{name:'Hanuman Chalisa, chaupai 7, in the original Awadhi'}).click();
  await p.waitForURL(base+'reader/hanuman-chalisa/chapter-1/#chalisa-chaupai-7');
  assert(await p.locator('#chalisa-chaupai-7').count());
  await p.goto(base+'tools/');
  await p.getByRole('link',{name:'Puja Companion',exact:true}).click();
  await p.waitForURL(base+'tools/puja-companion/');
  const prep=p.locator('[data-dhc-puja]');
  for(const label of ['Start here','Optional offerings','Check with your own tradition']){
   assert(await prep.getByRole('group',{name:label,exact:true}).isVisible());
  }
  const optional=prep.getByRole('checkbox',{name:'Set out a flower',exact:false});
  await optional.focus();
  await p.keyboard.press('Space');
  assert(await optional.isChecked());
  await p.waitForFunction(()=>document.querySelector('[data-puja-progress]').textContent.includes('1 of 6'));
  await prep.getByRole('button',{name:'Guide me step by step'}).click();
  assert(await prep.getByRole('heading',{name:/Step 1 of 5/}).isVisible());
  await prep.getByRole('button',{name:'Leave guided mode'}).click();
  await prep.getByRole('link',{name:'Open the large-print Ganesha puja guide'}).click();
  await p.waitForURL(base+'tools/printable-puja-guides/');
  assert.equal(await p.locator('[data-puja-mantra]').textContent(),'ॐ सुमुखाय स्वाहा');
  const source=p.getByRole('link',{name:/Himalayan Academy, Home Puja/});
  assert.equal(await source.getAttribute('href'),'https://www.himalayanacademy.com/media/books/home-puja_ei/web/ch24b.html');
  await p.emulateMedia({media:'print'});
  assert(await p.getByRole('heading',{name:'Shri Ganesha: a simple home practice'}).isVisible());
  assert.equal(await p.locator('[data-puja-sheet-screen]').isVisible(),false);
  const pdf=await p.pdf({format:'A4'});
  assert.equal(pdf.subarray(0,4).toString(),'%PDF');
  await c.close();
  console.log('PASS practice and First Visit live routes, Darshan artwork chooser, direct ritual keyboard focus and no autoplay at '+width+'px');
 }
 const noJS=await browser.newContext({javaScriptEnabled:false,viewport:{width:320,height:800},serviceWorkers:'block'});
 const basic=await noJS.newPage();
 await noJS.route('**/*', r=>r.request().url().startsWith(base)?r.continue():r.abort());
 await basic.goto(base+'#darshan');
 assert.equal(await basic.locator('[data-darshan-guide]').count(),0);
 const nativeArtLink=basic.getByRole('link',{name:'Other deity artworks',exact:true});
 assert.equal(await basic.getByRole('link',{name:'Choose deity',exact:true}).count(),0);
 assert(await nativeArtLink.isVisible());
 await nativeArtLink.click();
 await basic.waitForURL(base+'tools/art-gallery/');
 assert.equal(await basic.locator('[data-gallery-name]').count(),348);
 await basic.goto(base+'tools/todays-practice/');
 const timeLinks=basic.getByRole('navigation',{name:'Practice by time'});
 for(const mins of [2,5,15])assert(await timeLinks.getByRole('link',{name:'Begin with '+mins+' minutes'}).isVisible());
 await timeLinks.getByRole('link',{name:'Begin with 15 minutes'}).click();
 await basic.waitForURL('**/#fifteen-minutes');
 assert(await basic.getByRole('link',{name:'Read the complete Hanuman Chalisa'}).isVisible());
 await basic.goto(base+'tools/printable-puja-guides/');
 assert(await basic.getByRole('heading',{name:'Shri Ganesha: a simple home practice'}).isVisible());
 assert(await basic.getByRole('link',{name:'Back to the interactive Puja Companion'}).isVisible());
 await basic.goto(base+'tools/weekly-devotion/');
 assert.equal(await basic.locator('[data-weekly-card]').count(),4);
 assert.equal(await basic.locator('[data-weekly-status]').isVisible(),false);
 await basic.goto(base+'reader/');
 assert.equal(await basic.locator('#reader-guides').getAttribute('open'),null,'Reader tools initially collapsed');
 await basic.locator('#reader-guides > summary').click();
 await basic.getByRole('link',{name:'Scripture Family Tree',exact:true}).click();
 await basic.waitForURL(base+'reader/scripture-family-tree/');
 assert.equal(await basic.locator('[data-reader-lineage]').count(),3);
 await basic.getByRole('link',{name:'Bhagavad Gita 1.1',exact:true}).click();
 await basic.waitForURL(base+'reader/bhagavad-gita/chapter-1/#gita-1-1');
 const speak=basic.locator('[data-reader-speakers]');
 await speak.getByText('Speaker view',{exact:true}).click();
 assert.match(await speak.innerText(),/Dhritarashtra/);
 assert.match(await speak.innerText(),/Arjuna/);
 assert.equal(await speak.getByRole('link').count(),6);
 await speak.getByRole('link',{name:'Bhagavad Gita 1.28',exact:true}).click();
 await basic.waitForURL('**/#gita-1-28');
 assert.equal(await basic.locator('#gita-1-28[data-reader-passage]').count(),1);
 await basic.goto(base+'reader/reading-plans/');
 assert.equal(await basic.locator('[data-reading-plan="chalisa"] [data-plan-day]').count(),7);
 assert.equal(await basic.locator('[data-reading-plan="gita"] [data-plan-day]').count(),30);
 assert(await basic.getByRole('link',{name:'Day 1: Opening dohas',exact:true}).isVisible());
 await basic.goto(base+'reader/hanuman-chalisa/chapter-1/');
 assert.equal(await basic.locator('[data-reader-speakers]').count(),0);
 await noJS.close();
 const rotating=await browser.newContext({timezoneId:'Asia/Kolkata', serviceWorkers:'block'});
 await rotating.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
 const week=await rotating.newPage();
 for (const [date,title] of [
  ['2026-12-13T18:29:00Z','Prepare a quiet space'],
  ['2026-12-13T18:30:00Z','Put your attention on the work'],
  ['2026-12-20T18:30:00Z','Ask for guidance'],
  ['2026-12-27T18:30:00Z','Be ready to help'],
 ]) {
  await week.clock.setFixedTime(new Date(date));
  await week.goto(base+'tools/');
  await week.getByRole('link',{name:'Weekly Devotion',exact:true}).click();
  await week.waitForURL(base+'tools/weekly-devotion/');
  await week.waitForFunction(expected=>document.querySelector('[data-weekly-status]').textContent==='This week: '+expected,title);
  assert.equal(await week.locator('[data-weekly-card]').first().getByRole('heading').textContent(),title);
  assert.equal(await week.locator('[data-weekly-card]').count(),4);
 }
 await week.goto(base+'reader/');
 assert.equal(await week.locator('#reader-guides').getAttribute('open'),null,'Reader tools initially collapsed');
 await week.locator('#reader-guides > summary').click();
 await week.getByRole('link',{name:'Reading Plans',exact:true}).click();
 await week.waitForURL(base+'reader/reading-plans/');
 const plan=week.locator('[data-reading-plan="chalisa"]');
 await plan.getByRole('button',{name:'Mark next day read'}).click();
 await week.reload();
 await plan.getByRole('link',{name:'Open next passage'}).waitFor();
 assert.equal(new URL(await plan.getByRole('link',{name:'Open next passage'}).getAttribute('href'),week.url()).href,base+'reader/hanuman-chalisa/chapter-1/#chalisa-chaupai-1');
 await plan.getByRole('link',{name:'Open next passage'}).click();
 await week.waitForURL('**/#chalisa-chaupai-1');
 await week.goBack();
 await plan.getByRole('button',{name:'Undo last day'}).press('Enter');
 assert.equal(new URL(await plan.getByRole('link',{name:'Open next passage'}).getAttribute('href'),week.url()).href,base+'reader/hanuman-chalisa/chapter-1/#chalisa-doha-1');
 const mark=plan.getByRole('button',{name:'Mark next day read'});
 const undo=plan.getByRole('button',{name:'Undo last day'});
 const next=plan.locator('[data-plan-next]');
 const status=plan.locator('[data-plan-status]');
 const dayLinks=plan.locator('[data-plan-day]');
 assert(await mark.evaluate(el=>document.activeElement===el),'undoing final marked day restores focus to Mark');
 const originalPlanViewport=week.viewportSize();
 for (const width of [320,1440]) {
  await week.setViewportSize({width,height:880});
  for (let count=1;count<=7;count++) {
   await mark.press('Enter');
   const destination=count===7?undo:mark;
   assert(await destination.evaluate(el=>document.activeElement===el),
     `Reading Plans ${width}px mark day ${count}: focus retained on enabled action`);
   assert.equal(await mark.isEnabled(),count<7);
   assert(await undo.isEnabled());
   if (count===7) {
    assert.equal(await status.textContent(),'Plan complete. All 7 days are marked read.');
    assert(await next.isHidden());
    assert.equal(await next.getAttribute('href'),null);
   } else {
    assert.equal(await status.textContent(),`${count} of 7 days marked read. Next: Day ${count+1}.`);
    assert.equal(new URL(await next.getAttribute('href'),week.url()).href,
      new URL(await dayLinks.nth(count).getAttribute('href'),week.url()).href);
   }
  }
  for (let count=6;count>=0;count--) {
   await undo.press('Enter');
   const destination=count===0?mark:undo;
   assert(await destination.evaluate(el=>document.activeElement===el),
     `Reading Plans ${width}px undo to ${count}: focus retained on enabled action`);
   assert(await mark.isEnabled());
   assert.equal(await undo.isEnabled(),count>0);
   assert.equal(await status.textContent(),`${count} of 7 days marked read. Next: Day ${count+1}.`);
   assert.equal(new URL(await next.getAttribute('href'),week.url()).href,
     new URL(await dayLinks.nth(count).getAttribute('href'),week.url()).href);
  }
  assert.equal(await week.locator('[data-reading-plan="gita"] [data-plan-status]').textContent(),
    '0 of 30 days marked read. Next: Day 1.','other plan progress remains untouched');
  console.log(`PASS Reading Plans keyboard boundary focus, exact day links and independent progress at ${width}px`);
 }
 if (originalPlanViewport) await week.setViewportSize(originalPlanViewport);
 await week.goto(base+'reader/');
 const brahma=week.locator('[data-reader-edition="brahma-sutra"]');
 await brahma.getByRole('link',{name:'Brahma Sutra',exact:true}).click();
 await week.waitForURL(base+'reader/brahma-sutra/');
 assert(await week.getByText('Adhyāya 4 · 4 chapters',{exact:true}).isVisible());
 await week.goto(base+'reader/brahma-sutra/chapter-16/#brahma-sutra-4-4-22');
 assert.equal(await week.locator('#brahma-sutra-4-4-22[data-reader-passage]').count(),1);
 await week.goto(base+'tools/');
 await week.getByRole('link',{name:'Private Prayer Journal',exact:true}).click();
 const journal=week.locator('[data-local-desk="journal"]');
 const reflection=journal.getByRole('textbox',{name:'Your reflection'});
 await reflection.fill('A private <b>example</b>');
 await journal.getByRole('button',{name:'Save a new entry'}).click();
 await week.reload();
 assert(await journal.getByText('A private <b>example</b>',{exact:true}).isVisible());
 assert.equal(await journal.locator('[data-local-entries] b').count(),0);
 await journal.getByRole('button',{name:'Edit entry'}).click();
 await reflection.fill('Edited reflection');
 await journal.getByRole('button',{name:'Save changes'}).click();
 const journalDownload=week.waitForEvent('download');
 await journal.getByRole('button',{name:'Export journal'}).click();
 assert.equal((await journalDownload).suggestedFilename(),'private-prayer-journal.json');
 week.once('dialog', dialog=>dialog.dismiss());
 await journal.getByRole('button',{name:'Delete entry'}).click();
 assert(await journal.getByText('Edited reflection',{exact:true}).isVisible());
 week.once('dialog', dialog=>dialog.accept());
 await journal.getByRole('button',{name:'Delete entry'}).click();
 assert.equal(await journal.getByText('Edited reflection',{exact:true}).count(),0);
 await week.goto(base+'reader/bhagavad-gita/chapter-2/#gita-2-47');
 const annotate=week.locator('[data-local-desk="annotation"]');
 await annotate.getByText('Private passage notes',{exact:true}).click();
 assert.equal(await annotate.getByRole('combobox',{name:'Passage'}).inputValue(),'gita-2-47');
 await annotate.getByRole('textbox',{name:'Your private note'}).fill('Read this again');
 await annotate.getByRole('button',{name:'Save passage note'}).click();
 await week.reload();
 await annotate.getByText('Private passage notes',{exact:true}).click();
 assert.equal(await annotate.getByRole('textbox',{name:'Your private note'}).inputValue(),'Read this again');
 await annotate.getByRole('combobox',{name:'Passage'}).selectOption('gita-2-48');
 assert.equal(await annotate.getByRole('textbox',{name:'Your private note'}).inputValue(),'');
 await annotate.getByRole('combobox',{name:'Passage'}).selectOption('gita-2-47');
 week.once('dialog', dialog=>dialog.accept());
 await annotate.getByRole('button',{name:'Delete passage note'}).click();
 assert.equal(await annotate.getByRole('textbox',{name:'Your private note'}).inputValue(),'');
 await week.goto(base+'reader/bhagavad-gita/chapter-13/');
 await week.getByRole('link',{name:'Compare chapter 13 edition numbering',exact:true}).click();
 await week.waitForURL(base+'reader/compare-gita-editions/');
 const c13=week.locator('#chapter-13-numbers');
 const c2=week.locator('#chapter-2-numbers');
 await c13.getByRole('link',{name:'Sacred Reader 13.1',exact:true}).waitFor();
 assert.equal(await c13.locator('dt').count(),35);
 assert.equal(await c2.locator('dt').count(),72);
 assert.match(await c13.locator('dd').first().innerText(),/not present at the opening/);
 assert.match(await c13.locator('dd').last().innerText(),/Bhg_13\.034/);
 assert.equal(await c2.getByRole('link',{name:'Sacred Reader 2.72',exact:true}).isVisible(),false);
 await c2.locator('summary').press('Enter');
 assert.equal(await c2.getByRole('link',{name:'Sacred Reader 2.72',exact:true}).isVisible(),true);
 assert.match(await c2.locator('dd').last().innerText(),/Bhg_02\.072/);
 assert(await week.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
 await c13.getByRole('link',{name:'Sacred Reader 13.35',exact:true}).click();
 await week.waitForURL('**/#gita-13-35');
 const exportContext=await browser.newContext({viewport:{width:320,height:800},serviceWorkers:'block'});
 await exportContext.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
 await exportContext.addInitScript(()=>{
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:()=>Promise.reject(new Error('manual in test'))}});
  window.print=()=>{};
 });
 const exportPage=await exportContext.newPage();
 await exportPage.goto(base+'reader/bhagavad-gita/chapter-2/#gita-2-48');
 const v48=exportPage.locator('#gita-2-48[data-reader-passage]');
 await v48.getByText('Explain words in this verse',{exact:true}).click();
 assert(await v48.getByText(/Evenness or equanimity/).isVisible());
 const third=exportPage.locator('#gita-2-49[data-reader-passage]');
 assert.equal(await third.locator('[data-reader-glossary]').count(),0);
 assert.equal(await exportPage.locator('[data-reader-glossary]').count(),3);
 await exportPage.evaluate(()=>localStorage.setItem('dhc-private-passage-v1:bhagavad-gita:gita-2-48',JSON.stringify({text:'NEVER PRINT PRIVATE NOTE',updated:new Date().toISOString()})));
 const reader=exportPage.locator('[data-reader]');
 await reader.getByText('Search, text size and more options',{exact:true}).click();
 await reader.getByRole('button',{name:'Copy passage with source'}).click();
 const printedCitation=reader.getByRole('textbox',{name:/Original passage and edition source/});
 await printedCitation.waitFor();
 const entire=await printedCitation.inputValue();
 assert.match(entire,/Bhagavad Gita 2\.48/);
 assert.match(entire,/gita\/gita/);
 assert.match(entire,/#gita-2-48/);
 assert(!entire.includes('NEVER PRINT PRIVATE NOTE')&&!entire.includes('Bhagavad Gita 2.47'));
 await reader.getByRole('button',{name:'Print passage',exact:true}).click();
 await exportPage.emulateMedia({media:'print'});
 const sheet=exportPage.locator('#dhc-passage-print');
 assert(await sheet.isVisible());
 assert(await sheet.getByRole('heading',{name:'Bhagavad Gita 2.48',exact:true}).isVisible());
 assert.equal(await reader.isVisible(),false);
 assert(!(await sheet.innerText()).includes('NEVER PRINT PRIVATE NOTE'));
 assert.equal((await exportPage.pdf({format:'A4'})).subarray(0,4).toString(),'%PDF');
 await exportPage.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
 assert.equal(await sheet.count(),0);
 await exportContext.close();
 await rotating.close();
}finally{await browser.close();server.close();}


async function checkUnifiedGallery() {
  const rows = JSON.parse(readFileSync(new URL('../hooks/deity_gallery_collection.json', import.meta.url), 'utf8'));
  const variants = row => 1 + Number(Boolean(row.original)) + Number(Boolean(row.featured));
  const total = rows.reduce((n, row) => n + variants(row), 0);
  const multiple = rows.filter(row => variants(row) > 1).length;
  const gallery = base + 'tools/art-gallery/';
  for (const [width, javaScriptEnabled] of [[320, false], [320, true], [390, true], [1440, true]]) {
    const context = await browser.newContext({viewport: {width, height: 900},
      javaScriptEnabled, serviceWorkers: 'block', reducedMotion: 'reduce'});
    try {
      await context.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
      const page = await context.newPage();
      await page.goto(gallery);
      const grid = page.locator('.dhc-art-unified');
      const cards = grid.locator('figure');
      const panel = page.locator('[data-gallery-filter]');
      assert.equal(await page.locator('.dhc-art-grid').count(), 1);
      assert.equal(await cards.count(), rows.length);
      assert.deepEqual((await cards.evaluateAll(nodes => nodes.map(n => n.id))).sort(),
        rows.map(row => 'gallery-card-' + row.gallery).sort());
      assert.equal(await cards.locator(javaScriptEnabled ? 'img[data-deity-src][loading=lazy]' : 'noscript img[src][loading=lazy]').count(), rows.length);
      assert.equal(await cards.evaluateAll(nodes => nodes.reduce((sum, n) => sum + Number(n.dataset.galleryVariants), 0)), total);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      if (!javaScriptEnabled) {
        assert.equal(await panel.isVisible(), false);
        assert.equal(await cards.filter({visible: true}).count(), rows.length);
        continue;
      }
      await panel.waitFor();
      const search = panel.locator('[data-gallery-search]');
      const versions = panel.locator('[data-gallery-versions]');
      const count = panel.locator('[data-gallery-count]');
      assert.equal(await count.innerText(), `${rows.length} of ${rows.length} deities · ${total} artwork versions`);
      assert.equal(await cards.filter({visible: true}).count(), 15);
      assert((await search.boundingBox()).height >= 44);
      await versions.selectOption('multiple');
      assert.equal(await cards.filter({visible: true}).count(), Math.min(15, multiple));
      assert.match(await count.innerText(), new RegExp(`^${multiple} of ${rows.length} deities`));
      await versions.selectOption('single');
      assert.equal(await cards.filter({visible: true}).count(), Math.min(15, rows.length - multiple));
      assert.match(await count.innerText(), new RegExp(`^${rows.length - multiple} of ${rows.length} deities`));
      await search.fill('Shantadurga');
      const shanta = page.locator('#gallery-card-shantadurga');
      assert.equal(await cards.filter({visible: true}).count(), 1);
      assert(await shanta.isVisible());
      await search.fill('not-an-artwork-20261223');
      assert.match(await count.innerText(), /No artwork matches/);
      await panel.locator('[data-gallery-reset]').click();
      assert.equal(await cards.filter({visible: true}).count(), 15);
      assert.equal(await count.innerText(), `${rows.length} of ${rows.length} deities · ${total} artwork versions`);
      await search.fill('Shantadurga');
      await shanta.getByRole('link').click();
      await page.waitForURL(gallery + 'shantadurga/');
      const stage = page.locator('.dhc-art-stage');
      await page.locator('[data-art-scale]').selectOption('200');
      await stage.focus();
      await page.waitForFunction(() => document.querySelector('[data-art-image]')?.naturalWidth > 0);
      assert(await stage.evaluate(el => el.scrollWidth > el.clientWidth));
      await page.goBack();
      await page.waitForURL(url => url.pathname === new URL(gallery).pathname);
      await page.waitForFunction(() => document.activeElement.id === 'gallery-card-shantadurga', {}, {timeout: 15000});
      await page.goForward();
      await page.waitForURL(gallery + 'shantadurga/');
      console.log(`PASS unified artwork inventory, discovery, one-artwork zoom and browser history ${width}px`);
    } finally { await context.close(); }
  }
}

async function checkGalleryReturn() {
  const gallery = 'tools/art-gallery/';
  // Maa Durga has the paired Original/New viewer; Shantadurga is an
  // added-only, far-down entry. Direct detail entry has no list referrer.
  const cases = [
    ['durga', 'Maa Durga', true],
    ['shantadurga', 'Shantadurga', false],
  ];
  for (const [width, javaScriptEnabled] of [[320, false], [390, true], [1440, true]]) {
    const context = await browser.newContext({
      viewport: {width, height: 900}, javaScriptEnabled, serviceWorkers: 'block', reducedMotion: 'reduce',
    });
    try {
      await context.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
      for (const [slug, name, paired] of cases) {
        const page = await context.newPage();
        const detail = base + gallery + slug + '/';
        const fragment = '#gallery-card-' + slug;
        if (slug === 'durga') {
          await page.goto(base + gallery);
          if (javaScriptEnabled) await page.locator('[data-gallery-search]').fill(name);
          await page.getByRole('link', {name: 'View ' + name, exact: true}).press('Enter');
        } else {
          await page.goto(detail);
          assert.equal(await page.evaluate(() => document.referrer), '');
        }
        await page.getByRole('heading', {name, level: 1, exact: true}).waitFor();
        assert.equal(new URL(page.url()).pathname, new URL(detail).pathname);
        if (paired && javaScriptEnabled) {
          const chooser = page.getByLabel('Artwork to inspect');
          assert.deepEqual(await chooser.locator('option').allTextContents(), ['Original artwork', 'New artwork']);
          await chooser.selectOption('additional');
          assert.match(await page.locator('[data-art-image]').getAttribute('src'), /deity-gallery\/durga-1254\.webp$/);
        } else if (paired) {
          assert.equal(await page.locator('figure.dhc-art-view').count(), 2);
        } else {
          assert.equal(await page.locator('[data-art-edition] option').count(), 1);
          assert.equal(await page.locator('[data-art-edition] option').textContent(), 'Devotional artwork');
        }
        // Artwork production details are centralized in the existing legal pages.
        for (const figure of await page.locator('figure.dhc-art-view').all()) {
          assert.match(await figure.locator('figcaption').textContent(), /Devotional illustration\./);
          assert.doesNotMatch(await figure.locator('figcaption').textContent(), /AI-generated|image generation tool/);
          assert.equal(await figure.locator('details').count(), 0);
        }
        assert.equal(await page.getByRole('link', {name: 'Read the Disclaimer & Terms of Access'}).count(),1);
        const back = page.getByRole('link', {name: 'Back to Devotional Art Gallery', exact: true});
        assert.equal(await back.evaluate(a => a.href), base + gallery + fragment);
        await back.press('Enter');
        await page.waitForURL(base + gallery + fragment);
        const card = page.locator(fragment);
        await card.waitFor({state: 'visible'});
        assert.equal(await card.count(), 1);
        await page.waitForFunction(selector => {
          const card = document.querySelector(selector);
          const top = card?.getBoundingClientRect().top;
          const header = document.querySelector('.abp-navigation-shell')?.getBoundingClientRect().bottom ?? 0;
          return card?.matches(':target') && document.activeElement === card && top >= header - 2 && top < innerHeight / 2;
        }, fragment, {timeout: 8000});
        assert.match(await card.getByRole('link', {name: 'View ' + name, exact: true}).getAttribute('href'), new RegExp(slug + '/$'));
        await page.close();
      }
      const terms = await context.newPage();
      await terms.goto(base + 'disclaimer/');
      assert.match(await terms.locator('#clause-27 + p').textContent(), /AI-assisted devotional illustrations are artistic representations/);
      const editorial = terms.locator('#clause-27 + p').getByRole('link', {name:'Editorial and AI Policy'});
      await editorial.press('Enter');
      await terms.getByText('generated or illustrative images must not be presented as verified portraits', {exact:false}).first().waitFor();
      await terms.close();
      console.log(`PASS #105 scoped gallery return ${width}px (${javaScriptEnabled ? 'JS' : 'no JS'}): paired keyboard path and direct-entry single both restore the exact visible card and focus`);
    } finally { await context.close(); }
  }
}

async function checkGalleryHistory() {
  const gallery = base + 'tools/art-gallery/';
  // Test real browser history, not merely the authored return link.
  await Promise.all([320, 390, 1440].map(async width => {
    const context = await browser.newContext({
      viewport: {width, height: 900}, serviceWorkers: 'block',
      reducedMotion: 'reduce', hasTouch: width < 500,
    });
    try {
      await context.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
      const page = await context.newPage();
      await page.goto(gallery);
      const onGallery = url => url.pathname === new URL(gallery).pathname;
      const visibleCard = id => {
        const card = document.getElementById(id);
        if (!card || document.activeElement !== card) return false;
        const top = card.getBoundingClientRect().top;
        const header = document.querySelector('.abp-navigation-shell')?.getBoundingClientRect().bottom ?? 0;
        return top >= header - 2 && top < innerHeight * .8;
      };
      const confirmReturn = async (id, stage) => {
        await page.waitForURL(onGallery);
        try {
          await page.waitForFunction(visibleCard, id, {timeout: 15000});
        } catch (error) {
          const state = await page.evaluate(id => {
            const card = document.getElementById(id);
            return {hash: location.hash, focus: document.activeElement?.id || document.activeElement?.tagName,
              cardTop: card?.getBoundingClientRect().top, scrollY, historyLength: history.length};
          }, id);
          console.error('Gallery return diagnostic', {width, id, stage, ...state});
          throw error;
        }
        // Sample again after Material's scroll handling and lazy layout.
        await page.waitForTimeout(1000);
        assert(await page.evaluate(visibleCard, id), 'returned card must retain visible focus');
      };
      for (const [slug, name] of [['shantadurga', 'Shantadurga'], ['durga', 'Maa Durga']]) {
        const id = 'gallery-card-' + slug;
        const heading = page.getByRole('heading', {name, exact: true, level: 1});
        const link = page.locator('#' + id).getByRole('link', {name: 'View ' + name, exact: true});
        // Locate the deity with the real directory search; the full collection
        // remains in DOM, but off-page cards are intentionally hidden.
        await page.locator('[data-gallery-search]').fill(name);
        await link.scrollIntoViewIfNeeded();
        const before = await page.evaluate(() => history.length);
        if (slug === 'shantadurga') await link.press('Enter');
        else if (width < 500) await link.tap();
        else await link.click();
        await heading.waitFor();
        assert.equal(new URL(page.url()).pathname, new URL(gallery + slug + '/').pathname);
        const after = await page.evaluate(() => history.length);
        assert(after <= before + 1, 'return fragment must not create extra history entries');
        if (slug === 'shantadurga') assert.equal(after, before + 1);
        await page.goBack();
        await confirmReturn(id, 'first Back');
        await page.goForward();
        await heading.waitFor();
        assert.equal(new URL(page.url()).pathname, new URL(gallery + slug + '/').pathname);
        await page.goBack();
        await confirmReturn(id, 'second Back');
        if (slug === 'shantadurga') {
          // A visitor scrolling away must not be pulled back by settling.
          const y = await page.evaluate(() => scrollY);
          await page.mouse.move(width / 2, 800);
          await page.mouse.wheel(0, -600);
          await page.waitForFunction(y => scrollY < y - 300, y);
          await page.waitForTimeout(1200);
          assert(await page.evaluate(y => scrollY < y - 300, y));
        }
      }
      console.log('PASS #105 real Back/Forward retains exact artwork and respects visitor scroll at ' + width + 'px');
    } finally { await context.close(); }
  }));
}



async function checkGalleryHeadingRace() {
  const context = await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
  try {
    const gallery = base + 'tools/art-gallery/';
    const detail = gallery + 'shantadurga/';
    const page = await context.newPage();
    // Capture the exact site's generated runtime, without depending on whether
    // Chromium chooses a document navigation or an in-place history swap.
    await context.route(detail, route => route.fulfill({contentType:'text/html',body:
      '<!doctype html><main class="md-content__inner"><a href="'+gallery+'#gallery-card-shantadurga">Return</a></main>' +
      '<script>window.document$={subscribe(fn){window.__renderArtwork=fn;fn()}};</script>' +
      '<script src="'+base+'javascripts/hdc-artwork-detail.js"></script>'}));
    await page.goto(detail);
    const evidence=await page.evaluate(gallery => {
      // Browser popstate to the gallery still has the outgoing detail DOM.
      history.replaceState(history.state,'',gallery+'#more-category-1-artwork');
      window.dispatchEvent(new PopStateEvent('popstate',{state:history.state}));
      const recovered=location.hash;
      // The heading tracker rewrites that recovered fragment before render.
      history.replaceState(history.state,'','#more-category-1-artwork');
      document.querySelector('main').innerHTML='<div style="height:1500px"></div><div class="dhc-art-grid"><article id="gallery-card-shantadurga" class="dhc-art-return-target" tabindex="-1" style="height:300px">Artwork</article></div><div style="height:1000px"></div>';
      const length=history.length;
      window.__renderArtwork();
      return {recovered,length};
    },gallery);
    assert.equal(evidence.recovered,'#gallery-card-shantadurga','outgoing detail restores exact return fragment');
    await page.waitForFunction(()=>{
      const card=document.getElementById('gallery-card-shantadurga');
      return card===document.activeElement && card.getBoundingClientRect().top>=-2 && card.getBoundingClientRect().top<innerHeight*.8;
    },undefined,{timeout:5000});
    assert.equal(await page.evaluate(()=>history.length),evidence.length,'no extra history entries');
    assert.equal(await page.evaluate(()=>location.hash),'#more-category-1-artwork','race must actually rewrite the fragment');
    console.log('PASS #105 deterministic in-place heading rewrite restores the exact card');
  } finally { await context.close(); }
}


async function checkGalleryDocumentHistory() {
  const context = await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
  try {
    const gallery=base+'tools/art-gallery/', detail=gallery+'durga/', id='gallery-card-durga';
    const runtime='<script src="'+base+'javascripts/hdc-artwork-detail.js"></script>';
    // Native full-document history, with a heading tracker deliberately
    // erasing the gallery fragment before leaving. No Material SPA involved.
    await context.route(gallery,route=>route.fulfill({contentType:'text/html',body:
      '<!doctype html><main class="md-content__inner"><div style="height:1200px"></div><div class="dhc-art-grid"><article id="'+id+'" class="dhc-art-return-target" tabindex="-1" style="height:300px"><a href="'+detail+'">Artwork</a></article></div><div style="height:1000px"></div></main>'+
      runtime+'<script>document.body.addEventListener("click",()=>history.replaceState(history.state,"",location.pathname));</script>'}));
    await context.route(detail,route=>route.fulfill({contentType:'text/html',body:
      '<!doctype html><main class="md-content__inner"><a href="'+gallery+'#'+id+'">Return to artwork</a><a href="'+gallery+'">Open gallery normally</a></main>'+runtime}));
    const page=await context.newPage();
    await page.goto(gallery);
    await page.getByRole('link',{name:'Artwork',exact:true}).click();
    await page.waitForURL(detail);
    await page.goBack();
    await page.waitForURL(url=>url.pathname===new URL(gallery).pathname);
    await page.waitForFunction(id=>{
      const card=document.getElementById(id);
      return card===document.activeElement && card.getBoundingClientRect().top>=-2 && card.getBoundingClientRect().top<innerHeight*.8;
    },id,{timeout:5000});
    await page.goForward();
    await page.waitForURL(detail);
    // A fresh, deliberate visit without a return fragment must NOT restore.
    await page.getByRole('link',{name:'Open gallery normally'}).click();
    await page.waitForURL(gallery);
    assert.equal(await page.evaluate(()=>document.activeElement===document.body),true);
    assert.equal(await page.evaluate(()=>location.hash),'');
    console.log('PASS #105 native document Back restores erased fragment; new gallery visit remains unfocused');
  } finally { await context.close(); }
}
await import("./test_private_notes_data_browser.mjs");
