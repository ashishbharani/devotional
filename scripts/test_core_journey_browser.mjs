import assert from "node:assert/strict";
import {chromium} from "playwright";
const base=process.env.HDC_PREVIEW_URL||"http://127.0.0.1:8917/devotional/";
const browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
const options=[
  [320,"en","abp-light",false],
  [390,"hi","abp-dark",false],
  [390,"ta","abp-light",true],
  [1440,"en","abp-light",false]
];
const cases=[["library/","coreNavLibrary"],["reader/","coreNavReader"],["find/","coreNavFind"],["panchang/","coreNavCalendar"]];
try{
 for(const [width,lang,scheme,highContrast] of options){
  const context=await browser.newContext({viewport:{width,height:844},reducedMotion:"reduce",serviceWorkers:"block"});
  await context.addInitScript(value=>localStorage.setItem("abp-language",value),lang);
  await context.route("**/*",async r=>{
   const url=r.request().url();
   if(!url.startsWith(base))return r.abort();
   if(!url.endsWith("/sitemap.xml"))return r.continue();
   const response=await r.fetch();
   const body=(await response.text()).replaceAll("https://ashishbharani.github.io/devotional/",base);
   return r.fulfill({response,body});
  });
  const page=await context.newPage(),errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.goto(base+"library/");
  await page.evaluate(()=>localStorage.setItem("hdc-reader-v1",JSON.stringify({
    lastReadingPath:"/devotional/reader/bhagavad-gita/chapter-2/",lastPassage:"gita-2-47"
  })));
  for(const [i,[route,key]] of cases.entries()){
   await page.waitForURL(base+route);
   const nav=page.locator(".hdc-core-journey");
   const current=nav.locator(`[aria-current][data-i18n=${key}]`);
   await current.waitFor();
   await page.locator("body").evaluate((el,{scheme,highContrast})=>{
    el.setAttribute("data-md-color-scheme",scheme);
    document.documentElement.classList.toggle("abp-hc",highContrast);
    document.documentElement.classList.toggle("abp-text-2",highContrast);
   },{scheme,highContrast});
   if (route==="reader/") {
    const resume=page.getByRole("link",{name:"Continue reading: Bhagavad Gita 2.47"});
    await resume.waitFor();
    assert.equal(await resume.getAttribute("href"),"/devotional/reader/bhagavad-gita/chapter-2/#gita-2-47");
   }
   assert.equal(await nav.count(),1);
   assert.equal(await nav.locator("a").count(),4);
   assert.equal(await current.getAttribute("aria-current"),"page");
   assert.equal(await current.getAttribute("data-i18n"),key);
   assert.equal(await nav.locator("a").evaluateAll(links=>links.every(link=>link.getBoundingClientRect().height>=44)),true);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
   if(lang==="hi") await nav.getByText("पुस्तकालय",{exact:true}).waitFor();
   if(lang==="ta") await nav.getByText("நூலகம்",{exact:true}).waitFor();
   if(i+1<cases.length){
    const next=nav.locator(`[data-i18n=${cases[i+1][1]}]`);
    await next.focus();
    assert.equal(await next.evaluate(a=>getComputedStyle(a).outlineStyle),"solid");
    await page.keyboard.press("Enter");
   }
  }
  await page.goBack();
  await page.waitForURL(base+"find/");
  await page.locator(".hdc-core-journey [aria-current][data-i18n=coreNavFind]").waitFor();
  assert.equal(await page.locator(".hdc-core-journey [aria-current]").getAttribute("data-i18n"),"coreNavFind");
  assert.deepEqual(errors,[]);
  await context.close();
  console.log(`PASS ${width}px ${lang} ${scheme}: shared orientation, keyboard transitions and browser Back`);
 }
}finally{await browser.close();}
