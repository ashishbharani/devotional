/* Exercise the approved HTML entry point and real MkDocs destinations, with no remote dependencies. */
import "./test_page_family_budgets.mjs";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createReadStream, statSync, readdirSync, readFileSync, mkdirSync } from "node:fs";
import { resolve, extname, sep } from "node:path";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.HDC_PLAYWRIGHT || "playwright");
const build = resolve(process.env.HDC_SITE_DIR || "site");
execFileSync("python", [fileURLToPath(new URL("./test_growth_metadata.py", import.meta.url)), "--form-boundary-only", build], {stdio:"inherit"});
// The compiled site uses ES modules; Chromium rejects module responses with
// a non-JavaScript MIME type. Match the other native browser fixtures.
const mime = {".html":"text/html;charset=utf-8", ".css":"text/css", ".js":"text/javascript", ".mjs":"text/javascript", ".json":"application/json",
  ".webp":"image/webp", ".png":"image/png", ".svg":"image/svg+xml", ".webmanifest":"application/manifest+json", ".xml":"application/xml", ".mp4":"video/mp4", ".webm":"video/webm"};
const prefix = "/devotional/";
// Verify exact existing audio source, source silhouettes and approved shrine artwork.
const digest=bytes=>createHash("sha256").update(bytes).digest("hex");
const ritualSource=readFileSync(resolve(build,"javascripts/living-light-ritual.js"),"utf8");
// Keep synthesis, geometry and curve pins independent of the approved lifecycle
// wrapper. Retain the combined audio boundary as an extra exact guard; never
// bless an audio-program change merely because a lifecycle edit is authorized.
const protectedRitualSlices=[
  ["sound synthesis","const shrineVoices=","let activeBellAudio=",2325,"93f32e921c4eb07aad0b465bfa554f6a0e66cbf95db5c064e2ceca42a070da52"],
  ["approved audio lifecycle","let activeBellAudio=","let showerGeneration=",1455,"926658cee98742c5c0d7cfbf30475c9b7afa96b05e3829bce2ea3591c960e693"],
  ["combined sound/lifecycle","const shrineVoices=","let showerGeneration=",3780,"05e7b011b3a70e1316d6b5f3dc9639c0ee22524043fbca0f9cd1b2abc4d62eb4"],
  ["bell action token","const ring=document.querySelector('#temple-bell')","const shrineVoices=",247,"5cf5853a9ff8a46a333bbca703ae04d5b0908438534a056ba50b54c25b65da54"],
  ["approved click lifecycle","ring.onclick=()=>{","/* Animate the four original source silhouettes",1093,"90e82334d5d8c683f2728bc39a36be6dfa570b50f104739528f08acd7b00963a"],
  ["original bell geometry","const area=","// Only erase the silhouette regions",3575,"357ef4a30b1fc98282420ade4b8306c0c712b7bc484f94f2573c81fdb91e4fd3"],
  ["approved readiness lifecycle","let bellReadyKey=null,bellDecode=null","const bellSwaySeconds=8;",10464,"c07afbc255615c545f28854b2543b48033f6bbfffd0709320483ac98c828f174"],
  ["original motion curve","const bellSwaySeconds=8;","let swingFrame=0,visualGeneration=0;",2623,"149957929ee673b9911e340ee60dbebcc0d7b17e44fe32c8d11760ca2872db57"],
  ["approved visual lifecycle","let swingFrame=0,visualGeneration=0;","const bigger=document.querySelector",2850,"7f764bcaef7885047eabaa93b75376af1f8feac9ab420ed6025f1f78e2d94c27"],
];
function assertProtectedRitual(source){
  for(const [label,start,end,length,sha] of protectedRitualSlices){
    const a=source.indexOf(start),b=source.indexOf(end);
    assert(a>=0&&b>a&&a===source.lastIndexOf(start)&&b===source.lastIndexOf(end),label+": unique ordered boundaries");
    const slice=source.slice(a,b);
    assert.equal(Buffer.byteLength(slice),length,label+": exact byte length");
    assert.equal(digest(slice),sha,label+": exact SHA256");
  }
}
assertProtectedRitual(ritualSource);
// Tamper the text only: no code execution, audio rendering or media requests.
const ritualTamperCases=[
  ["sound synthesis","const bellDuration=8;","const bellDuration=9;"],
  ["approved audio lifecycle","if(!sound||ticket!==audioGeneration||!bellRouteVisible())return false;","if(!sound||ticket!==audioGeneration)return false;"],
  ["approved audio lifecycle","retiringBellAudio.add(run);setTimeout","retiringBellAudio.delete(run);setTimeout"],
  ["bell action token","bellActionGeneration=0;","bellActionGeneration=1;"],
  ["approved click lifecycle","ticket!==bellActionGeneration","ticket===bellActionGeneration"],
  ["original bell geometry","const area={left:577","const area={left:578"],
  ["approved readiness lifecycle","bellPageSuspended=true;syncBellPreparation();","bellPageSuspended=false;syncBellPreparation();"],
  ["original motion curve","Math.exp(-.85*age)","Math.exp(-.95*age)"],
  ["approved visual lifecycle","stopOriginalBell();stopBellAudio(true);","stopOriginalBell();stopBellAudio(false);"],
  ["sound synthesis","const shrineVoices=","/* duplicate const shrineVoices= */ const shrineVoices="],
  ["sound synthesis","let activeBellAudio=","let activeBellAudio ="],
  ["approved readiness lifecycle","bytes.byteLength!==spec.size","bytes.byteLength===spec.size"],
  ["approved readiness lifecycle","bellDecode?.key===bellSourceKey()&&bellPreparationContextAllowed()","bellDecode?.key===bellSourceKey()&&!bellPreparationContextAllowed()"],
  ["approved readiness lifecycle","event?.type===\"load\"&&key","event?.type!==\"load\"&&key"],
  ["approved readiness lifecycle","digest!==spec.sha","digest===spec.sha"],
  ["approved readiness lifecycle","v.videoWidth!==776","v.videoWidth!==775"],
  ["approved readiness lifecycle","v.audioTracks?.length","!v.audioTracks?.length"],
  ["approved visual lifecycle","ticket!==visualGeneration","ticket===visualGeneration"],
  ["approved visual lifecycle","ctx.globalCompositeOperation=\"destination-in\"","ctx.globalCompositeOperation=\"source-over\""],
  ["original motion curve","shot.style.transform=shotSaved.transform","shot.style.transform=\"none\""],

];
for(const [label,before,after] of ritualTamperCases){
  assert(ritualSource.includes(before)&&ritualSource.indexOf(before)===ritualSource.lastIndexOf(before),label+": exact negative fixture");
  const changed=ritualSource.replace(before,after);
  assert.throws(()=>assertProtectedRitual(changed),e=>e?.name==="AssertionError"&&String(e.message).includes(label+":"),label+": tamper must fail its exact pin");
}
console.log("PASS exact sound synthesis, approved lifecycle, geometry and motion pins with "+ritualTamperCases.length+" tamper negatives");
const silhouetteStart=ritualSource.indexOf("const area=");
const silhouetteEnd=ritualSource.indexOf("});",ritualSource.indexOf("bells.push(",silhouetteStart))+3;
assert.equal(digest(ritualSource.slice(silhouetteStart,silhouetteEnd)),"ae2a0fd795081779d196c995fcbe8e1186cdc6cb6371f12fedb5e20df9a9ba2a");
assert.equal(digest(readFileSync(resolve(build,"assets/living-light/c143acafc1a27244.webp"))),"c143acafc1a27244d250099c7110f4051e8befd884ddf9c322bcda1bc163f574");
// Exact demand-only clean bell plates. Keep the signed original artwork and
// source silhouettes; validate complete lossless RGBA asset bytes at build time.
const bellNativePlates = [
  ["bell-clean-403057985705dcc0.png",29783,131,272,"b4d1d873e4edc6626cd0845fc5cedc554f1de724608928611a247474875abe58"],
  ["bell-clean-dfc8c0e5cd0fcd81.png",17600,98,327,"9d92abe06c9a196229df0d0b4b3749b79630bf0c8b516a72ac05390bec495097"],
  ["bell-clean-625f22b3a62266ef.png",27666,130,228,"1b1c04384088ec627c26504613c73d7bfb83f89cc9b84cf96b6d252e3c25567b"],
  ["bell-clean-d0c895b8adf63c14.png",31677,107,324,"2514784bd25f6e0e0bc9cacb3fce0018635285aa567dcf7d9d1ce4e594e1ace9"]
];
let bellPlateBytes=0;
for(const [name,size,w,h,sha] of bellNativePlates){
  const png=readFileSync(resolve(build,"assets/living-light",name));
  assert.equal(png.length,size,name+" exact size");
  assert.equal(digest(png),sha,name+" exact PNG bytes");
  assert.equal(png.subarray(0,8).toString("hex"),"89504e470d0a1a0a",name+" PNG signature");
  assert.equal(png.subarray(12,16).toString(),"IHDR",name+" IHDR");
  assert.equal(png.readUInt32BE(16),w,name+" native width");
  assert.equal(png.readUInt32BE(20),h,name+" native height");
  bellPlateBytes+=png.length;
}
assert.equal(bellPlateBytes,106726,"bounded native bell assets");
console.log("PASS four exact preserved legacy bell PNG sizes, SHA256 and dimensions");
// Generated silent source-matched films and matte: exact bytes attest the
// independently decoded 776x332, 192-frame, eight-second video-only assets.
const bellFilmFiles = [{"file":"bell-film.webm","size":272197,"sha":"b3cc45611d40a9ca807c27158ef6f26ae784ebfefbfa20322a43d6b8b9a056aa"},{"file":"bell-film.mp4","size":568683,"sha":"0fd746499e25c8c10e50d8a2680ea4ff83a482e82f48fd52e50c15498e571439"},{"file":"bell-film-matte.png","size":21404,"sha":"6e5e5beaf9f24f8fdc6003272b3bd0c1c51bc1f0490dfa081f16ae724a83e183"}];
for(const spec of bellFilmFiles){
 const bytes=readFileSync(resolve(build,"assets/living-light",spec.file));
 assert.equal(bytes.length,spec.size,spec.file+" exact bytes");
 assert.equal(digest(bytes),spec.sha,spec.file+" exact digest");
}
const filmFileNames=bellFilmFiles.filter(f=>f.file.endsWith(".mp4")||f.file.endsWith(".webm")).map(f=>f.file);
const isExactSilentBellFetch=(q,base)=>q.method()==="GET"&&q.resourceType()==="fetch"&&filmFileNames.some(name=>q.url()===base+"assets/living-light/"+name);
const matteBytes=readFileSync(resolve(build,"assets/living-light/bell-film-matte.png"));
assert.equal(matteBytes.readUInt32BE(16),1095);assert.equal(matteBytes.readUInt32BE(20),332);
console.log("PASS exact generated silent film and matte byte pins");




