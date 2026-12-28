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
assert(darshan&&darshan.includes('shrine.querySelector(".temple-shot")')&&darshan.includes('plate?.querySelector(":scope > .darshan-season-fade")')&&!darshan.includes('shrine.querySelector(".shrine")')&&darshan.includes('fade.style.setProperty("--darshan-season-fade-mid"')&&darshan.includes('fade.style.setProperty("--darshan-season-fade-end"')&&!/plate\.style\.|requestAnimationFrame|setInterval|setTimeout|\.play\(|\.click\(/.test(darshan),"event-driven isolated temple fade, no parent style, new ritual or motion loop");
const darshanTemplate=get("templates/living-light/index.html");
assert(darshanTemplate.includes('<figure class="temple-shot"><img id="shrine-plate"')&&darshanTemplate.includes('<span class="darshan-season-fade" aria-hidden="true"></span></figure>')&&darshanTemplate.includes("html:not([data-clear]) #darshan .temple-shot::after{background:none}")&&darshanTemplate.includes("#darshan .temple-shot > .darshan-season-fade{display:none}")&&darshanTemplate.includes("display:block;position:absolute;inset:0;pointer-events:none;contain:paint;clip-path:inset(83% 0 0 0);")&&darshanTemplate.includes("background:linear-gradient(transparent 83%,var(--darshan-season-fade-mid,#1126411c) 91%,var(--darshan-season-fade-end,#142a45) 100%);"),"actual temple figure, static clipped decorative layer, clear fallback, both exact neutral fade colors and unchanged gradient coordinates");
assert(darshanTemplate.includes("#darshan .shrine::before{background:radial-gradient(ellipse,#cc953646,transparent 68%);inset:0 1.25rem 0 0}")&&!darshanTemplate.includes("var(--darshan-season-halo"),"leave old inert artwork rule unchanged");
const installer=get("scripts/install_living_light.py");
assert(installer.includes("url.pathname.endsWith(\"/assets/panchang/hero-season-state.mjs\")"),"optional module lazy cache route");
assert(!installer.includes('shell.append("assets/panchang/hero-season-state.mjs")'),"no shell precache");
console.log("PASS six hero selectors, Darshan decorative-only scope, 400 exact neutral phase samples, transitions, generation clock handoff, pure helper, astronomy and lazy cache guards.");
