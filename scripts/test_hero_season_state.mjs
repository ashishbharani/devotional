/* Pure calendar palette tests. No astronomy/weather calls or storage access. */
import assert from "node:assert/strict";
import {getHeroSeasonState as season} from "../docs/assets/panchang/hero-season-state.mjs";
const india={latitude:28.6,longitude:77.2,timezone:"Asia/Kolkata"};
const southIndia={latitude:13.08,longitude:80.27,timezone:"Asia/Kolkata"};
const london={latitude:51.5,longitude:-.126,timezone:"Europe/London"};
const sydney={latitude:-33.87,longitude:151.21,timezone:"Australia/Sydney"};
const tropical={latitude:1.35,longitude:103.82,timezone:"Asia/Singapore"};
const arctic={latitude:69.65,longitude:18.95,timezone:"Europe/Oslo"};
const date=s=>new Date(s);
let cases=0;
const eq=(a,b)=>{assert.deepEqual(a,b);cases++;};
const ok=(a)=>{assert(a);cases++;};
for(const [month,id] of [["01","shishira"],["03","vasanta"],["05","grishma"],["07","varsha"],["09","sharada"],["11","hemanta"]]){
 const t=date("2026-"+month+"-26T12:00:00Z");
 eq(season(t,india).id,id);eq(season(t,southIndia).id,id);
 eq(season(t,india).scheme,"indic-calendar-approx");
 ok(season(t,india).illustrative);
}
const before=date("2026-03-14T18:29:59Z"),after=date("2026-03-14T18:30:00Z");
eq(season(before,india).id,"shishira");eq(season(after,india).id,"vasanta");
const p=season(before,india),q=season(after,india);
ok(Math.max(...p.sky.map((v,i)=>Math.abs(v-q.sky[i])))<.000001);
ok(Math.max(...p.ambient.map((v,i)=>Math.abs(v-q.ambient[i])))<.000001);
ok(Math.abs(p.cloudTempo-q.cloudTempo)<.000001);
eq(season(date("2026-01-01T00:00:00Z"),india).id,"hemanta");
eq(season(date("2028-02-29T00:00:00Z"),india).id,"shishira");
eq(season(date("2026-06-15T12:00:00Z"),london).id,"summer");
eq(season(date("2026-06-15T12:00:00Z"),sydney).id,"winter");
eq(season(date("2026-12-15T12:00:00Z"),london).id,"winter");
eq(season(date("2026-12-15T12:00:00Z"),sydney).id,"summer");
eq(season(date("2026-06-15T12:00:00Z"),london).scheme,"temperate-calendar-approx");
const neutral={scheme:"neutral",id:"neutral",sky:[1,1,1],ambient:[1,1,1],cloudTempo:1,illustrative:true};
for(const w of [tropical,arctic,null,{}, {...india,latitude:NaN},{...india,longitude:Infinity},{...london,timezone:"bad/timezone"},{...india,timezone:""},{...india,latitude:0}]){
 eq(season(date("2026-07-15T12:00:00Z"),w),neutral);
}
eq(season(new Date(NaN),india),neutral);
const alias={...india,timezone:"Asia/Calcutta"};eq(season(date("2026-07-24T12:00:00Z"),alias),season(date("2026-07-24T12:00:00Z"),india));
const mut=season(date("2026-07-24T12:00:00Z"),india);mut.sky[0]=100;mut.ambient[0]=100;
ok(season(date("2026-07-24T12:00:00Z"),india).sky[0]<1.1);
for(const w of [india,london,sydney,tropical,arctic]){
 for(let d=0;d<366;d++){
  const v=season(new Date(Date.UTC(2028,0,1+d,12)),w);
  ok(v.sky.every(x=>x>=.95&&x<=1.07)&&v.ambient.every(x=>x>=.97&&x<=1.04)&&v.cloudTempo>=.89&&v.cloudTempo<=1.21);
 }
}
console.log("PASS "+cases+" pure seasonal assertions; exact local-time boundaries, smooth transitions, hemisphere, neutral fallback, bounded values.");
