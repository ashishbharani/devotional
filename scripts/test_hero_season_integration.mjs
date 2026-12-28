/* Exact seasonal integration source guards and cloud-clock continuity.
   The separate visual suite must run against real pre/post build artifacts. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const get=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const root="docs/javascripts/";
const rooms=["home-hero-motion","panchang-hero-motion","find-hero-motion","library-hero-motion","reader-light","tools-chamber-motion"];
for(const room of rooms){
 const src=get(root+"hdc-"+room+".js");
 assert(src.includes("getIllustrativeHeroSeason?.("),room+" optional helper fallback");
 assert(src.includes("dataset.heroSeason"),room+" exact scene state");
 assert(src.includes("||[1,1,1]"),room+" neutral palette");
}
const home=get(root+"hdc-home-hero-motion.js"),panchang=get(root+"hdc-panchang-hero-motion.js");
for(const [src,period] of [[home,28],[panchang,8]]){
 const body=src.match(/if\(tempo!==1\)seasonalClock=true;\s*if\(cloudPrevious===null\|\|t<cloudPrevious\|\|!seasonalClock\)cloudClock=t;\s*else cloudClock=\(cloudClock\+\(t-cloudPrevious\)\*tempo\)%(?:28|8);\s*cloudPrevious=t;/)?.[0];
 assert(body&&body.includes("%"+period),"exact elapsed phase integration");
 const build=new Function("let cloudClock=0,cloudPrevious=null,seasonalClock=false;return (t,tempo)=>{"+body+"return cloudClock;};");
 let clock=build();
 for(let i=0;i<200;i++){const t=i*.19;assert.equal(clock(t,1)%period,t%period,"neutral exact original phase");}
 clock=build();assert.equal(clock(0,1),0);assert.equal(clock(1,1),1);
 assert.equal(clock(2,1.2),2.2);assert(Math.abs(clock(3,.9)-3.1)<1e-10);assert(Math.abs(clock(4,1)-4.1)<1e-10);
 assert.equal(clock(0,.9),0,"renderer lifecycle restart");
}
// The Home renderer now replaces contexts atomically. Reuse the actual clock
// update block and copy constructor to ensure time continuity across valid,
// failed, and restored stages without changing the original neutral formula.
const body=home.match(/if\(tempo!==1\)seasonalClock=true;\s*if\(cloudPrevious===null\|\|t<cloudPrevious\|\|!seasonalClock\)cloudClock=t;\s*else cloudClock=\(cloudClock\+\(t-cloudPrevious\)\*tempo\)%28;\s*cloudPrevious=t;/)?.[0];
const seed=home.match(/let cloudClock=cloudSeed\?\.clock\?\?0,cloudPrevious=cloudSeed\?\.previous\?\?null,seasonalClock=cloudSeed\?\.seasonal\?\?false;/)?.[0];
assert(body&&seed,"exact Home copy-on-stage seasonal clock");
const stage=new Function("cloudSeed",seed+"return (t,tempo)=>{"+body+"return {clock:cloudClock,previous:cloudPrevious,seasonal:seasonalClock};};");
let live=stage(null),committed=live(0,.94);
for(let i=1;i<=300;i++)committed=live(i*.05,.94);
assert(Math.abs(committed.clock-14.1)<1e-9);
const before={...committed};
const rejected=stage(committed)(15.4,.94);
assert.deepEqual(committed,before,"failed stage cannot mutate last successful clock");
assert(Math.abs(rejected.clock-(before.clock+.4*.94))<1e-9);
const restored=stage(committed)(16,.94);
assert(Math.abs(restored.clock-(before.clock+.94))<1e-9);
assert(Math.abs(restored.clock-stage(null)(16,.94).clock)>.5,"old unseeded renderer would jump");
const resized=stage(restored)(17.2,1.2);
assert(Math.abs(resized.clock-(restored.clock+1.2*1.2))<1e-9);
const restarted=stage(resized)(0,.94);
assert.equal(restarted.clock,0,"a genuine animation-session restart remains a reset");
const neutral=stage(null)(5,1),neutralSwap=stage(neutral)(8,1);
assert.equal(neutralSwap.clock,8,"neutral phase is exact across resize");
for(const token of ["slot.timeline=slot.texture.cloudTimeline()","record.noonImage,slot.timeline","slot.timeline=texture.cloudTimeline()"])
 assert(home.includes(token),"live/staged clock ownership: "+token);
const failBlock=home.slice(home.indexOf("if(!valid||!element.isConnected"),home.indexOf("const previous=slot.texture"));
assert(!failBlock.includes("slot.timeline="),"failed stage must not advance committed state");
const lossBlock=home.slice(home.indexOf("const lost=event=>"),home.indexOf("const restored=()=>"));
assert(!lossBlock.includes("slot.timeline="),"loss retains last valid seasonal clock");
const sky=get("docs/assets/panchang/hero-sky-state.mjs"),core=sky.slice(sky.indexOf("export function getLocalSkyState"));
assert(!core.includes("season"),"no modification to astronomical state/cache");
const helper=get("docs/assets/panchang/hero-season-state.mjs");
assert(!/geolocation|localStorage|sessionStorage|fetch\(|XMLHttpRequest|requestAnimationFrame|setInterval|setTimeout/.test(helper),"pure season selector");
const darshan=get(root+"living-light-ritual.js").split("// Optional seasonal illumination adjusts only the existing decorative temple-shot fade.")[1];
assert(darshan&&darshan.includes('shrine.querySelector(".temple-shot")')&&darshan.includes('doc.querySelectorAll("head > style")')&&darshan.includes('rule.type===styleType&&rule.selectorText===def.selector')&&darshan.includes('rule.style.getPropertyValue("background").includes(marker)')&&darshan.includes('rule.type===mediaType&&mediaMatches(rule.conditionText)')&&darshan.includes('rule.type===supportsType&&supportsMatches(rule.conditionText)')&&darshan.includes('matches.length===1')&&darshan.includes('active.rule.style.removeProperty(property)')&&darshan.includes('rule.style.setProperty(property,value)')&&!/plate\.style\.|requestAnimationFrame|setInterval|setTimeout|\.play\(|\.click\(/.test(darshan),"event-driven exact active pseudo CSS rule, no figure inline style or new ritual or motion loop");
const darshanTemplate=get("templates/living-light/index.html");
const compactGradient="linear-gradient(transparent 83%,var(--darshan-season-fade-mid,#1126411c) 91%,var(--darshan-season-fade-end,#142a45) 100%)";
const tabletGradient="linear-gradient(to bottom,transparent 76%,var(--darshan-season-tablet-light,#12274235) 84%,var(--darshan-season-tablet-mid,#122742c7) 94%,var(--darshan-season-tablet-end,#122742))";
const wideGradient="linear-gradient(90deg,var(--darshan-season-wide-near,#0b1b30f2) 0%,var(--darshan-season-wide-mid,#0c1c30d9) 20%,var(--darshan-season-wide-far,#0b1b3094) 33%,transparent 53%)";
for(const gradient of [compactGradient,tabletGradient,wideGradient])assert.equal(darshanTemplate.split("background:"+gradient).length,2,"one exact original-position gradient with exact neutral fallback stops");
assert(darshanTemplate.includes('<figure class="temple-shot"><img id="shrine-plate"')&&darshanTemplate.includes("#darshan .temple-shot::after {content:\"\";position:absolute;inset:0;pointer-events:none;background:"+wideGradient+"}")&&darshanTemplate.includes("#darshan .temple-shot::after{background:"+tabletGradient+"}")&&darshanTemplate.includes("html:not([data-clear]) #darshan .temple-shot::after{\nbackground:"+compactGradient+";"),"actual original temple figure, existing fade geometry and exact fallback values");
assert(darshanTemplate.includes("#darshan .shrine::before{background:radial-gradient(ellipse,#cc953646,transparent 68%);inset:0 1.25rem 0 0}")&&!darshanTemplate.includes("var(--darshan-season-halo")&&!darshanTemplate.includes('class="darshan-season-fade"'),"leave original inert and sacred artwork rules unchanged, no new layer");
// Exercise the actual production resolver and color functions, not a duplicate
// implementation. The mocks use the exact three static gradient declarations
// and a matching nested condition structure from the source.
const definitionsCode=darshan.slice(darshan.indexOf("const definitions={"),darshan.indexOf("const mode="));
const resolverCode=darshan.slice(darshan.indexOf("function findFadeRule("),darshan.indexOf("function colors("));
const colorsCode=darshan.slice(darshan.indexOf("function colors("),darshan.indexOf("let request=0"));
const scoped=new Function(definitionsCode+resolverCode+colorsCode+"return {definitions,findFadeRule,colors};")();
const styleType=1,mediaType=4,supportsType=12;
const styleRule=(selectorText,gradient)=>({type:styleType,selectorText,style:{getPropertyValue:key=>key==="background"?gradient:""}});
const rules={wide:styleRule("#darshan .temple-shot::after",wideGradient),tablet:styleRule("#darshan .temple-shot::after",tabletGradient),compact:styleRule("html:not([data-clear]) #darshan .temple-shot::after",compactGradient)};
const group=(type,conditionText,...cssRules)=>({type,conditionText,cssRules});
const sheet=(cssRules,disabled=false)=>({sheet:{cssRules,disabled}});
const mock={querySelectorAll:()=>[sheet([rules.wide,group(mediaType,"(max-width:860px)",rules.tablet),group(mediaType,"(max-width:620px)",group(supportsType,"(display: grid)",rules.compact))])]};
const find=(doc,key,width,support=true)=>scoped.findFadeRule(doc,key,q=>width<=Number(q.match(/max-width:\s*(\d+)px/)[1]),()=>support,styleType,mediaType,supportsType);
assert.equal(find(mock,"compact",320),rules.compact);assert.equal(find(mock,"compact",390),rules.compact);
assert.equal(find(mock,"compact",768),null,"inactive media rule excluded");
assert.equal(find(mock,"tablet",768),rules.tablet);assert.equal(find(mock,"tablet",1024),null);
assert.equal(find(mock,"wide",1440),rules.wide);
assert.equal(find(mock,"compact",390,false),null,"inactive supports rule excluded");
assert.equal(find({querySelectorAll:()=>[sheet([rules.compact],true)]},"compact",390),null,"disabled sheet excluded");
assert.equal(find({querySelectorAll:()=>[sheet([rules.compact,rules.compact])]},"compact",390),null,"duplicate exact matching target fails closed");
assert.equal(find({querySelectorAll:()=>[sheet([styleRule(".unrelated::after",compactGradient)])]},"compact",390),null,"matching variable on unrelated selector excluded");
const {getHeroSeasonState}=await import("../docs/assets/panchang/hero-season-state.mjs");
const location={latitude:28.6,longitude:77.2,timezone:"Asia/Kolkata"};
for(const month of ["01","03","05","07","09","11"]){
 const {ambient}=getHeroSeasonState(new Date("2026-"+month+"-28T12:30:00+05:30"),location);
 for(const key of ["compact","tablet","wide"]){
  const actual=scoped.colors(key,ambient),stops=scoped.definitions[key].stops;
  for(let j=0;j<stops.length;j++){
   const [property,rgb,alpha]=stops[j],shaded=rgb.map((v,k)=>Math.max(0,Math.min(255,v*ambient[k])));
   assert.equal(actual[j][0],property);
   if(key==="wide")assert.equal(actual[j][1],"rgb("+shaded.join(" ")+" / "+(alpha?parseInt(alpha,16)/255:1)+")","actual fractional palette and exact original alpha; no forced channel step");
   else assert.equal(actual[j][1],"#"+shaded.map(v=>Math.round(v).toString(16).padStart(2,"0")).join("")+alpha,"exact original palette formula");
  }
 }
}
const installer=get("scripts/install_living_light.py");
assert(installer.includes("url.pathname.endsWith(\"/assets/panchang/hero-season-state.mjs\")"),"optional module lazy cache route");
assert(!installer.includes('shell.append("assets/panchang/hero-season-state.mjs")'),"no shell precache");
console.log("PASS six hero selectors, Darshan decorative-only scope, 400 exact neutral phase samples, transitions, generation clock handoff, pure helper, astronomy and lazy cache guards.");