// Every route must retain valid TOC semantics, including the 33 previously
// affected pages. Check final HTML rather than a hand-authored fixture.
const auditTocRoutes = [
  "site-updates/","explore/","legal/","tools/","about/",
  ...["rights","copyright","contributions","editorial","grievance","disclaimer","privacy","terms","security","browser"].map(x=>"legal/"+x+"/"),
  ...["prayer-stories","scripture-family-tree","sacred-symbols"].map(x=>"reader/"+x+"/"),
  "guides/manuscript-folios/",
  ...["install-help","puja-companion","recitation-studio","weekly-devotion","family-practice-cards","online-darshan","festival-recipe-cards","temple-soundscape","rights-and-credits","sacred-rivers-ghats","printable-puja-guides","temple-directory","recitation-studio/transcripts","seasonal-practice/region-calendar"].map(x=>"tools/"+x+"/")
];
const tocRoutes=new Set();
let auditHtml=0;
for(const file of readdirSync(build,{recursive:true,withFileTypes:true})){
  if(!file.isFile()||!file.name.endsWith(".html"))continue;
  const path=resolve(file.parentPath ?? file.path,file.name);
  const html=readFileSync(path,"utf8");
  auditHtml++;
  assert(!/<label\b[^>]*\bfor=["']__toc["']/i.test(html),path+" orphan TOC label");
  for(const nav of html.matchAll(/<nav\b[^>]*class="md-nav md-nav--secondary"[^>]*>[\s\S]*?<\/nav>/g)){
    if(!/<a\b/.test(nav[0]))continue;
    assert(/<div class="md-nav__title">[\s\S]*?<\/div>/.test(nav[0]),path+" semantic title");
    tocRoutes.add(path);
  }
}
for(const route of auditTocRoutes)assert(tocRoutes.has(resolve(build,route,"index.html")),route+" retained TOC");
assert(auditHtml>=6771,"entire existing HTML route inventory retained");
const baseMeta = '<meta name="referrer" content="strict-origin-when-cross-origin">';
const redirectCsp = "base-uri 'self'; object-src 'none'; form-action 'self'";
const ordinaryCsp = redirectCsp + "; script-src-attr 'none'";
const studioCsp = "default-src 'none'; base-uri 'self'; object-src 'none'; form-action 'self'; script-src 'sha256-/K8x7bfZKbYlYKCkN1Q0MSVXTdRzVcPmfzPbtfCrLss='; script-src-attr 'none'; style-src 'self' 'sha256-1CS1cj2UbPE+0t/FUz7/k3EHODNgvuHJxQPdEct8SHg='; style-src-elem 'self' 'sha256-1CS1cj2UbPE+0t/FUz7/k3EHODNgvuHJxQPdEct8SHg='; style-src-attr 'none'; font-src 'self'; img-src 'none'; media-src 'none'; manifest-src 'none'; connect-src 'none'; worker-src 'none'; frame-src 'none'";
for(const [route,policy] of [["assets/scripture-companion/recitation-studio.html",studioCsp],["full-site-tools.html",redirectCsp]]){
  const html=readFileSync(resolve(build,route),"utf8");
  const exactCsp = `<meta http-equiv="Content-Security-Policy" content="${policy}">`;
  for(const meta of [baseMeta,exactCsp])assert.equal(html.split(meta).length,2,route+" exact security metadata");
  assert(html.includes('<meta name="robots" content="noindex,follow">'),route+" noindex retained");
}
assert(readFileSync(resolve(build,"full-site-tools.html"),"utf8").includes('<meta http-equiv="refresh" content="0;url=./tools/">'),"legacy redirect intact");
console.log("PASS audit static",auditHtml,"HTML files,",tocRoutes.size,"populated TOCs, 2 exact route-specific security policies");

const server = createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (!url.pathname.startsWith(prefix)) return res.writeHead(404).end();
  const local = decodeURIComponent(url.pathname.slice(prefix.length));
  const filename = resolve(build, !local || local.endsWith("/") ? local + "index.html" : local);
  if (!filename.startsWith(build + sep)) return res.writeHead(404).end();
  try {
    if (!statSync(filename).isFile()) return res.writeHead(404).end();
  } catch { return res.writeHead(404).end(); }
  res.writeHead(200, {"Content-Type":mime[extname(filename)] || "application/octet-stream"});
  createReadStream(filename).pipe(res);
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const base = "http://127.0.0.1:" + server.address().port + prefix;
const browser = await chromium.launch({executablePath:process.env.HDC_CHROME || undefined});
try {
  // Native view-state parity for the verified gateway disclosures and animated room actions.
  // No new navigation, artwork, provider, or media requests.
  for(const [width,mode] of [[320,"forced"],[390,"dark"],[677,"soft"],[1363,"soft"],[1363,"dark"]]){
    const context=await browser.newContext({viewport:{width,height:900},hasTouch:width<768,isMobile:width<768,deviceScaleFactor:1,serviceWorkers:"block",reducedMotion:"reduce",forcedColors:mode==="forced"?"active":"none"});
    try{
      await context.route("**/*",r=>{
        const q=r.request(),url=q.url(),headers=q.headers();let path;
        try{path=decodeURIComponent(new URL(url).pathname);}catch{return r.abort();}
        if(q.method()!=="GET"||!url.startsWith(base)||q.resourceType()==="media"||/^(audio|video)$/i.test(headers["sec-fetch-dest"]||"")||/(?:audio|video)\//i.test(headers.accept||"")||/\.(?:mp3|wav|ogg|oga|ogv|opus|m4a|m4b|aac|flac|amr|wma|mid|midi|mp4|webm|mov|m4v|avi|mkv|m3u8|mpd)$/i.test(path))return r.abort();
        return r.continue();
      });
      const p=await context.newPage(),errors=[];
      p.on("pageerror",e=>errors.push(e.message));
      await p.addInitScript(mode=>localStorage.setItem("dhc-blend-display",mode==="dark"?"dark":"light"),mode);
      async function checkSummary(row,route){
        assert.equal(await row.count(),1,route+" exact disclosure identity");
        await row.waitFor({state:"visible"});
        const state=()=>row.evaluate(el=>{const s=getComputedStyle(el),r=el.getBoundingClientRect();return {open:el.parentElement.open,background:s.backgroundImage,shadow:s.boxShadow,radius:s.borderRadius,w:r.width,h:r.height,focus:el.matches(":focus-visible"),outline:s.outlineStyle,ow:parseFloat(s.outlineWidth),label:el.textContent.trim()};});
        let a=await state();assert(a.h>=44&&a.w>=44&&a.label.length);
        if(a.open){await row.press("Enter");a=await state();}
        assert(!a.open);
        if(mode!=="forced"){assert(a.background.startsWith("linear-gradient"));assert.equal((a.shadow.match(/rgba?\(/g)||[]).length,4);}
        await row.press("Enter");const b=await state();
        assert(b.open&&b.label===a.label&&b.h>=44&&b.w>=44&&b.focus&&b.outline!=="none"&&b.ow>=(mode==="forced"?1:2),JSON.stringify({a,b,route,width,mode}));
        assert.equal(b.w,a.w);assert.equal(b.h,a.h);
        if(mode!=="forced"){assert(b.background.startsWith("linear-gradient"));assert.notEqual(b.background,a.background);assert.equal((b.shadow.match(/rgba?\(/g)||[]).length,4);}
        await row.press("Enter");const c=await state();assert(!c.open&&c.label===a.label&&c.background===a.background&&c.shadow===a.shadow&&c.w===a.w&&c.h===a.h);
        console.log("PASS native exact gateway disclosure",width,mode,route,a.label);
      }
      const libraryScope=".sc-room-library .hdc-library-guide ";
      const readerScope=".sc-reader-hub-layout ";
      const libraryIds=["details.hdc-practice-details[data-library-moved-list]>summary","details.hdc-practice-details[data-library-shelves]>summary"];
      const readerIds=["details.hdc-practice-details#reader-guides>summary","details.hdc-practice-details[data-reader-level-guide]>summary","details.hdc-practice-details>summary[data-reader-catalogue-filter-summary]","details.hdc-practice-details[data-reader-library-resources]>summary","details.hdc-practice-details#translation-coverage>summary"];
      const recentSelector=readerScope+"details.hdc-practice-details.hdc-reader-recent[data-reader-recent]>summary";
      await p.goto(base+"library/",{waitUntil:"domcontentloaded"});
      await p.waitForFunction(()=>!!document.body.dataset.mdColorScheme);
      assert.equal(await p.locator(libraryScope+"details.hdc-practice-details>summary").count(),2);
      for(const id of libraryIds)await checkSummary(p.locator(libraryScope+id),"library/ "+id);
      await p.goto(base+"reader/",{waitUntil:"domcontentloaded"});
      await p.waitForFunction(()=>!!document.body.dataset.mdColorScheme);
      const recent=p.locator(recentSelector);await recent.waitFor({state:"attached"});
      assert.equal(await p.locator(readerScope+"details.hdc-practice-details>summary").count(),6);
      assert.equal(await recent.count(),1);
      assert.equal(await recent.evaluate(el=>el.parentElement.hidden),true,"empty guest Resume disclosure exists but is intentionally hidden");
      assert.equal(await recent.isVisible(),false);
      for(const id of readerIds)await checkSummary(p.locator(readerScope+id),"reader/ "+id);
      // A genuine local reading action in this disposable guest context makes the
      // sixth disclosure visible. Do not fabricate its DOM or touch real saved data.
      await p.goto(base+"reader/bhagavad-gita/chapter-2/#gita-2-47",{waitUntil:"domcontentloaded"});
      await p.getByRole("button",{name:"Mark passage read",exact:true}).click();
      assert.equal(await p.locator("[data-read]").getAttribute("aria-pressed"),"true");
      await p.goto(base+"reader/",{waitUntil:"domcontentloaded"});
      await recent.waitFor({state:"visible"});
      assert.equal(await p.locator(readerScope+"details.hdc-practice-details>summary").count(),6);
      assert.equal(await recent.evaluate(el=>el.parentElement.hidden),false);
      for(const id of readerIds)assert.equal(await p.locator(readerScope+id).count(),1);
      await checkSummary(recent,"reader/ Resume your books");
      await p.goto(base+"#welcome",{waitUntil:"domcontentloaded"});
      await p.locator("#welcome .ghat-home-copy nav .action").first().waitFor();
      const home=p.locator("#welcome .ghat-home-copy nav .action").first();
      const ridge=await home.evaluate(el=>getComputedStyle(el).boxShadow);
      const icons=await p.locator("header.taskbar nav.tabs .tabmark").evaluateAll(es=>es.map(e=>({display:getComputedStyle(e).display,mask:getComputedStyle(e,"::before").maskImage})));
      assert.equal(icons.length,6);
      if(mode!=="forced")assert(icons.every(e=>e.display!=="none"&&e.mask!=="none"));
      else assert(icons.every(e=>e.display!=="none"));
      const actionScope=room=>"#"+room+" .gallery.panorama .gal-copy .row>.action";
      const actionIds={find:["[data-find-direct-catalogue]","[href='./ask-library/']","[href='./explore/']"],library:["[href='./library/']","[href='#reader']:not([data-resume-verse])"]};
      async function checkAction(link,room,id){
        assert.equal(await link.count(),1,JSON.stringify({width,mode,room,id}));
        await link.waitFor({state:"visible"});
        const t=await link.evaluate(el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return {label:el.textContent.trim(),href:el.getAttribute("href"),hidden:el.hidden,display:s.display,w:r.width,h:r.height,shadow:s.boxShadow};});
        assert(!t.hidden&&t.display!=="none"&&t.label&&t.w>=44&&t.h>=44,JSON.stringify({width,mode,room,id,t}));
        if(mode!=="forced")assert.equal(t.shadow,ridge,JSON.stringify({width,mode,room,id,ridge,t}));
        console.log("PASS native exact room action",width,mode,room,id,JSON.stringify(t));
      }
      for(const room of ["find","library"]){
        await p.goto(base+"#"+room,{waitUntil:"domcontentloaded"});
        await p.waitForFunction(room=>document.documentElement.dataset.roomActive===room,room);
        assert.equal(await p.locator(actionScope(room)).count(),3,JSON.stringify({width,mode,room}));
        for(const id of actionIds[room])await checkAction(p.locator(actionScope(room)+id),room,id);
      }
      const resume=p.locator(actionScope("library")+"#resume-from-library[data-resume-verse]");
      assert.equal(await resume.count(),1);
      assert.equal(await resume.evaluate(el=>el.hidden),true,"Mark passage read is not a preview bookmark");
      assert.equal(await resume.isVisible(),false);
      const hiddenResume=await resume.evaluate(el=>{const r=el.getBoundingClientRect();return {w:r.width,h:r.height,display:getComputedStyle(el).display};});
      assert.deepEqual(hiddenResume,{w:0,h:0,display:"none"});
      console.log("PASS exact conditional room action hidden before local bookmark",width,mode,JSON.stringify(hiddenResume));
      await p.goto(base+"#reader",{waitUntil:"domcontentloaded"});
      await p.waitForFunction(()=>document.documentElement.dataset.roomActive==="reader");
      const savePreview=p.locator("#save-preview-verse");
      await savePreview.waitFor({state:"visible"});
      assert.equal(await savePreview.getAttribute("aria-pressed"),"false");
      await savePreview.click();
      assert.equal(await savePreview.getAttribute("aria-pressed"),"true");
      await p.goto(base+"#library",{waitUntil:"domcontentloaded"});
      await p.waitForFunction(()=>document.documentElement.dataset.roomActive==="library");
      await checkAction(resume,"library","#resume-from-library[data-resume-verse]");
      assert.equal(await p.locator(actionScope("library")).count(),3);
      assert.deepEqual(errors,[]);
      console.log("PASS scoped control surface, icon and native disclosure parity",width,mode);
    }finally{await context.close();}
  }
  // Owner-approved compact bottom tray: native viewport, exact six routes, actual
  // measured reserve, focus clearance, theme and no-script fallback. Desktop retains the top rail.
  for(const [width,height,touch,text,mode,js,fullTablet=false] of [
    [320,640,true,0,"soft",true],[360,640,true,0,"soft",true],[375,812,true,0,"soft",true],
    [390,844,true,0,"dark",true],[414,896,true,0,"soft",true],[430,900,true,0,"soft",true],
    [620,900,true,0,"soft",true],[677,900,true,0,"soft",true],[768,900,true,0,"soft",true],
    [820,900,true,0,"soft",true],[1024,900,true,0,"soft",true],[1199,900,true,0,"soft",true],
    [1200,900,false,0,"soft",true],[1280,800,true,0,"soft",true,true],[1440,900,false,0,"dark",true],
    [844,390,true,0,"soft",true],[1280,550,true,0,"soft",true],
    [390,844,true,1,"soft",true],[320,640,true,2,"dark",true],[844,390,true,2,"soft",true],
    [390,844,true,0,"forced",true],[390,844,true,2,"clear",true],[320,640,true,0,"soft",false],[390,844,true,0,"soft",false],[677,900,true,0,"soft",false]
  ]){
    const context=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch,deviceScaleFactor:1,serviceWorkers:"block",reducedMotion:fullTablet?"no-preference":"reduce",forcedColors:mode==="forced"?"active":"none",javaScriptEnabled:js});
    try{
      await context.route("**/*",r=>{
        const q=r.request(),url=q.url(),headers=q.headers();let path;
        try{path=decodeURIComponent(new URL(url).pathname);}catch{return r.abort();}
        if(fullTablet&&isExactSilentBellFetch(q,base))return r.continue();
        if(q.method()!=="GET"||!url.startsWith(base)||q.resourceType()==="media"||/^(audio|video)$/i.test(headers["sec-fetch-dest"]||"")||/(?:audio|video)\//i.test(headers.accept||"")||/\.(?:mp3|wav|ogg|oga|ogv|opus|m4a|m4b|aac|flac|amr|wma|mid|midi|mp4|webm|mov|m4v|avi|mkv|m3u8|mpd)$/i.test(path))return r.abort();
        return r.continue();
      });
      const p=await context.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));
      const seasonModulePaths=["javascripts/hdc-seasonal-layer.mjs","assets/panchang/hero-season-state.mjs","assets/panchang/date-time.mjs","assets/panchang/settings.mjs"];
      const seasonModuleResponses=new Map();
      if(fullTablet)p.on("response",r=>{
        if(!r.url().startsWith(base))return;
        const path=r.url().slice(base.length);
        if(seasonModulePaths.includes(path))seasonModuleResponses.set(path,{status:r.status(),type:r.headers()["content-type"]});
      });
      if(js)await p.addInitScript(({text,mode,fullTablet})=>{
        localStorage.setItem("dhc-blend-display",mode==="dark"?"dark":"light");
        localStorage.setItem("abp-a11y",JSON.stringify({text,contrast:mode==="clear",motion:!fullTablet}));
        if(fullTablet){
          // Exact synthetic Delhi civil monsoon date; no geolocation or forecast.
          const D=Date,stamp=D.parse("2027-08-01T12:00:00+05:30");
          window.Date=class extends D{constructor(...a){super(...(a.length?a:[stamp]))}static now(){return stamp}};
          localStorage.setItem("dhc-ritual-audio","muted");
          const net=navigator.connection;if(net){Object.defineProperty(net,"saveData",{get:()=>false});Object.defineProperty(net,"effectiveType",{get:()=>"4g"});}
        }
      },{text,mode,fullTablet});
      await p.goto(base+"#welcome",{waitUntil:"domcontentloaded"});
      if(fullTablet){
        // The actual module graph must be served correctly before asserting
        // renderer geometry. A MIME regression must fail here, not at a canvas timeout.
        const seen=seasonModulePaths.map(path=>({path,...seasonModuleResponses.get(path)}));
        assert.deepEqual(seen,seasonModulePaths.map(path=>({path,status:200,type:"text/javascript"})),"native seasonal module graph response contract");
        console.log("PASS 1280×800 native seasonal module HTTP responses",JSON.stringify(seen));
      }
      const rail=p.locator("header.taskbar nav.tabs"),links=rail.locator("a");assert.equal(await rail.count(),1);assert.equal(await links.count(),6);
      if(js)await p.waitForFunction(()=>document.documentElement.hasAttribute("data-hdc-home-header-measured")&&document.documentElement.dataset.roomActive==="welcome");
      const measure=()=>rail.evaluate(nav=>{
        const r=nav.getBoundingClientRect(),h=document.querySelector("header.taskbar").getBoundingClientRect(),root=document.documentElement,s=getComputedStyle(nav);
        const labels=[...nav.querySelectorAll("a")].map(a=>{const q=a.getBoundingClientRect(),i=a.querySelector(".tabmark"),hit=document.elementFromPoint((q.left+q.right)/2,(q.top+q.bottom)/2);
          return {name:a.textContent.replace(i?.textContent||"","").trim(),href:a.getAttribute("href"),w:q.width,h:q.height,x:q.x,y:q.y,right:q.right,bottom:q.bottom,icon:getComputedStyle(i).display,iconW:i.getBoundingClientRect().width,iconH:i.getBoundingClientRect().height,mask:getComputedStyle(i,"::before").maskImage,hit:a.contains(hit)};});
        return{width:root.clientWidth,height:innerHeight,scrollWidth:root.scrollWidth,nav:{x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom},headerBottom:h.bottom,position:s.position,labels,pad:parseFloat(getComputedStyle(document.body).paddingBlockEnd),scrollPad:parseFloat(getComputedStyle(root).scrollPaddingBlockEnd),measured:root.style.getPropertyValue("--hdc-home-dock-size"),compact:matchMedia("(max-width: 1199px), (max-height: 599px) and (any-pointer: coarse)").matches};
      });
      let measured;
      if(js)await p.waitForFunction(()=>{const nav=document.querySelector("header.taskbar nav.tabs");const compact=matchMedia("(max-width: 1199px), (max-height: 599px) and (any-pointer: coarse)").matches;return !compact||document.documentElement.style.getPropertyValue("--hdc-home-dock-size")===Math.ceil(nav.getBoundingClientRect().height)+"px";});
      measured=await measure();
      const expectCompact=width<=1199||(height<=599&&touch);
      assert.equal(measured.compact,expectCompact,JSON.stringify({width,height,touch,measured}));
      assert.deepEqual(measured.labels.map(a=>a.name),["Darshan","Find","Library","Reader","Panchang","Tools"]);
      assert.equal(measured.scrollWidth,measured.width);
      assert(measured.labels.every(a=>a.w>=44&&a.h>=44&&a.hit),JSON.stringify({width,height,text,mode,js,measured}));
      for(let i=0;i<measured.labels.length;i++)for(let j=i+1;j<measured.labels.length;j++){
        const a=measured.labels[i],b=measured.labels[j];assert(Math.min(a.right,b.right)<=Math.max(a.x,b.x)||Math.min(a.bottom,b.bottom)<=Math.max(a.y,b.y),"distinct non-overlapping targets");
      }
      if(expectCompact){
        assert.equal(measured.position,"fixed");
        assert(measured.nav.x>=0&&measured.nav.right<=measured.width&&measured.nav.bottom<=measured.height&&measured.height-measured.nav.bottom>=6&&measured.nav.y>measured.headerBottom,JSON.stringify({width,height,text,mode,measured}));
        assert(measured.pad>=measured.nav.h+14&&measured.scrollPad>=measured.nav.h+14,JSON.stringify(measured));
        if(js)assert.equal(measured.measured,Math.ceil(measured.nav.h)+"px");
        assert(measured.labels.every(a=>a.icon!=="none"&&a.iconW>0&&a.iconH>0));
        if(text===0)assert(measured.labels.every(a=>a.iconW===28&&a.iconH===28));
        if(mode!=="forced"&&mode!=="clear")assert(measured.labels.every(a=>a.mask!=="none"));
        if(js){
          // Actual focused link near the document end must be above the fixed tray.
          // Settle startup fonts and geometry before creating the deliberate overlap.
          // Observe the same focused control on fixed consecutive real frames; no retry,
          // polling for a favorable sample, or weakening of the 7px clearance.
          await p.keyboard.press("Tab");
          const target=p.locator("#main a[href]:visible,footer a[href]:visible").last();
          assert.equal(await target.count(),1);
          const trace=await target.evaluate(async el=>{
            const nav=document.querySelector("header.taskbar nav.tabs");
            const identity={label:el.textContent.trim(),href:el.getAttribute("href")};
            const snap=()=>{
              const r=el.getBoundingClientRect(),n=nav.getBoundingClientRect(),s=getComputedStyle(el);
              return {top:r.top,bottom:r.bottom,dock:n.top,width:r.width,height:r.height,dockHeight:n.height,scrollY:window.scrollY,active:document.activeElement===el,focus:el.matches(":focus-visible"),visible:el.isConnected&&r.width>0&&r.height>0&&s.visibility==="visible"&&s.display!=="none"};
            };
            const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
            const stableKey=x=>[x.top,x.bottom,x.dock,x.width,x.height,x.dockHeight,x.scrollY].join("/");
            const setup=[],after=[];
            let fontTimer;
            const fontsReady=await Promise.race([document.fonts.ready.then(()=>true),new Promise(resolve=>fontTimer=setTimeout(()=>resolve(false),5000))]);
            clearTimeout(fontTimer);
            if(!fontsReady)return {identity,fontsReady,setup,after,stable:false};
            let stable=0,prior="";
            for(let i=0;i<60;i++){
              await frame();const q=snap();setup.push(q);
              const key=stableKey(q);
              stable=q.visible?(key===prior?stable+1:1):0;prior=key;
              if(stable===4)break;
            }
            if(stable!==4)return {identity,fontsReady,setup,after,stable:false};
            const r=el.getBoundingClientRect(),n=nav.getBoundingClientRect();
            window.scrollBy({top:r.bottom-n.top-10,behavior:"instant"});
            const before=snap();el.focus({preventScroll:true});
            // The existing product queues reveal after two rAFs. Allow precisely
            // three startup frames, then require nine consecutive passing frames.
            for(let i=1;i<=12;i++){await frame();after.push({frame:i,...snap()});}
            return {identity,fontsReady,setup,after,stable:true,before};
          });
          assert(trace.fontsReady&&trace.stable&&trace.before?.visible&&trace.before.bottom>trace.before.dock,JSON.stringify({width,height,text,mode,trace}));
          assert.equal(trace.after.length,12,JSON.stringify({width,height,text,mode,trace}));
          assert(trace.after.slice(3).every(q=>q.active&&q.focus&&q.visible&&q.bottom<=q.dock-7),JSON.stringify({width,height,text,mode,trace}));
          console.log("PASS sustained native taskbar focus clearance",width,height,text,mode,JSON.stringify({identity:trace.identity,before:trace.before,frames:trace.after.slice(3).map(q=>({frame:q.frame,gap:q.dock-q.bottom,active:q.active,focus:q.focus,visible:q.visible}))}));
          const darshan=links.first();
          if(touch)await darshan.tap();else await darshan.press("Enter");
          await p.waitForFunction(()=>document.documentElement.dataset.roomActive==="darshan");
          assert.equal(await darshan.getAttribute("aria-current"),"location");
          const reset=p.locator(".taskbar .brand");await reset.press("Enter");
          await p.waitForFunction(()=>document.documentElement.dataset.roomActive==="welcome");
          if(width===390&&height===844&&text===0&&mode==="dark"){
            // Actual viewport resize, labelled keyboard-sized rather than an OS keyboard simulation.
            await p.setViewportSize({width,height:500});
            await p.waitForFunction(()=>document.documentElement.style.getPropertyValue("--hdc-home-dock-size")===Math.ceil(document.querySelector("header.taskbar nav.tabs").getBoundingClientRect().height)+"px");
            const small=await measure();assert(small.position==="fixed"&&small.nav.bottom<=small.height&&small.nav.y>small.headerBottom&&small.pad>=small.nav.h+14&&small.labels.every(a=>a.w>=44&&a.h>=44&&a.hit),JSON.stringify(small));
            await p.setViewportSize({width,height});
            await p.waitForFunction(()=>document.documentElement.style.getPropertyValue("--hdc-home-dock-size")===Math.ceil(document.querySelector("header.taskbar nav.tabs").getBoundingClientRect().height)+"px");
            const restored=await measure();assert.deepEqual(restored.nav,measured.nav);assert.deepEqual(restored.labels,measured.labels);
            console.log("PASS compact keyboard-sized viewport shrink and restore",JSON.stringify({small,restored}));
          }
        }else{
          assert.deepEqual(measured.labels.map(a=>a.href),["#darshan","./find/","./library/","./reader/","./panchang/","./tools/"]);
        }
      }else{
        assert.notEqual(measured.position,"fixed");assert(measured.nav.bottom<=measured.headerBottom+1);
      }
      if(fullTablet){
        // Full-width tablet is deliberately horizontal, not the short-coarse
        // bottom dock. Exercise actual touch, artwork and route geometry.
        assert.deepEqual(await p.evaluate(()=>({w:innerWidth,h:innerHeight,coarse:matchMedia("(any-pointer: coarse)").matches,touch:navigator.maxTouchPoints>0})),{w:1280,h:800,coarse:true,touch:true});
        assert.equal(measured.compact,false);
        const seasonalGate=await p.evaluate(()=>({
          instant:new Date().toISOString(),hidden:document.hidden,
          roomHidden:document.querySelector("#welcome").hidden,
          motionBlocked:document.documentElement.matches(".abp-still,.abp-hc,[data-still],[data-clear],[data-reading-focus]"),
          mediaBlocked:["(prefers-reduced-motion:reduce)","(forced-colors:active)","(prefers-reduced-data:reduce)"].some(q=>matchMedia(q).matches),
          dataBlocked:!!navigator.connection?.saveData||/^(slow-)?2g$/.test(navigator.connection?.effectiveType||"")
        }));
        assert.deepEqual(seasonalGate,{instant:"2027-08-01T06:30:00.000Z",hidden:false,roomHidden:false,motionBlocked:false,mediaBlocked:false,dataBlocked:false},"exact tablet seasonal fixture must allow the authored renderer");
        async function season(scene,selector,mask,figure=true){
          const art=p.locator(selector);await art.scrollIntoViewIfNeeded();
          const layer=p.locator('.hdc-season-layer[data-scene="'+scene+'"]');
          await layer.waitFor({state:"visible"});
          // The portal is fixed in viewport coordinates. scrollIntoViewIfNeeded can
          // resolve before the scheduled scroll/resize animation-frame handler.
          // Retain the exact 2px tolerance and require six consecutive matching
          // painted frames after at most three animation-frame boundaries.
          const samples=await p.evaluate(async({scene,selector,mask,figure})=>{
            const sample=()=>{
            const f=document.querySelector(selector),img=f.querySelector("img");
            const source=(figure?f:img).getBoundingClientRect();
            const canvas=document.querySelector('.hdc-season-layer[data-scene="'+scene+'"]'),rect=canvas.getBoundingClientRect(),style=getComputedStyle(canvas);
            const [a,b,c,d]=mask,expect=[source.left+source.width*a,source.top+source.height*b,source.width*(c-a),source.height*(d-b)];
            const pixels=canvas.getContext("2d").getImageData(0,0,canvas.width,canvas.height).data;
            let painted=0;for(let i=3;i<pixels.length;i+=4)if(pixels[i])painted++;
            return {actual:[rect.left,rect.top,rect.width,rect.height],expect,painted,pointer:style.pointerEvents,decoded:img.complete&&img.naturalWidth>0,source:source.toJSON(),backing:[canvas.width,canvas.height],layers:document.querySelectorAll(".hdc-season-layer").length};
            };
            const samples=[sample()];
            for(let i=0;i<8;i++){await new Promise(requestAnimationFrame);samples.push(sample());}
            return samples;
          },{scene,selector,mask,figure});
          const good=e=>e.decoded&&e.painted>0&&e.pointer==="none"&&e.layers===1&&e.backing[0]<=1100&&e.backing[1]<=700&&e.actual.every((v,i)=>Math.abs(v-e.expect[i])<=2);
          const final=samples.slice(3);
          assert(samples.length===9&&final.length===6&&final.every(good),JSON.stringify({scene,samples}));
          console.log("PASS 1280×800 touch seasonal source-mask geometry",scene,JSON.stringify({evidence:final[final.length-1],samples:samples.map(e=>({y:e.actual[1],expectedY:e.expect[1],good:good(e)}))}));
        }
        await season("welcome","#welcome .ghat-home-frame > figure",[.50,.065,.98,.955]);
        await links.nth(0).tap();await p.waitForFunction(()=>document.documentElement.dataset.roomActive==="darshan");
        await season("darshan","#darshan .temple-shot",[0,.88,1,.98]);
        assert.equal(await links.nth(0).getAttribute("aria-current"),"location");
        const ritual=p.locator("#darshan .temple-shot");
        const lamp=p.locator("#diya"),flower=p.locator("#offer-flowers"),bell=p.locator("#temple-bell");
        for(const button of [lamp,flower,bell,p.locator("#sound")]){
          await button.scrollIntoViewIfNeeded();
          assert(await button.evaluate(el=>{const r=el.getBoundingClientRect(),hit=document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2);return r.width>=44&&r.height>=44&&el.contains(hit);}));
        }
        assert.equal(await p.locator("#sound").getAttribute("aria-pressed"),"false","muted fixture");
        assert.equal(await p.evaluate(()=>typeof bellContext),"undefined");
        const shrineBefore=await ritual.boundingBox();
        await lamp.tap();await p.waitForFunction(()=>document.querySelectorAll("#darshan .wick-flame.is-lit").length===24);
        await flower.tap();await p.waitForFunction(()=>document.querySelectorAll("#darshan .petal-layer .petal").length>0);
        const shrineAfter=await ritual.boundingBox();
        assert(Math.abs(shrineBefore.width-shrineAfter.width)<=1&&Math.abs(shrineBefore.height-shrineAfter.height)<=1,"Darshan offering preserves artwork geometry");
        const petals=await p.locator("#darshan .petal-layer").evaluate(el=>{const a=el.getBoundingClientRect(),b=el.closest("figure").getBoundingClientRect(),s=getComputedStyle(el);return {bounded:a.left>=b.left-1&&a.top>=b.top-1&&a.right<=b.right+1&&a.bottom<=b.bottom+1,overflow:s.overflow,pointer:s.pointerEvents};});
        assert.deepEqual(petals,{bounded:true,overflow:"hidden",pointer:"none"});
        // The original bell may be exercised only after readiness, with audio
        // explicitly muted. Do not initialise an audio graph or request media.
        await p.waitForFunction(()=>{const b=document.querySelector("#temple-bell");return b.dataset.bellPreparation==="ready"&&!b.disabled;});
        await bell.tap();await p.waitForFunction(()=>{const c=document.querySelector("#original-bell");return getComputedStyle(c).visibility==="visible"&&c.dataset.swing?.split(",").length===4;});
        assert.equal(await p.evaluate(()=>typeof bellContext),"undefined");
        assert(await p.locator("#original-bell").evaluate(el=>{const a=el.getBoundingClientRect(),b=el.closest("figure").getBoundingClientRect();return a.left>=b.left-1&&a.top>=b.top-1&&a.right<=b.right+1&&a.bottom<=b.bottom+1;}));
        await links.nth(3).tap();await p.waitForFunction(()=>document.documentElement.dataset.roomActive==="reader");
        await season("reader","#reader .reader-lamp-scene",[.76,.10,.94,.42],false);
        assert.equal(await p.locator("#darshan .petal-layer .petal").count(),0);
        assert.equal(await p.locator("#original-bell").evaluate(el=>getComputedStyle(el).visibility),"hidden");
        assert.equal(await links.nth(3).getAttribute("aria-current"),"location");
        await p.locator('#reader .reader-entry-actions a.action.primary').tap();
        await p.waitForURL(base+"reader/");
        await p.waitForFunction(()=>!!document.querySelector("#abp-navigation[data-ready]"));
        const direct=p.locator("nav.ll-primary-rail:visible");
        assert.equal(await direct.count(),1);assert.deepEqual(await direct.locator("a").evaluateAll(xs=>xs.map(x=>x.dataset.livingRoom)),["darshan","find","library","reader","panchang","tools"]);
        assert(await direct.locator("a").evaluateAll(xs=>xs.every(el=>{const r=el.getBoundingClientRect(),hit=document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2);return r.width>=44&&r.height>=44&&el.contains(hit);})));
        assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
        await season("reader",".sc-reader-hub-hero .reader-lamp-scene",[.76,.10,.94,.42],false);
        await p.emulateMedia({reducedMotion:"reduce"});
        await p.waitForFunction(()=>!document.querySelector(".hdc-season-layer"));
        await direct.locator('a[data-living-room="darshan"]').tap();await p.waitForURL(base+"#darshan");
        await p.waitForFunction(()=>document.documentElement.dataset.roomActive==="darshan");
        assert.equal(await p.locator("#darshan .petal-layer .petal").count(),0);
        console.log("PASS exact 1280×800 touch horizontal rails, seasonal mask geometry, muted bell and flower/diya, Reader handoff and Darshan return");
      }
      assert.deepEqual(errors,[]);
      console.log("PASS native compact bottom vs desktop rail",JSON.stringify({width,height,touch,text,mode,js,measured}));
    }finally{await context.close();}
  }
  // The Offline Shelf must verify saved bytes on each explicit save/open.
  // This guest fixture poisons only its own temporary cache; it never edits
  // the approved source text, fetches protected media or touches user data.
  const integrityContext=await browser.newContext({viewport:{width:320,height:850},serviceWorkers:"block",reducedMotion:"reduce"});
  try {
    const page=await integrityContext.newPage(), external=[], errors=[],requests=[];
    page.on("pageerror",e=>errors.push(e.message));
    page.on("request",r=>requests.push(r.url()));
    await integrityContext.route("**/*",r=>{
      const req=r.request(),url=req.url();
      if(!url.startsWith(base)){external.push(new URL(url).origin);return r.abort();}
      let path;try{path=decodeURIComponent(new URL(url).pathname);}catch(_){return r.abort();}
      if(req.resourceType()==="media"||/(?:audio|video)\//i.test(req.headers().accept||"")||/\.(?:mp3|wav|ogg|oga|ogv|opus|m4a|m4b|aac|flac|amr|wma|mid|midi|mp4|webm|mov|m4v|avi|mkv|m3u8|mpd)$/i.test(path))return r.abort();
      return r.continue();
    });
    const cacheName="dhc-offline-shelf-v1:"+prefix,relative="assets/reader-offline/bhagavad-gita-chapter-1.txt";
    const chapterUrl=base+relative,shelfUrl=base+"tools/offline-shelf/";
    const approved=readFileSync(resolve(build,relative)),digest=createHash("sha256").update(approved).digest("hex");
    assert((await page.goto(base+"reader/bhagavad-gita/chapter-1/")).ok());
    const save=page.getByRole("button",{name:"Save to Offline Shelf",exact:true});
    await save.waitFor();
    assert.equal(await save.getAttribute("data-sha256"),digest);
    const inspect=()=>page.evaluate(async ([name,url])=>{
      const response=await caches.match(url,{cacheName:name});
      if(!response)return null;
      const body=await response.arrayBuffer(),sha=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",body)),b=>b.toString(16).padStart(2,"0")).join("");
      return {sha,digest:response.headers.get("X-DHC-SHA256"),size:body.byteLength};
    },[cacheName,chapterUrl]);
    const poison=()=>page.evaluate(async ([name,url])=>{
      const cache=await caches.open(name),prior=await cache.match(url);
      const bytes=new Uint8Array(await prior.arrayBuffer());bytes[0]^=1;
      await cache.put(url,new Response(bytes,{headers:prior.headers}));
    },[cacheName,chapterUrl]);
    const good={sha:digest,digest,size:approved.length};
    assert.equal(await inspect(),null,"visiting does not save a chapter");
    await save.click();
    const savedStatus=page.getByText("Bhagavad Gita chapter 1 is saved on your Offline Shelf.");
    await savedStatus.waitFor();
    assert.deepEqual(await inspect(),good);
    await poison();
    const damaged=await inspect();
    assert.equal(damaged.digest,digest);assert.equal(damaged.size,approved.length);assert.notEqual(damaged.sha,digest);
    const repair=page.waitForRequest(r=>r.url()===chapterUrl);
    await save.click();await repair;await savedStatus.waitFor();
    assert.deepEqual(await inspect(),good,"explicit online re-save repairs a same-size damaged copy");
    const requestCount=requests.filter(url=>url===chapterUrl).length;
    await integrityContext.setOffline(true);
    await save.click();await savedStatus.waitFor();
    assert.equal(requests.filter(url=>url===chapterUrl).length,requestCount,"valid re-save needs no network offline");
    assert.deepEqual(await inspect(),good);
    await integrityContext.setOffline(false);
    // Missing-fingerprint fixture is also retained for intentional removal.
    await page.evaluate(async ([name,url])=>
      (await caches.open(name)).put(url,new Response("synthetic unverified copy")),[cacheName,base+"assets/reader-offline/bhagavad-gita-chapter-2.txt"]);
    assert((await page.goto(shelfUrl)).ok());
    await page.getByText(/2 chapters stored/).waitFor();
    await integrityContext.setOffline(true);
    const open=page.getByRole("button",{name:"Open Bhagavad Gita chapter 1",exact:true});
    await open.focus();await page.keyboard.press("Enter");
    await page.locator("[data-offline-text]").waitFor();
    assert.equal(await page.locator("[data-offline-text]").textContent(),approved.toString("utf8"));
    await page.getByRole("button",{name:"Close chapter"}).click();
    assert(await open.evaluate(el=>el===document.activeElement));
    await poison();
    const bad=await inspect();
    assert.equal(bad.digest,digest);assert.notEqual(bad.sha,digest);
    await open.focus();await page.keyboard.press("Enter");
    const rejected=page.getByText("This saved chapter could not be verified. Re-save it online or remove this copy.");
    await rejected.waitFor();
    assert.equal(await page.locator("[data-offline-reading]").isVisible(),false);
    assert.equal(await page.locator("[data-offline-text]").textContent(),"");
    assert.deepEqual(await inspect(),bad,"unverified copy remains available for intentional removal");
    await page.getByRole("button",{name:"Remove Bhagavad Gita chapter 1",exact:true}).click();
    await page.getByText(/1 chapter stored/).waitFor();
    assert.equal(await inspect(),null);
    await page.getByRole("button",{name:"Open Bhagavad Gita chapter 2",exact:true}).click();
    await rejected.waitFor();
    assert.equal(await page.locator("[data-offline-reading]").isVisible(),false);
    assert.equal(await page.locator("[data-offline-text]").textContent(),"");
    assert(await page.evaluate(async ([name,url])=>Boolean(await caches.match(url,{cacheName:name})),[cacheName,base+"assets/reader-offline/bhagavad-gita-chapter-2.txt"]));
    assert.equal(requests.filter(url=>url===chapterUrl).length,requestCount,"offline reading/rejection performs no source re-fetch");
    assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
    console.log("PASS Offline Shelf same-size cache corruption repaired on explicit save, valid offline re-save/read, damaged and missing-digest offline open refused, removable copies and zero source re-fetch");
  } finally {await integrityContext.close();}

  // Exercise the enforced meta policy on actual final Home and Reader pages.
  // Never contact the synthetic external destination; record even an attempted request.
  const cspContext = await browser.newContext({serviceWorkers:"block"});
  try {
    const page = await cspContext.newPage();
    let attemptedExternalForm = 0;
    await page.route("**/*", route => {
      const url = route.request().url();
      if (url.startsWith("https://csp-form-probe.invalid/")) attemptedExternalForm++;
      return url.startsWith(base) ? route.continue() : route.abort();
    });
    for (const suffix of ["", "reader/"]) {
      await page.goto(base + suffix, {waitUntil:"load"});
      const originalUrl = page.url();
      await page.evaluate(() => {
        window.__dhcFormCspBlocked = false;
        document.addEventListener("securitypolicyviolation", event => {
          if (event.effectiveDirective === "form-action" && event.blockedURI.startsWith("https://csp-form-probe.invalid")) window.__dhcFormCspBlocked = true;
        });
        const probe = document.createElement("form");
        probe.action = "https://csp-form-probe.invalid/blocked";
        document.body.append(probe);
        probe.submit();
      });
      await page.waitForFunction(() => window.__dhcFormCspBlocked === true);
      assert.equal(page.url(), originalUrl, suffix + " blocked form did not navigate");
      assert.equal(attemptedExternalForm, 0, suffix + " external submission never reached network");
    }
    // Same-origin native GET remains usable, with no actual data submission.
    await Promise.all([
      page.waitForURL(base + "find/?w=csp-local-fixture"),
      page.evaluate(action => {
        const form = document.createElement("form");
        form.action = action;
        form.method = "get";
        const field = document.createElement("input");
        field.name = "w"; field.value = "csp-local-fixture";
        form.append(field); document.body.append(form); form.submit();
      }, base + "find/")
    ]);
    assert.equal(attemptedExternalForm, 0);
    console.log("PASS native form-action CSP on Home and Reader, same-origin GET retained");
  } finally { await cspContext.close(); }

  // Real deep-link, Enter, cross-room and history journeys with the same
  // artwork geometry. Wait for native fragment scrolling and image decode.
  const visibleShrine = async page => {
    await page.locator("#shrine-plate").waitFor({state:"visible"});
    await page.evaluate(async()=>{
      await document.querySelector("#shrine-plate").decode();
      await document.fonts.ready;
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    });
    return page.evaluate(()=>{
      const art=document.querySelector("#shrine-plate").getBoundingClientRect();
      const header=document.querySelector(".taskbar").getBoundingClientRect();
      return {y:scrollY,art:art.top,header:header.bottom,width:art.width,height:art.height};
    });
  };
  const atRoomTop = (geometry,label)=>{
    assert(geometry.y<=1,label+" should show room from page top: "+JSON.stringify(geometry));
    assert(geometry.art>=geometry.header-1,label+" shrine must be clear of taskbar: "+JSON.stringify(geometry));
  };
  // The installed Android native splash uses the sapphire manifest field.
  // Normal Home first paint remains the approved soft canvas, including no-script,
  // before the saved display preference and data-tone have been applied.
  for(const width of [320,1440]){
    const cold=await browser.newContext({viewport:{width,height:900},serviceWorkers:"block",javaScriptEnabled:false});
    try{
      const cp=await cold.newPage();
      await cp.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.abort());
      await cp.goto(base,{waitUntil:"load"});
      assert.equal(await cp.locator("html").getAttribute("data-tone"),null);
      assert.equal(await cp.locator("body").evaluate(el=>getComputedStyle(el).backgroundColor),"rgb(155, 183, 208)",`Unchanged soft Home first-paint canvas at ${width}px`);
    }finally{await cold.close();}
  }
  for(const width of [320,390,768,1440]){
    for(const largest of [false,true]){
      const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:"block",reducedMotion:"reduce"});
      const page=await context.newPage();
      const errors=[];
      page.on("pageerror",e=>errors.push(e.message));
      await page.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.abort());
      await page.goto(base,{waitUntil:"load"});
      if(largest){
        await page.locator("#screen-comfort").click();
        await page.locator('#screen-comfort-dialog input[value="largest"]').check();
        await page.locator('#screen-comfort-dialog button[type="submit"]').click();
        assert.equal(await page.locator("html").getAttribute("data-comfort"),"largest");
      }
      const label=width+"px "+(largest?"largest":"normal");
      await page.getByRole("link",{name:"Enter Darshan",exact:true}).click();
      await page.waitForURL(base+"#darshan");
      const enter=await visibleShrine(page);
      atRoomTop(enter,label+" Enter");
      assert.equal(await page.evaluate(()=>document.activeElement.id),"udhc-title",label+" Enter focus");
      await page.goto(base+"#darshan",{waitUntil:"load"});
      // Force a full document navigation rather than reusing the same hash.
      await page.reload({waitUntil:"load"});
      if(largest)assert.equal(await page.locator("html").getAttribute("data-comfort"),"largest");
      const direct=await visibleShrine(page);
      atRoomTop(direct,label+" direct");
      for(const dimension of ["art","width","height"])assert(Math.abs(direct[dimension]-enter[dimension])<=2,label+" direct/Enter "+dimension+" parity");
      const tabs=page.getByRole("navigation",{name:"Main navigation",exact:true});
      await tabs.getByRole("link",{name:"Find",exact:true}).click();
      await page.waitForFunction(()=>document.documentElement.dataset.roomActive==="find");
      await tabs.getByRole("link",{name:"Darshan",exact:true}).click();
      await page.waitForURL(base+"#darshan");
      atRoomTop(await visibleShrine(page),label+" cross-room");
      assert.equal(await page.evaluate(()=>document.activeElement.id),"udhc-title",label+" cross-room focus");
      await page.goBack();
      await page.waitForFunction(()=>document.documentElement.dataset.roomActive==="find");
      await page.goForward();
      await page.waitForFunction(()=>document.documentElement.dataset.roomActive==="darshan");
      atRoomTop(await visibleShrine(page),label+" forward");
      assert.deepEqual(errors,[],label+" page errors");
      console.log("PASS Darshan deep-link geometry",label,enter,direct);
      await context.close();
    }
  }
  {
    const noJsDarshan=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,javaScriptEnabled:false,serviceWorkers:"block"});
    await noJsDarshan.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.abort());
    await noJsDarshan.goto(base+"#darshan",{waitUntil:"load"});
    // JS-disabled contexts do not advance page requestAnimationFrame callbacks.
    // Wait for the actual image, then measure the same geometry synchronously.
    await noJsDarshan.locator("#shrine-plate").waitFor({state:"visible",timeout:10000});
    const geometry=await noJsDarshan.evaluate(()=>{
      const image=document.querySelector("#shrine-plate");
      const art=image.getBoundingClientRect(),header=document.querySelector(".taskbar").getBoundingClientRect();
      return {y:scrollY,art:art.top,header:header.bottom,width:art.width,height:art.height,complete:image.complete,naturalWidth:image.naturalWidth};
    });
    assert(geometry.complete&&geometry.naturalWidth>0,"noJS artwork decoded");
    atRoomTop(geometry,"noJS direct");
    console.log("PASS noJS Darshan deep-link geometry",geometry);
    await noJsDarshan.close();
  }
  {
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:"reduce",serviceWorkers:"block"});
    await page.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.abort());
    for(const route of ["about/","legal/privacy/","tools/recitation-studio/"]){
      await page.goto(base+route,{waitUntil:"domcontentloaded"});
      const nav=page.locator(".md-nav--secondary").filter({has:page.locator(".md-nav__title")});
      assert.equal(await nav.count(),1,route);
      const title=nav.locator(".md-nav__title");
      assert(await title.isVisible(),route+" title remains visible");
      assert.equal(await title.evaluate(el=>el.tagName),"DIV");
      assert.equal((await title.innerText()).trim(),await nav.getAttribute("aria-label"),route+" localized title retained");
      const link=nav.locator("a").first();
      const href=await link.getAttribute("href");
      const target=new URL(href,page.url()), current=new URL(page.url());
      assert(target.origin===current.origin&&target.pathname===current.pathname&&target.search===current.search&&target.hash,route+" same-document TOC fragment");
      await link.focus();
      assert(await link.evaluate(el=>document.activeElement===el),route+" genuine TOC keyboard focus");
      await page.keyboard.press("Enter");
      // Same-document navigation can settle asynchronously after keyboard input.
      // A missing or wrong anchor must still fail, with a bounded wait.
      await page.waitForURL(url=>url.origin===target.origin&&url.pathname===target.pathname&&url.search===target.search&&decodeURIComponent(url.hash)===decodeURIComponent(target.hash),{timeout:5000,waitUntil:"commit"});
      assert.equal(decodeURIComponent(new URL(page.url()).hash),decodeURIComponent(target.hash),route+" real TOC keyboard navigation");
      assert(await page.evaluate(hash=>!!document.getElementById(decodeURIComponent(hash.slice(1))),target.hash),route+" anchor retained");
    }
    await page.goto(base+"assets/scripture-companion/recitation-studio.html",{waitUntil:"load"});
    const count=page.locator("#count");
    await count.click();
    assert.match(await page.locator("#progress").innerText(),/1 of /,"local recitation still works");
    await page.locator("#reset").click();
    assert.match(await page.locator("#progress").innerText(),/0 of /,"local reset still works");
    await page.close();
  }

  for (const width of [320,390,1440]) {
    const p = await browser.newPage({viewport:{width,height:900}, serviceWorkers:"block"});
    const errors=[];
    p.on("pageerror", e=>errors.push(e.message));
    await p.route("**/*", r=>r.request().url().startsWith(base) ? r.continue() : r.abort());
    await p.goto(base,{waitUntil:"domcontentloaded"});
    {
    // Check metadata on the final literal Home, not the superseded MkDocs homepage.
    const canonical="https://ashishbharani.github.io/devotional/";
    const title="Divine Hindu Cosmos";
    const description="Sacred texts, devotional works and local Hindu calendar.";
    const image=canonical+"assets/living-light/31adb186ec68cff4.png";
    const alt="Divine Hindu Cosmos temple gateway emblem";
    assert.equal(await p.title(),title);
    const canon=p.locator('head link[rel="canonical"]');
    assert.equal(await canon.count(),1);
    assert.equal(await canon.getAttribute('href'),canonical);
    for(const [attribute,key,value] of [
      ['property','og:type','website'],['property','og:site_name',title],['property','og:title',title],
      ['property','og:description',description],['property','og:url',canonical],['property','og:image',image],
      ['property','og:image:width','256'],['property','og:image:height','256'],['property','og:image:alt',alt],
      ['name','referrer','strict-origin-when-cross-origin'],['http-equiv','Content-Security-Policy',ordinaryCsp],
      ['name','description',description],['name','twitter:card','summary'],['name','twitter:title',title],
      ['name','twitter:description',description],['name','twitter:image',image],['name','twitter:image:alt',alt]
    ]){
      const tag=p.locator(`head meta[${attribute}="${key}"]`);
      assert.equal(await tag.count(),1,key);
      assert.equal(await tag.getAttribute('content'),value,key);
    }
    const schema=p.locator('head script[type="application/ld+json"]');
    assert.equal(await schema.count(),1);
    assert.deepEqual(JSON.parse(await schema.textContent()),{
      '@context':'https://schema.org','@type':'WebPage',name:title,url:canonical
    });
    const manifest=await p.evaluate(async()=>{
      const response=await fetch(document.querySelector('link[rel="manifest"]').href);
      if(!response.ok)throw new Error('Manifest fetch failed');
      return response.json();
    });
    assert.equal(manifest.theme_color,'#aebed1');
    assert.equal(manifest.background_color,'#0a2050');
    assert.equal(manifest.name,title);
    assert.equal(manifest.short_name,title);
    assert.equal(manifest.id,'/devotional/');
    assert.equal(manifest.start_url,'/devotional/');
    assert.equal(manifest.scope,'/devotional/');
    assert.equal(manifest.display,'standalone');
    assert.deepEqual(manifest.icons,[
      {src:'assets/images/hdc-brand/pwa-sapphire-192-31adb186-v2.png',sizes:'192x192',type:'image/png',purpose:'any'},
      {src:'assets/images/hdc-brand/pwa-sapphire-512-31adb186-v2.png',sizes:'512x512',type:'image/png',purpose:'any'},
      {src:'assets/images/hdc-brand/pwa-sapphire-maskable-192-31adb186-v2.png',sizes:'192x192',type:'image/png',purpose:'maskable'},
      {src:'assets/images/hdc-brand/pwa-sapphire-maskable-512-31adb186-v2.png',sizes:'512x512',type:'image/png',purpose:'maskable'}
    ]);
    assert.deepEqual(await p.locator('head link[rel="icon"]').evaluateAll(icons=>icons.map(icon=>icon.getAttribute('href'))),[
      'assets/images/hdc-brand/favicon-sapphire-48-31adb186-v2.png',
      'assets/images/hdc-brand/pwa-sapphire-192-31adb186-v2.png'
    ]);
    assert.equal(await p.locator('head link[rel="apple-touch-icon"]').getAttribute('href'),
      'assets/images/hdc-brand/apple-touch-sapphire-180-31adb186-v2.png');
    }
    assert(await p.locator("html[data-living-light-home]").isVisible());
    assert(await p.locator("#ghat-home-title").isVisible());
    // All sanctuary doors have one intact, consistently proportioned thumbnail.
    const tiles=p.locator('.atlas-tile .atlas-thumb');
    assert.equal(await tiles.count(),5);
    for(const tile of await tiles.all()){
      await tile.scrollIntoViewIfNeeded();
      assert.equal(await tile.locator('img').count(),1);
      assert(await tile.locator('img').evaluate(async img=>{await img.decode();return img.naturalWidth>0&&getComputedStyle(img).objectFit==='contain';}));
      assert(await tile.evaluate(el=>{const r=el.getBoundingClientRect();return Math.abs(r.width/r.height-16/9)<.04;}),`Consistent complete atlas thumbnail at ${width}px`);
    }
    const libraryThumb=p.locator('.atlas-library .atlas-thumb img');
    assert.deepEqual(await libraryThumb.evaluate(img=>[img.naturalWidth,img.naturalHeight]),[480,320]);
    assert.match(await libraryThumb.getAttribute('src'),/dhc-library-atlas-cd4788ae874d7b78[.]webp$/);
    await p.getByRole("link",{name:"Enter Darshan",exact:true}).click();
    await p.locator("#darshan").waitFor({state:"visible"});
    assert.match(await p.locator(".temple-copy>p").nth(1).innerText(),/Take a quiet moment with Shri Ganesha/);
    for (const [id,name] of [["diya","Light the diyas"],["temple-bell","Ring the bells"],["offer-flowers","Offer flowers"]])
      assert.equal((await p.locator("#"+id).innerText()).trim(),name);
    const hero = p.locator(".temple-shot img");
    await hero.evaluate(async e=>{await e.decode()});
    assert.equal(await hero.evaluate(e=>e.naturalWidth),1672);
    assert.equal(await p.locator('link[rel=manifest]').getAttribute("href"),"manifest.webmanifest");
    for (const mode of ["soft","dark"]) {
      if (mode==="dark") {
        await p.locator("#screen-comfort").click();
        await p.locator("#light-mode").click();
        await p.keyboard.press("Escape");
      }
      for (const key of ["darshan","find","library","reader","panchang"]) {
        await p.locator('.tabs a[href="#'+key+'"]').click();
        await p.waitForFunction(k=>document.documentElement.dataset.roomActive===k,key);
        assert.equal(await p.locator('.tabs a[aria-current]').getAttribute("href"),"#"+key);
        assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+" "+mode+" "+key);
        if(['find','library','panchang'].includes(key)){
          const eyebrow=p.locator('#'+key+' .gal-copy > .eyebrow');
          assert(await eyebrow.evaluate(el=>{const s=getComputedStyle(el);return s.backgroundColor!=='rgba(0, 0, 0, 0)'&&s.textShadow==='none';}),`Readable chamber lettering ${width}/${mode}/${key}`);
          if(key==='panchang'&&mode==='soft')assert(await p.locator('#panchang .gal-copy > .archive-mark').evaluate(el=>getComputedStyle(el).backgroundColor!=='rgba(0, 0, 0, 0)'),`Readable calendar subtitle ${width}`);
        }
      }
      for(const room of ["library","panchang"]){
        await p.locator('.taskbar .brand').click();
        await p.waitForFunction(()=>document.documentElement.dataset.roomActive==='welcome');
        await p.locator('#welcome [data-room-link="'+room+'"]').click();
        await p.waitForURL(base+"#"+room);
        await p.waitForFunction(k=>document.documentElement.dataset.roomActive===k,room);
        const roomLinks=p.locator('[data-room-link="'+room+'"]');
        assert(await roomLinks.count()>=3,room+" gateway links missing");
        assert(await roomLinks.evaluateAll((es,room)=>es.every(a=>a.hash==="#"+room&&new URL(a.href).pathname===location.pathname),room));
        await p.locator('.taskbar .brand').click();
        await p.waitForFunction(()=>document.documentElement.dataset.roomActive==='welcome');
        await p.locator('.atlas-tile[data-room-link="'+room+'"]').click();
        await p.waitForURL(base+"#"+room);
        await p.waitForFunction(k=>document.documentElement.dataset.roomActive===k,room);
        assert(await p.locator('#'+room+' .feature-art img').isVisible());
      }
      const panchangAction=p.locator('#panchang .gal-copy .action.primary');
      assert.equal(await panchangAction.getAttribute("href"),"./panchang/");
      await panchangAction.click();
      await p.waitForURL(base+"panchang/");
      assert(await p.locator('#abp-panchang-location-full').count());
      await p.goBack();
      await p.waitForURL(base+"#panchang");
      await p.waitForFunction(()=>document.documentElement.dataset.roomActive==='panchang');
      const library=p.getByRole("navigation",{name:"Main navigation",exact:true}).getByRole("link",{name:"Library",exact:true});
      assert.equal(await library.getAttribute("href"),"#library");
      await library.press("Enter");
      await p.waitForURL(base+"#library");
      await p.waitForFunction(()=>document.documentElement.dataset.roomActive==='library');
      const libraryAction=p.locator('#library .gal-copy .action.primary');
      assert.equal(await libraryAction.getAttribute("href"),"./library/");
      await libraryAction.click();
      await p.waitForURL(base+"library/");
      await p.locator('[data-hdc-library]').waitFor({state:'visible'});
      assert.equal(await p.locator('.abp-book').count(),54,'canonical Library shelf inventory');
      mkdirSync("work/visual-route-proof",{recursive:true});
      await p.screenshot({path:"work/visual-route-proof/library-"+width+"-"+mode+".png"});
      await p.goBack();
      await p.waitForURL(base+"#library");
      await p.waitForFunction(()=>document.documentElement.dataset.roomActive==='library');
      await p.goForward();
      await p.waitForURL(base+"library/");
      await p.locator('[data-hdc-library]').waitFor({state:'visible'});
      await p.goBack();
      await p.waitForURL(base+"#library");
      await p.goBack();
      await p.waitForURL(base+"#panchang");
      const tools=p.getByRole("navigation",{name:"Main navigation",exact:true}).getByRole("link",{name:"Tools",exact:true});
      assert.equal(await tools.getAttribute("href"),"./tools/");
      assert.equal(await tools.getAttribute("aria-current"),null);
      const placement=await tools.evaluate(el=>{
        const nav=el.closest("nav.tabs"),header=nav.closest("header.taskbar"),box=el.getBoundingClientRect(),rail=nav.getBoundingClientRect(),style=getComputedStyle(nav);
        const hit=document.elementFromPoint(box.left+box.width/2,box.top+box.height/2);
        return {box:box.toJSON(),rail:rail.toJSON(),headerBottom:header.getBoundingClientRect().bottom,position:style.position,bottomInset:parseFloat(style.bottom),viewportWidth:document.documentElement.clientWidth,viewportHeight:innerHeight,compact:matchMedia("(max-width: 1199px), (max-height: 599px) and (any-pointer: coarse)").matches,hit:el.contains(hit)};
      });
      const {box,rail}=placement,detail=JSON.stringify({width,mode,placement});
      assert(box.width>=44&&box.height>=44&&box.y>=0&&box.x>=0&&box.right<=placement.viewportWidth&&box.bottom<=placement.viewportHeight&&placement.hit,detail);
      assert.equal(placement.compact,width<=1199,detail);
      if(placement.compact){
        // Owner-approved mobile/tablet bottom rail, not the former top strip.
        assert(placement.position==="fixed"&&rail.x>=0&&rail.right<=placement.viewportWidth&&rail.bottom<=placement.viewportHeight&&rail.y>placement.headerBottom,detail);
        assert(placement.viewportHeight-rail.bottom>=6&&Math.abs(placement.viewportHeight-rail.bottom-placement.bottomInset)<=1,detail);
        assert(box.x>=rail.x&&box.right<=rail.right&&box.y>=rail.y&&box.bottom<=rail.bottom,detail);
      }else{
        // Desktop retains the original top-strip target contract.
        assert(placement.position!=="fixed"&&box.bottom<=170&&rail.bottom<=placement.headerBottom+1,detail);
      }
      console.log("PASS Tools native taskbar placement",width,mode,detail);
      await tools.focus();
      await p.keyboard.press("Enter");
      await p.waitForURL(base+"tools/");
      assert(await p.getByRole("navigation",{name:"Site tools",exact:true}).isVisible());
      const toolsQuality=await p.evaluate(()=>{
        const box=e=>e.getBoundingClientRect();
        const intro=document.querySelector('.dhc-tools-intro');
        const heading=document.querySelector('.dhc-tools-chamber h1'),copy=intro.querySelector('p'),update=intro.querySelector('a'),art=document.querySelector('.dhc-chamber-art-bay');
        const summary=document.querySelector('#help-me-choose > summary');
        const st=getComputedStyle(summary),rgb=v=>v.match(/[\d.]+/g).slice(0,3).map(Number),lum=v=>rgb(v).map(c=>{c/=255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;}).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
        const h=box(heading),c=box(copy),u=box(update),a=box(summary),image=box(art),fg=lum(st.color),bg=lum(st.backgroundColor);
        return {h:h.toJSON(),c:c.toJSON(),u:u.toJSON(),a:a.toJSON(),image:image.toJSON(),contrast:(Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05),background:st.backgroundColor,copyFont:getComputedStyle(copy).fontWeight};
      });
      assert(toolsQuality.c.y>=toolsQuality.h.y+toolsQuality.h.height-1,`Tools copy below heading ${width}/${mode}`);
      assert(Math.abs(toolsQuality.h.x-toolsQuality.c.x)<2,`Tools title and copy aligned ${width}/${mode}`);
      // The approved chamber places its update beside no separate card: the
      // CTA follows the guidance, and the actual artwork occupies its own bay.
      assert(toolsQuality.u.y>=toolsQuality.c.y+toolsQuality.c.height-1,`Tools update follows copy ${width}/${mode}`);
      if(width<761)assert(toolsQuality.image.y+toolsQuality.image.height<=toolsQuality.h.y+1,`Mobile Tools artwork above heading ${width}/${mode}`);
      else assert(toolsQuality.image.x>=toolsQuality.c.x+toolsQuality.c.width-1,`Desktop Tools artwork to right of copy ${mode}`);
      assert(toolsQuality.u.height>=44&&toolsQuality.a.height>=44&&toolsQuality.contrast>=4.5,`Tools links and disclosure usable ${width}/${mode}: ${JSON.stringify(toolsQuality)}`);
      assert.notEqual(toolsQuality.background,'rgb(255, 255, 255)','No bright white disclosure in either theme');
      assert.equal(toolsQuality.copyFont,'400','Guidance prose does not compete with its heading');
      assert(await p.locator('#help-me-choose > summary').evaluate(e=>parseFloat(getComputedStyle(e).borderTopLeftRadius)>0),'Closed Help corners are aligned with the card');
      assert(await p.locator('#dhc-tools-query').evaluate(e=>parseFloat(getComputedStyle(e).fontSize)>=16),'Tools search input is comfortably readable');
      assert(await p.locator('#dhc-tools-query+button').evaluate(e=>parseFloat(getComputedStyle(e).fontSize)>=16),'Tools search button is comfortably readable');
      const help=p.locator('#help-me-choose');await help.locator('summary').focus();await p.keyboard.press('Enter');assert.equal(await help.evaluate(e=>e.open),true);await p.keyboard.press('Enter');assert.equal(await help.evaluate(e=>e.open),false);
      await p.goto(base,{waitUntil:"domcontentloaded"});
    }
    await p.goto(base+'find/');
    const findInput=p.locator('#abp-q');assert.equal(await findInput.evaluate(e=>e.matches(':invalid')),false);assert.notEqual(await findInput.evaluate(e=>getComputedStyle(e).borderTopColor),'rgb(121, 13, 32)','Pristine Find field uses the approved neutral palette');
    await p.goto(base+'reader/');const verseIndex=p.locator('[data-reader-verse-index]');await verseIndex.waitFor({state:'visible'});
    for(const control of await verseIndex.locator('select,button').all())assert(await control.evaluate(e=>{const s=getComputedStyle(e);return e.getBoundingClientRect().height>=44&&parseFloat(s.fontSize)>=16;}),`Verse picker has readable touch targets at ${width}px`);
    await verseIndex.locator('[data-reader-index-group]').selectOption('gita-2-1');await verseIndex.locator('[data-reader-index-passage]').selectOption('47');await verseIndex.locator('button').click();await p.waitForURL(base+'reader/bhagavad-gita/chapter-2/#gita-2-47');
    await p.goto(base+"reader/bhagavad-gita/chapter-1/",{waitUntil:"domcontentloaded"});
    const firstVerse=p.locator("#gita-1-1 .hdc-verse");
    assert.match(await firstVerse.textContent(),/धर्मक्षेत्रे/);
    const firstBox=await firstVerse.boundingBox(), toolsBox=await p.locator("[data-bookmark]").boundingBox();
    assert(firstBox && toolsBox && firstBox.y<toolsBox.y && firstBox.y<900, `verse before controls at ${width}px`);
    await p.getByRole("link",{name:"Jump to first passage",exact:true}).press("Enter");
    await p.waitForURL(base+"reader/bhagavad-gita/chapter-1/#gita-1-1");
    await p.goto(base+"hindu-calendar/",{waitUntil:"domcontentloaded"});
    const monthNav=await p.locator(".abp-panchang__monthnav").boundingBox();
    const location=await p.locator("#monthly-calendar-location").boundingBox();
    assert(monthNav && location && monthNav.y<location.y && monthNav.y<800, `month controls before settings at ${width}px`);
    assert.equal(await p.locator(".sc-room-layout.sc-room-gateway").count(),0);
    assert.equal(await p.locator(".sc-room-layout .sc-room-rail .sc-rail-art").count(),1,"monthly scene is retained as a rail");
    // Primary navigation consistently opens the animated threshold; its
    // explicit full-app action preserves the one canonical destination.
    // The full Panchang app uses replaceState to persist its selected civil
    // date. With the ES-module MIME fixed it no longer remains a bare URL.
    // Require the exact settled route, exactly one valid date, and the
    // actual date input; do not accept a wrong path or arbitrary query.
    const settledPanchangURL=async ()=>{
      await p.waitForFunction(expected=>{
        const view=document.querySelector('[data-panchang-view="full"]');
        const date=view?.querySelector('[data-panchang-date]')?.value;
        const url=new URL(expected);
        if(!date||!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
        url.searchParams.set('date',date);
        return view.dataset.panchangReady==='ready'&&
          view.querySelector('[data-panchang-status]')?.dataset.state==='ready'&&
          location.href===url.href;
      },base+'panchang/');
      const date=await p.locator('[data-panchang-view="full"] [data-panchang-date]').inputValue();
      const expected=new URL(base+'panchang/');
      expected.searchParams.set('date',date);
      assert.equal(p.url(),expected.href);
      return expected.href;
    };
    for(const path of ['find/','reader/','panchang/','tools/','reader/bhagavad-gita/chapter-1/','categories/01-deities-sub-deities-and-divine-forms/']){
      for(const room of ['library','panchang']){
        await p.goto(base+path,{waitUntil:'domcontentloaded'});
        const originURL=path==='panchang/'?await settledPanchangURL():base+path;
        const link=p.locator('a[data-living-room="'+room+'"]:visible').first();
        await p.waitForFunction(k=>[...document.querySelectorAll('a[data-living-room="'+k+'"]')].some(a=>a.getClientRects().length&&a.hash==='#'+k),room);
        assert.equal(await link.evaluate(a=>a.href),base+"#"+room);
        assert.equal(await link.getAttribute('target'),'_self');
        await link.press("Enter");
        await p.waitForURL(base+"#"+room);
        await p.waitForFunction(k=>document.documentElement.dataset.roomActive===k,room);
        const action=p.locator('#'+room+' .gal-copy .action.primary');
        assert.equal(await action.getAttribute('href'),'./'+room+'/');
        await action.click();
        if(room==='library'){
          await p.waitForURL(base+room+'/');
          await p.locator('[data-hdc-library]').waitFor({state:'visible'});
          assert.equal(await p.locator('.abp-book').count(),54);
        }else {
          await settledPanchangURL();
          assert(await p.locator('#abp-panchang-location-full').count());
        }
        await p.goBack();await p.waitForURL(base+"#"+room);
        await p.waitForFunction(k=>document.documentElement.dataset.roomActive===k,room);
        await p.goBack();await p.waitForURL(originURL);
        if(path==='panchang/') {
          assert.equal(await settledPanchangURL(),originURL,'Back preserves the initial Panchang civil date');
          console.log('PASS exact dated Panchang Back route',width,room,originURL);
        }
      }
    }
    assert.deepEqual(errors,[]);
    await p.close();
  }

  // Real mobile/desktop framebuffer proof; do not paint unrelated shrine pixels.
  mkdirSync("work/visual-route-proof",{recursive:true});
  for(const width of [390,1440]){
    const bell=await browser.newPage({viewport:{width,height:900},hasTouch:width<600,serviceWorkers:"block"});
    const errors=[];bell.on("pageerror",e=>errors.push(e.message));
    await bell.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.abort());
    await bell.goto(base+"#darshan",{waitUntil:"domcontentloaded"});
    atRoomTop(await visibleShrine(bell),"bell framebuffer "+width);
    const canvas=bell.locator("#original-bell");
    assert.equal(await canvas.evaluate(c=>getComputedStyle(c).visibility),"hidden");
    const shrinePixels=()=>bell.locator("#shrine-plate").evaluate(img=>{
      const c=document.createElement("canvas");c.width=img.naturalWidth;c.height=img.naturalHeight;
      c.getContext("2d").drawImage(img,0,0);return c.toDataURL();
    });
    const baseline=await shrinePixels();
    await bell.screenshot({path:"work/visual-route-proof/bell-"+width+"-neutral.png"});
    await bell.evaluate(()=>{document.documentElement.removeAttribute("data-still");document.documentElement.removeAttribute("data-gentle-motion");});
    await bell.waitForFunction(()=>{const button=document.getElementById("temple-bell");return button?.dataset.bellPreparation==="ready"&&!button.disabled&&!button.hasAttribute("aria-busy");});
    await bell.evaluate(()=>ringOriginalBell());
    await bell.waitForFunction(()=>{const c=document.querySelector("#original-bell");return getComputedStyle(c).visibility==="visible"&&c.dataset.swing?.split(",").length===4;});
    const frame=await canvas.evaluate(c=>{
      const d=c.getContext("2d").getImageData(0,0,c.width,c.height).data;
      let outside=0,painted=0;for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(d[(y*c.width+x)*4+3]){painted++;if(x>=220&&x<910)outside++;}
      return {outside,painted,angle:c.dataset.swing.split(",").map(Number)};
    });
    assert.equal(frame.outside,0,"central non-bell area transparent");
    assert(frame.painted>0&&frame.angle.length===4&&frame.angle.every(x=>Math.abs(x)<=.0321),JSON.stringify(frame));
    const firstPixels=await canvas.evaluate(c=>c.toDataURL());
    await bell.waitForFunction(first=>document.querySelector("#original-bell").toDataURL()!==first,firstPixels);
    const filmWitness=await bell.evaluate(()=>({width:bellFilm.video.videoWidth,height:bellFilm.video.videoHeight,duration:bellFilm.video.duration,muted:bellFilm.video.muted,mode:bellCanvas.dataset.filmMode,transform:shot.style.transform}));
    assert.equal(filmWitness.width,776);assert.equal(filmWitness.height,332);
    assert(Math.abs(filmWitness.duration-8)<.08&&filmWitness.muted&&filmWitness.mode==="normal"&&filmWitness.transform.includes("scale("),JSON.stringify(filmWitness));
    await bell.screenshot({path:"work/visual-route-proof/bell-"+width+"-moving.png"});
    await bell.evaluate(()=>document.documentElement.setAttribute("data-gentle-motion",""));
    await bell.waitForFunction(()=>document.querySelector("#original-bell")?.dataset.filmMode==="gentle"&&document.querySelector("#original-bell")?.dataset.swing?.split(",").every(x=>Math.abs(+x)<=.0096));
    await bell.waitForFunction(()=>{const c=document.querySelector("#original-bell");return getComputedStyle(c).visibility==="hidden"&&!c.dataset.swing;},undefined,{timeout:10000});
    assert.equal(await shrinePixels(),baseline,"neutral/final shrine pixels exact");
    assert(await bell.evaluate(()=>!shotSaved&&!cinemaDust&&bellFilm.video.paused&&!bellCanvas.dataset.filmMode),"cinematic stage restored and film paused");
    await bell.screenshot({path:"work/visual-route-proof/bell-"+width+"-restored.png"});
    await bell.evaluate(()=>{document.documentElement.setAttribute("data-still","");ringOriginalBell();});
    assert.equal(await canvas.evaluate(c=>getComputedStyle(c).visibility),"hidden","still mode has no motion");
    await bell.evaluate(()=>document.documentElement.removeAttribute("data-still"));
    await bell.waitForFunction(()=>{const button=document.getElementById("temple-bell");return button?.dataset.bellPreparation==="ready"&&!button.disabled&&!button.hasAttribute("aria-busy");});
    await bell.evaluate(()=>ringOriginalBell());
    await bell.waitForFunction(()=>document.querySelector("#original-bell")?.dataset.swing);
    await bell.locator('.tabs a[href="#find"]').click();
    await bell.waitForFunction(()=>{const c=document.querySelector("#original-bell");return !c.dataset.swing&&getComputedStyle(c).visibility==="hidden";});
    assert.deepEqual(errors,[]);
    assert(await bell.evaluate(()=>!shotSaved&&!cinemaDust&&bellFilm.video.paused&&!bellCanvas.dataset.filmMode),"offscreen film paused and camera restored");
    await bell.close();
    console.log("PASS source-preserving bell framebuffer, gentle/still motion and interruption",width,JSON.stringify(frame));
  }

  // A same-size but corrupted generated visual film must never become ready.
  // This route serves only the exact independently pinned, video-only files.
  const corruptBell=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,serviceWorkers:"block"});
  const corruptRequests=[];
  await corruptBell.route("**/*",async r=>{
    const q=r.request();
    if(isExactSilentBellFetch(q,base)){
      const file=new URL(q.url()).pathname.split("/").pop();
      const bytes=Buffer.from(readFileSync(resolve(build,"assets/living-light",file)));
      bytes[Math.floor(bytes.length/2)]^=1;corruptRequests.push(file);
      return r.fulfill({status:200,contentType:file.endsWith(".webm")?"video/webm":"video/mp4",body:bytes});
    }
    return q.url().startsWith(base)&&q.resourceType()!=="media"&&!/\.(?:mp3|wav|ogg|m4a|aac|flac|mp4|webm)(?:$|\?)/i.test(q.url())?r.continue():r.abort();
  });
  await corruptBell.goto(base+"#darshan",{waitUntil:"domcontentloaded"});
  await corruptBell.waitForFunction(()=>document.getElementById("temple-bell")?.dataset.bellPreparation==="unavailable");
  // Exercise the actual redundant same-source load event after integrity rejection.
  await corruptBell.evaluate(()=>{const p=document.querySelector("#shrine-plate");p.dispatchEvent(new Event("load"));p.dispatchEvent(new Event("load"));});
  await corruptBell.waitForTimeout(350);
  assert.equal(corruptRequests.length,1,"only one generated film attempt; no cutout fallback or duplicate-source retry");
  assert.equal(await corruptBell.locator("#temple-bell").getAttribute("data-bell-preparation"),"unavailable");
  assert(await corruptBell.evaluate(()=>{ringOriginalBell();return !bellFilm&&!shotSaved&&getComputedStyle(bellCanvas).visibility==="hidden"&&!ring.disabled;}),"tampered film leaves original artwork and offering available");
  await corruptBell.close();
  console.log("PASS actual same-size silent film tamper rejected without cutout fallback");

  // Lifecycle regression: use the actual route handlers, but inject only a
  // deferred promise and inert graph nodes. No audible signal/media is created.
  const bellLife=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,serviceWorkers:"block"});
  await bellLife.route("**/*",r=>{const q=r.request();return isExactSilentBellFetch(q,base)||q.url().startsWith(base)&&q.resourceType()!=="media"&&!/\.(?:mp3|wav|ogg|m4a|aac|flac|mp4|webm)(?:$|\?)/i.test(q.url())?r.continue():r.abort();});
  await bellLife.goto(base+"#darshan",{waitUntil:"domcontentloaded"});
  await bellLife.waitForFunction(()=>{const b=document.getElementById("temple-bell");return b?.dataset.bellPreparation==="ready"&&!b.disabled;});
  const lifecycle=await bellLife.evaluate(async()=>{
    const original={schedule:scheduleBellQuartet,visual:ringOriginalBell,context:bellContext,hidden:Object.getOwnPropertyDescriptor(document,"hidden")};
    let hidden=false,deferred,audioStarts=0,visualStarts=0,connected=0;
    Object.defineProperty(document,"hidden",{configurable:true,get:()=>hidden});
    scheduleBellQuartet=()=>{
      audioStarts++;connected++;
      const inert={disconnect(){}};
      return {master:inert,compressor:inert,output:{disconnect(){connected--;},gain:{cancelScheduledValues(){},setTargetAtTime(){}}},positions:[]};
    };
    ringOriginalBell=()=>{visualStarts++;};
    function begin(){
      if(!bellReady()||!bellRouteVisible()||ring.disabled||bellVisualStill())throw Error("Bell not ready for lifecycle test");
      latestRing=0;
      bellContext={state:"running",currentTime:1,destination:{},resume:()=>new Promise(resolve=>{deferred=resolve;})};
      ring.click();
      if(typeof deferred!=="function")throw Error("Deferred bell action not started");
    }
    async function settle(){
      const resolve=deferred;deferred=null;resolve();
      for(let i=0;i<7;i++)await Promise.resolve();
    }
    function visibility(value){hidden=value;document.dispatchEvent(new Event("visibilitychange"));}
    function snapshot(){return {audioStarts,visualStarts,active:!!activeBellAudio,connected};}
    function reset(){stopBellAudio(true);if(connected!==0)throw Error("Bell graph still connected");audioStarts=0;visualStarts=0;}
    async function navigate(hash){
      if(location.hash===hash)return;
      const changed=new Promise(resolve=>window.addEventListener("hashchange",resolve,{once:true}));
      location.hash=hash;await changed;
    }
    try{
      const result={};
      begin();visibility(true);visibility(false);await settle();result.hiddenPending=snapshot();reset();
      begin();await settle();visibility(true);result.hiddenActive=snapshot();visibility(false);reset();
      begin();window.dispatchEvent(new Event("pagehide"));window.dispatchEvent(new Event("pageshow"));await settle();result.pagehidePending=snapshot();reset();
      begin();await settle();window.dispatchEvent(new Event("pagehide"));result.pagehideActive=snapshot();window.dispatchEvent(new Event("pageshow"));reset();
      begin();await settle();begin();await settle();visibility(true);result.retiringActive=snapshot();visibility(false);reset();
      begin();await settle();await navigate("#main");result.darshanSkipHash=snapshot();
      await navigate("");result.clearHash=snapshot();reset();
      await navigate("#darshan");
      begin();await navigate("#find");await navigate("#darshan");await settle();result.routePending=snapshot();
      return result;
    }finally{
      stopBellAudio(true);scheduleBellQuartet=original.schedule;ringOriginalBell=original.visual;bellContext=original.context;
      if(original.hidden)Object.defineProperty(document,"hidden",original.hidden);else delete document.hidden;
    }
  });
  for(const key of ["hiddenPending","pagehidePending","routePending"])
    assert.deepEqual(lifecycle[key],{audioStarts:0,visualStarts:0,active:false,connected:0},key+" cannot resurrect a cancelled offering");
  for(const key of ["hiddenActive","pagehideActive","clearHash"])
    assert.deepEqual(lifecycle[key],{audioStarts:1,visualStarts:1,active:false,connected:0},key+" stops active audio and motion");
  assert.deepEqual(lifecycle.retiringActive,{audioStarts:2,visualStarts:2,active:false,connected:0},"offscreen disconnects active and retiring graphs");
  assert.deepEqual(lifecycle.darshanSkipHash,{audioStarts:1,visualStarts:1,active:true,connected:1},"same-room skip hash preserves the current offering");
  console.log("PASS deferred/active bell lifecycle, visibility and page events (synthetic), native route handoffs (no audio output)");
  // Use native live page DOM and route listeners, with no media access.
  // A hidden/away page must not resume a pending flower or lamp sequence.
  const offeringLife=await bellLife.evaluate(async()=>{
    const originalHidden=Object.getOwnPropertyDescriptor(document,"hidden");
    let hidden=false;
    Object.defineProperty(document,"hidden",{configurable:true,get:()=>hidden});
    function visibility(value){hidden=value;document.dispatchEvent(new Event("visibilitychange"));}
    function snapshot(){return {lit:shrine.querySelectorAll(".wick-flame.is-lit").length,pressed:lamp.getAttribute("aria-pressed"),pending:lampTimers.length,active:offeringActive,petals:petals.children.length,status:words.textContent};}
    function start(flowers=true){
      if(lamp.getAttribute("aria-pressed")==="true")lamp.click();
      latestFlowerStart=-Infinity;
      lamp.click();if(flowers)offerButton.click();
      return snapshot();
    }
    async function navigate(hash){
      if(location.hash===hash)return;
      const changed=new Promise(resolve=>window.addEventListener("hashchange",resolve,{once:true}));
      location.hash=hash;await changed;
    }
    const pagehide=()=>window.dispatchEvent(new Event("pagehide"));
    const pageshow=()=>window.dispatchEvent(new Event("pageshow"));
    try{
      const result={};
      result.started=start();pagehide();result.pagehide=snapshot();pageshow();
      await new Promise(resolve=>setTimeout(resolve,1000));result.returned=snapshot();
      start();visibility(true);result.hidden=snapshot();visibility(false);
      start();await navigate("#main");result.skip=snapshot();await navigate("");result.clearHash=snapshot();
      await navigate("#darshan");start();await navigate("#find");result.find=snapshot();await navigate("#darshan");
      start(false);words.textContent="A newer ritual announcement.";pagehide();result.newerStatus=snapshot();pageshow();
      return result;
    }finally{
      if(lamp.getAttribute("aria-pressed")==="true")lamp.click();
      stopShower();hidden=false;
      if(originalHidden)Object.defineProperty(document,"hidden",originalHidden);else delete document.hidden;
    }
  });
  assert(offeringLife.started.lit>0&&offeringLife.started.lit<24&&offeringLife.started.pending>0&&offeringLife.started.active&&offeringLife.started.petals>0,"actual in-room lamp and flower sequences begin");
  for(const key of ["pagehide","returned","hidden","clearHash","find"])
    assert.deepEqual(offeringLife[key],{lit:24,pressed:"true",pending:0,active:false,petals:0,status:"Flower offering made."},key+" settles lit diyas, cancels petals and prevents stale restart");
  assert(offeringLife.skip.active&&offeringLife.skip.pending>0,"same-room skip preserves the current offerings");
  assert.deepEqual(offeringLife.newerStatus,{lit:24,pressed:"true",pending:0,active:false,petals:0,status:"A newer ritual announcement."},"settling diyas preserves a newer ritual announcement");
  await bellLife.close();
  console.log("PASS native flower and diya lifecycle; hidden, pagehide, same-room skip and route exit (synthetic events; no audio)");

  const noJs = await browser.newPage({viewport:{width:320,height:740},isMobile:true,hasTouch:true,javaScriptEnabled:false,serviceWorkers:"block"});
  await noJs.route("**/*", r=>r.request().url().startsWith(base) ? r.continue() : r.abort());
  await noJs.goto(base,{waitUntil:"domcontentloaded"});
  const noScriptThumb=noJs.locator('.atlas-library .atlas-thumb img');await noScriptThumb.scrollIntoViewIfNeeded();assert.equal(await noScriptThumb.evaluate(async img=>{await img.decode();return img.naturalWidth;}),480,'Library tile works without JS');
  await noJs.getByRole("navigation",{name:"Main navigation",exact:true}).getByRole("link",{name:"Library",exact:true}).tap();
  await noJs.waitForURL(base+"library/");
  assert(await noJs.locator('[data-hdc-library]').isVisible());
  await noJs.goBack();
  await noJs.waitForURL(base);
  await noJs.getByRole("navigation",{name:"Main navigation",exact:true}).getByRole("link",{name:"Tools",exact:true}).tap();
  await noJs.waitForURL(base+"tools/");
  assert(await noJs.getByRole("navigation",{name:"Site tools",exact:true}).isVisible());
  await noJs.close();
  const p = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:"block"});
  await p.route("**/*", r=>r.request().url().startsWith(base) ? r.continue() : r.abort());
  await p.goto(base+"#darshan");
  assert.equal(await p.evaluate(()=>typeof bellContext), "undefined", "Audio stays silent until ring");
  const features=["#diya","#temple-bell","#offer-flowers","#sound"];
  for(const selector of features) assert((await p.locator(selector).boundingBox()).height>=44,selector);
  await p.locator("#diya").tap();
  assert.equal(await p.locator("#diya").getAttribute("aria-pressed"),"true");
  assert.equal(await p.locator(".wick-flame").count(),24);
  assert.equal(await p.locator(".wick-flame[data-depth]").count(),14);
  assert.equal(await p.locator("#sound").getAttribute("aria-pressed"),"true");
  await p.waitForFunction(()=>document.querySelectorAll(".wick-flame.is-lit").length===24);
  const audio=await p.evaluate(async()=>{
    const hz=16000,ctx=new OfflineAudioContext(2,9*hz,hz);
    scheduleBellQuartet(ctx,ctx.destination,0);
    const pcm=(await ctx.startRendering()).getChannelData(0);
    const peak=(a,b)=>{let v=0;for(let i=Math.round(a*hz);i<Math.round(b*hz);i++)v=Math.max(v,Math.abs(pcm[i]));return v;};
    return {p1:peak(0,4),p2:peak(4,8),tail:peak(7.65,7.92),post:peak(8.01,9)};
  });
  assert(audio.p1>=.04&&audio.p2>=.04&&audio.p1<1&&audio.p2<1&&audio.tail>.00001&&audio.post<.000001,JSON.stringify(audio));
  const t=await p.evaluate(()=>new Promise((resolve,reject)=>{
    const words=document.getElementById("diya-status"),canvas=document.getElementById("original-bell"),start=performance.now();
    let sawFour=false,sway=0;
    const pulse=setInterval(()=>{
      if(canvas.dataset.swing?.split(",").length===4)sawFour=true;
      if(sawFour&&!canvas.dataset.swing&&!sway)sway=performance.now()-start;
    },30);
    const timeout=setTimeout(()=>{clearInterval(pulse);reject(new Error(words.textContent));},19000);
    const obs=new MutationObserver(()=>{
      if(words.textContent==="The flower offering is complete."){
        clearTimeout(timeout);clearInterval(pulse);obs.disconnect();resolve({petals:performance.now()-start,sway});
      }
    });
    obs.observe(words,{childList:true});
    // First action: no petals. Second: petals do not retrigger the bells.
    document.getElementById("temple-bell").click();
    if(document.querySelectorAll(".petal-layer .petal").length) return reject(Error("Ringing unexpectedly added petals"));
    document.getElementById("offer-flowers").click();
  }));
  assert(t.petals>=14900 && t.petals<=16700&&t.sway>=7900&&t.sway<=8350,JSON.stringify(t));
  await p.emulateMedia({reducedMotion:"reduce"});
  await p.locator("#offer-flowers").tap();
  assert.equal(await p.locator(".petal-layer .petal").count(),0);
  await p.locator('.tabs a[href="#find"]').tap();
  await p.locator("#udhc-query").fill("Hanuman Chalisa");
  await p.locator("#udhc-query").press("Enter");
  await p.waitForURL(u=>u.pathname===prefix+"find/"&&u.searchParams.get("w")==="Hanuman Chalisa",{waitUntil:"domcontentloaded"});
  await p.waitForFunction(()=>document.querySelector("#abp-q")?.value==="Hanuman Chalisa");
  assert(await p.locator(".sc-room-gateway .sc-enter-tool").isVisible());
  await p.goto(base+"library/");
  await p.locator(".sc-room-rail").getByRole("link",{name:"Bhagavad Gita"}).tap();
  await p.waitForURL(base+"reader/bhagavad-gita/",{waitUntil:"domcontentloaded"});
  assert.equal(await p.locator("[data-book-contents] a").count(),18);
  await p.goto(base+"panchang/");
  assert(await p.locator("#abp-panchang-location-full").count());
  const calendarJump=p.locator('.sc-room-gateway .sc-room-rail a[aria-current="page"]');
  assert.equal(await calendarJump.evaluate(el=>new URL(el.href).hash),'#sc-main-tools');
  const full=await p.goto(base+"full-site-tools.html");
  assert(full.ok());
  await p.waitForURL(base+"tools/",{waitUntil:"domcontentloaded"});
  assert(await p.getByRole("searchbox",{name:"Search devotional works",exact:true}).isVisible());
  assert.equal(await p.locator("#hdc-daily-title").count(),0);
  assert(await p.locator('[data-gita-picker]').count());
  await p.locator('[data-gita-open]').click();
  await p.waitForFunction(()=>document.querySelector('[data-gita-text]')?.textContent.trim().length>0);
  const navIndex = await (await p.request.get(base+"search/search_index.json")).json();
  assert(navIndex.docs.some(entry=>entry.location.startsWith("reader/")));
  assert(!navIndex.docs.some(entry=>["",".","./","index.html"].includes(entry.location.split("#")[0])));
  const about = await p.goto(base+"about/");
  assert(about.ok());
  assert(await p.getByRole("heading",{name:"About Divine Hindu Cosmos",exact:true}).count());
  assert.equal(await p.locator(".abp-author-portrait").count(),0);
  const welcome = await p.goto(base+"foreword/");
  assert(welcome.ok());
  assert(await p.getByRole("heading",{name:"Foreword",exact:true}).count());
  assert(!((await p.locator("body").innerText()).includes("Dedicated to My Parents")));
  assert.equal((await p.request.get(base+"development/RELEASE_QA/")).status(),404);
  for (const retired of ["assets/pdfs/about-me.pdf","assets/pdfs/foreword.pdf","assets/images/ashish-bharani-portrait.png","assets/images/signature.png"]) {
    assert.equal((await p.request.get(base+retired)).status(),404);
  }
  console.log("PASS exact HTML home, working tools, original Reader, responsive layout and",Math.round(t.petals),"ms offering and",Math.round(t.sway),"ms swing");
} finally {
  await browser.close();
  server.close();
}

await import('./test_disclosure_theme_browser.mjs');

// The same literal release gate also witnesses responsive atlas and offline images.
await import("./test_living_light_atlas_browser.mjs");

await import("./test_purpose_first_browser.mjs");

// The approved production profile also qualifies native responsive Home assets and installed offline recovery.
await import("./test_pwa_release_browser.mjs");
