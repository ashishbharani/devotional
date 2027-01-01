/* Production-profile compact-header reflow regression.
   Run after strict build: node scripts/test_compact_header_words_browser.mjs
   Tests the actual built HTML/CSS/JS, no injected CSS or mocked translations.
   Guest context only, no auth, external network or PWA installation. */
import assert from "node:assert/strict";
import {captureResponsiveFailure} from "./qa-responsive-evidence.mjs";
import { createServer } from "node:http";
import { createReadStream, statSync } from "node:fs";
import { extname, resolve, sep } from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.HDC_PLAYWRIGHT || "playwright");
const root = resolve(process.env.HDC_SITE_DIR || "site");
const prefix = "/devotional/";
const mime = { ".html":"text/html;charset=utf-8",".css":"text/css",".js":"text/javascript",
  ".mjs":"text/javascript",".json":"application/json",".svg":"image/svg+xml",".webp":"image/webp",
  ".png":"image/png",".jpg":"image/jpeg",".woff":"font/woff",".woff2":"font/woff2",
  ".wasm":"application/wasm",".webmanifest":"application/manifest+json" };
const server = createServer((req,res) => {
  const url = new URL(req.url,"http://localhost");
  if (!url.pathname.startsWith(prefix)) return res.writeHead(404).end();
  let relative;
  try { relative = decodeURIComponent(url.pathname.slice(prefix.length)); }
  catch { return res.writeHead(400).end(); }
  const file = resolve(root, !relative || relative.endsWith("/") ? relative+"index.html" : relative);
  if (!file.startsWith(root+sep)) return res.writeHead(403).end();
  try { if (!statSync(file).isFile()) return res.writeHead(404).end(); }
  catch { return res.writeHead(404).end(); }
  res.writeHead(200,{"Content-Type":mime[extname(file)] || "application/octet-stream"});
  const stream = createReadStream(file);
  stream.on("error", () => res.destroy());
  stream.pipe(res);
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const origin = "http://127.0.0.1:"+server.address().port;
const url = origin+prefix+"tools/";
const widths = (process.env.HDC_HEADER_WIDTHS || "320,390,768,844,1440").split(",").map(Number);
const languages = (process.env.HDC_HEADER_LANGS || "en,hi,mr,gu,bn,pa,te,kn,ml,ta").split(",");
const sizes = (process.env.HDC_HEADER_SIZES || "0,3").split(",").map(Number);
const display=process.env.HDC_HEADER_DISPLAY||"";
assert(["","light","dark"].includes(display));
const A = ".hdc-header .abp-a11y-btn";
const SEARCH = '.hdc-header label.md-header__button[for="__search"]';
const MENU = ".abp-menu-toggle";
const PAL = ".hdc-header .md-header__option label:not([hidden])";
const SIGN = ".hdc-header .ll-header-sign-in:visible,.hdc-header .abp-account-btn:visible";
const visibleDialog = "dialog[open]";
const ready = async (p,lang) => {
  await p.waitForFunction(l=>document.documentElement.lang===l &&
    window.abpI18n?.language===l &&
    document.querySelector(".abp-a11y-btn .hdc-compact-utility-label") &&
    document.querySelector(".hdc-header .md-header__option label:not([hidden]) .hdc-compact-utility-label") &&
    document.querySelector("#abp-navigation[data-ready]"),lang,{timeout:30000});
  // Await the actual selected catalogue (including asynchronous local packs)
  // rather than accept an English fallback before translation has settled.
  await p.evaluate(async()=>{await window.abpI18n.ready;await window.abpI18n.languageReady;await document.fonts.ready;});
  await p.waitForFunction(l=>{
    const t=window.abpI18n?.t;
    if(!t||window.abpI18n.language!==l||document.documentElement.lang!==l)return false;
    return [...document.querySelectorAll(".hdc-header :is(.hdc-compact-utility-label,.hdc-install-label)")].
      every(e=>!e.dataset.i18n||e.textContent.trim()===t(e.dataset.i18n));
  },lang,{timeout:30000});
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const install=await p.evaluate(()=>{
    const caption=window.abpI18n.t("installApp");
    const controls=[...document.querySelectorAll("[data-install-app]")].map(control=>{
      const label=control.querySelector(".hdc-install-label"), ids=control.getAttribute("aria-labelledby")?.split(/\s+/)||[];
      const names=ids.map(id=>document.getElementById(id));
      return {id:control.id,caption:label?.textContent.trim(),competingName:control.getAttribute("aria-label"),
        refsMatch:names.length===2&&names[0]===label&&names[1]===control.querySelector("#"+control.id+"-brand"),
        brand:names[1]?.textContent.trim(),brandHidden:names[1]?.hidden,brandLang:names[1]?.lang,
        description:control.getAttribute("aria-describedby")};
    });
    return {caption,controls};
  });
  assert.equal(install.controls.length,2,"both original install entry points");
  for(const control of install.controls)assert.deepEqual(control,{
    id:control.id,caption:install.caption,competingName:null,refsMatch:true,brand:"Divine Hindu Cosmos",
    brandHidden:true,brandLang:"en",description:"hdc-install-announcement"
  },"install name uses the actual localized caption and retained brand");
  assert.equal(await p.getByRole("button",{name:install.caption+" Divine Hindu Cosmos",exact:true}).count(),1,
    "native accessible name matches the current visible header caption");
};
async function geometry(p, test) {
  const result=await p.evaluate(()=>{
    const sel='.hdc-header :is(.abp-a11y-btn,.md-header__option label:not([hidden]),.hdc-install-header,label.md-header__button[for="__search"],.ll-header-sign-in,.abp-account-btn)';
    const buttons=[...document.querySelectorAll(sel)].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.height;});
    const controls=buttons.map(e=>{
      const r=e.getBoundingClientRect(),words=[];
      const labels=[...e.querySelectorAll(".hdc-compact-utility-label,.hdc-install-label")];
      for(const label of labels.filter(n=>{const r=n.getBoundingClientRect();return r.width>1&&r.height>1;})){
        for(const n of label.childNodes){
          if(n.nodeType!==Node.TEXT_NODE)continue;
          for(const m of n.textContent.matchAll(/\S+/gu)){
            const range=document.createRange();range.setStart(n,m.index);range.setEnd(n,m.index+m[0].length);
            const rs=[...range.getClientRects()];
            words.push({word:m[0],lines:new Set(rs.map(x=>Math.round(x.y))).size,
              clipped:rs.some(x=>x.left<r.left-1||x.right>r.right+1||x.top<r.top-1||x.bottom>r.bottom+1)});
          }
        }
      }
      return {text:e.innerText,box:[r.x,r.y,r.width,r.height],words,
        hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};
    });
    const menu=document.querySelector(".abp-menu-toggle").getBoundingClientRect();
    const searchInput=document.querySelector(".hdc-header .md-search__input").getBoundingClientRect();
    return {controls,overflow:document.documentElement.scrollWidth-innerWidth,
      viewport:innerWidth,header:document.querySelector(".hdc-header").getBoundingClientRect().height,
      language:document.documentElement.lang,menu:[menu.x,menu.y,menu.width,menu.height],
      searchInput:[searchInput.x,searchInput.y,searchInput.width,searchInput.height]};
  });
  const {width,lang,size,touch}=test;
  const compact=width<960, min=touch?44:24;
  const name=width+"/"+lang+"/"+size+"/"+(touch?"touch":"mouse");
  assert.equal(result.language,lang,name+" actual language");
  assert.equal(result.controls.length,compact?5:4,name+" expected visible utility actions");
  assert(result.overflow<=1,name+" no page horizontal overflow");
  for(const control of result.controls){
    const [x,y,w,h]=control.box;
    assert(w>=min&&h>=min&&x>=-1&&x+w<=width+1&&y>=-1&&control.hit,
      name+" sized, onscreen, hit-testable control "+JSON.stringify(control));
    assert(control.words.every(word=>word.lines<=1&&!word.clipped),
      name+" whole visible utility words "+JSON.stringify(control));
  }
  if(compact){
    const [x,,w,h]=result.menu;
    assert(x+w>=width-12&&w>=44&&h>=44,name+" menu at right, 44px target");
  } else {
    assert(result.searchInput[2]>=44&&result.searchInput[3]>=44,name+" native search input");
  }
  console.log("PASS compact-header geometry",name,JSON.stringify(result));
}
const menuOpen = p=>p.waitForFunction(()=>document.querySelector("#abp-navigation").classList.contains("is-open"));
const menuClosed = p=>p.waitForFunction(()=>!document.querySelector("#abp-navigation").classList.contains("is-open"));
const searchOpen = p=>p.waitForFunction(()=>document.querySelector("#__search").checked&&document.activeElement?.classList.contains("md-search__input"));
const searchClosed = p=>p.waitForFunction(()=>!document.querySelector("#__search").checked);
const press = async(p,loc)=>{await loc.focus();await p.keyboard.press("Enter");};
const activate=async(loc,touch)=>touch?loc.tap():loc.click();
async function changeLanguage(p,test){
  const next=test.lang==="en"?(test.width===1440?"ta":"ml"):"en";
  // The directory uses its own 1200px/short-touch breakpoint; Material
  // search becomes desktop at 960px. Exercise the actual language location.
  const directoryMode=await p.evaluate(()=>matchMedia("(max-width: 1199px), (max-height: 599px) and (any-pointer: coarse)").matches);
  if(directoryMode){await activate(p.locator(MENU),test.touch);await menuOpen(p);}
  const picker=p.locator(directoryMode?".hdc-mobile-utilities .abp-language-btn:visible":".hdc-header .abp-language-btn:visible").first();
  await picker.waitFor({state:"visible"});
  await activate(picker,test.touch);
  const dialog=p.locator(".abp-language-dialog[open]");
  await dialog.waitFor({state:"visible"});
  const current=dialog.locator('[data-lang="'+test.lang+'"]');
  assert.equal(await current.getAttribute("aria-current"),"true","current language marked in actual picker");
  await p.evaluate(()=>{
    // Registered after the PWA handler: inspect the same synchronous language
    // event, before any later MutationObserver translation pass.
    document.addEventListener("abp-languagechange",()=>{
      window.__hdcInstallLanguageWitness=[...document.querySelectorAll("[data-install-app]")].map(control=>({
        caption:control.querySelector(".hdc-install-label").textContent.trim(),
        expected:window.abpI18n.t("installApp"),competingName:control.getAttribute("aria-label"),
        firstId:control.getAttribute("aria-labelledby")?.split(/\s+/)[0]
      }));
    },{once:true});
  });
  await activate(dialog.locator('[data-lang="'+next+'"]'),test.touch);
  await dialog.waitFor({state:"detached"});
  if(await p.locator("#abp-navigation").evaluate(e=>e.classList.contains("is-open"))){
    await activate(p.locator(".abp-menu-close"),test.touch);await menuClosed(p);
  }
  await ready(p,next);
  const immediate=await p.evaluate(()=>window.__hdcInstallLanguageWitness);
  assert.equal(immediate.length,2,"language event captured both install names synchronously");
  for(const witness of immediate){
    assert.equal(witness.caption,witness.expected,"visible caption already in chosen language");
    assert.equal(witness.competingName,null,"state rendering cannot momentarily restore an English aria-label");
    assert.match(witness.firstId,/^hdc-install-(header|menu)-label$/);
  }
  assert.equal(await p.evaluate(()=>localStorage.getItem("abp-language")),next,"language choice saved");
  const installHints=await p.locator("[data-install-guidance],#hdc-install-announcement").evaluateAll(nodes=>nodes.map(node=>({
    lang:node.getAttribute("lang"),translate:node.getAttribute("translate"),text:node.textContent,
    live:node.getAttribute("aria-live"),role:node.getAttribute("role")
  })));
  assert.equal(installHints.length,2,"both existing installation status surfaces retained");
  for(const hint of installHints){
    assert.equal(hint.lang,"en","authored English installation status never inherits chosen UI language");
    assert.equal(hint.translate,"no");
    assert.equal(hint.text,"Installation is not available here yet. Use your browser's Install or Add to Home Screen menu where supported.");
  }
  assert.equal(installHints.filter(hint=>hint.live==="polite"&&hint.role==="status").length,1,"one existing live announcement");
  await geometry(p,{...test,lang:next});
}
async function actions(p,test){
  const compact=test.width<960, touch=test.touch;
  const a11y=p.locator(A), menu=p.locator(MENU);
  // Both native activation and keyboard path on compact devices.
  if(compact){
    await activate(a11y,touch);await p.waitForSelector(visibleDialog);
    await p.keyboard.press("Escape");
    await p.waitForFunction(()=>document.activeElement?.classList.contains("abp-a11y-btn"));
    // After focus is restored, the prior dialog must no longer block reopening.
    assert.equal(await p.locator(".abp-a11y-dialog").count(),0,"closed panel removed before reactivation");
  }
  await press(p,a11y);await p.waitForSelector(visibleDialog);
  // The Easy Mode copy remains authored English until a reviewed local
  // translation is available; explicitly label its visible and spoken text.
  const easy=await p.locator(".abp-a11y-dialog .abp-easy-setting").evaluate(label=>{
    const input=label.querySelector('input[name="easy"]'), hint=label.querySelector("#abp-easy-hint"), visible=label.querySelector("span");
    const language=node=>node.closest("[lang]")?.lang||document.documentElement.lang;
    return {document:document.documentElement.lang,label:language(visible),name:language(input),hint:language(hint),
      text:visible.firstChild.textContent,nameText:input.getAttribute("aria-label"),description:hint.textContent,
      describedBy:input.getAttribute("aria-describedby"),translate:label.getAttribute("translate")};
  });
  assert.deepEqual(easy,{document:test.lang,label:"en",name:"en",hint:"en",text:"Easy Mode",nameText:"Easy Mode",
    description:"Larger text, clearer contrast, wider spacing, and no decorative motion. Turn it off to restore your other choices.",
    describedBy:"abp-easy-hint",translate:"no"},"English Easy Mode fallback carries English language semantics in the selected interface");
  await p.keyboard.press("Escape");
  await p.locator(".abp-a11y-dialog").waitFor({state:"detached"});
  assert(await a11y.evaluate(e=>document.activeElement===e),"keyboard closure restores opener focus");
  if(test.width===320&&test.lang==="en"&&test.size===3){
    const panel=p.locator(".abp-a11y-dialog");
    // Rapid reopen after all three native close paths; never leave a stale
    // or duplicate dialog between actions. These are real touch/key events.
    await activate(a11y,touch);await panel.waitFor({state:"visible"});
    assert.equal(await panel.count(),1,"one panel after Escape reopen");
    await activate(panel.locator("[data-close]"),touch);
    assert.equal(await panel.count(),0,"Done synchronously removes panel");
    assert(await a11y.evaluate(e=>document.activeElement===e),"Done restores opener focus");
    await press(p,a11y);await panel.waitFor({state:"visible"});
    assert.equal(await panel.count(),1,"one panel after Done reopen");
    const box=await panel.boundingBox();
    assert(box.x>1||box.y>1,"touch coordinate is on backdrop outside panel");
    await p.touchscreen.tap(1,1);
    assert.equal(await panel.count(),0,"backdrop synchronously removes panel");
    assert(await a11y.evaluate(e=>document.activeElement===e),"backdrop restores opener focus");
    await press(p,a11y);await panel.waitFor({state:"visible"});
    assert.equal(await panel.count(),1,"one panel after backdrop reopen");
    await p.keyboard.press("Escape");
    await p.locator(".abp-a11y-dialog").waitFor({state:"detached"});
    assert(await a11y.evaluate(e=>document.activeElement===e),"Escape restores opener focus");
  }
  const search=compact?p.locator(SEARCH).first():p.locator(".hdc-header .md-search__input");
  await activate(search,touch);await searchOpen(p);await p.keyboard.press("Escape");await searchClosed(p);
  if(compact){
    await press(p,search);await searchOpen(p);await p.keyboard.press("Escape");await searchClosed(p);
    await activate(menu,touch);await menuOpen(p);
    await activate(p.locator(".abp-menu-close"),touch);await menuClosed(p);
  }
  await press(p,menu);await menuOpen(p);await p.keyboard.press("Escape");await menuClosed(p);
  const pal=p.locator(PAL);
  const scheme=await p.locator("body").getAttribute("data-md-color-scheme");
  await activate(pal,touch);
  await p.waitForFunction(prev=>document.body.getAttribute("data-md-color-scheme")!==prev,scheme);
  assert(await p.locator(SIGN).first().isVisible(),"sign-in retained without authentication");
  // The real theme change must not reintroduce clipping.
  await ready(p,test.lang);await geometry(p,test);
  await changeLanguage(p,test);
  console.log("PASS compact-header actions",test.width,test.lang,test.size);
}
let geometryCount=0,actionsCount=0;
const launch=()=>chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
async function runBatch(width, batch, touch, doActions){
  let browser;
  try{
    browser=await launch();
    for(const lang of batch){
      for(const size of sizes){
        const test={width,lang,size,touch};
        const c=await browser.newContext({viewport:{width,height:width===844?390:800},
          hasTouch:touch,isMobile:width<960,reducedMotion:"reduce",serviceWorkers:"block"});
        let p;
        try{
          // Persisted preferences are legitimate page inputs, not mocked UI.
          await c.addInitScript(({lang,size,display})=>{
            if(display)localStorage.setItem("dhc-blend-display",display);
            localStorage.setItem("abp-language",lang);
            localStorage.setItem("abp-a11y",JSON.stringify({text:size,contrast:Boolean(size)}));
          },{lang,size,display});
          await c.route("**/*",route=>route.request().url().startsWith(origin+"/")?route.continue():route.abort());
          p=await c.newPage();
          assert((await p.goto(url,{waitUntil:"domcontentloaded"})).ok(),"built Tools page returned 200");
          await ready(p,lang);
          if(display)assert.equal(await p.locator("body").getAttribute("data-md-color-scheme"),display==="dark"?"abp-dark":"abp-light");
          await geometry(p,test);geometryCount++;
          if(doActions&&(width<960?size===3&&["en","ml"].includes(lang):["en","ta"].includes(lang))){
            await actions(p,test);actionsCount++;
          }
        }catch(e){await captureResponsiveFailure(p,"header-"+width+"-"+lang+"-"+size+"-"+(display||"default"),e);throw e;}finally{await c.close();}
      }
    }
  }finally{await browser?.close();}
}
try{
  // Fresh browser after each small sequential batch avoids accumulating
  // renderer memory on CI. Default: 100 geometry configs + 4 large-touch;
  // 12 action journeys, with additional post-theme/language measurements.
  for(const width of widths){
    for(let offset=0;offset<languages.length;offset+=3)
      await runBatch(width,languages.slice(offset,offset+3),width<960,true);
    if(width===1440){
      const extra=languages.filter(l=>["en","ta"].includes(l));
      if(extra.length)await runBatch(width,extra,true,false);
    }
  }
  const expectedGeometry=widths.length*languages.length*sizes.length+
    (widths.includes(1440)?languages.filter(l=>["en","ta"].includes(l)).length*sizes.length:0);
  const expectedActions=widths.reduce((n,w)=>n+(w<960?
    (sizes.includes(3)?languages.filter(l=>["en","ml"].includes(l)).length:0):
    languages.filter(l=>["en","ta"].includes(l)).length*sizes.length),0);
  assert.equal(geometryCount,expectedGeometry);assert.equal(actionsCount,expectedActions);
  console.log("PASS compact-header regression",JSON.stringify({geometryCount,actionsCount}));
}finally{await new Promise(r=>server.close(r));}
