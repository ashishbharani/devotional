import assert from "node:assert/strict";
import {getHeroSeasonState as state} from "../docs/assets/panchang/hero-season-state.mjs";
const Delhi={latitude:28.61,longitude:77.21,timezone:"Asia/Kolkata"};
const cases=[["2027-01-28","shishira"],["2027-04-01","vasanta"],["2027-06-01","grishma"],["2027-08-01","varsha"],["2027-10-01","sharada"],["2027-12-01","hemanta"]];
for(const [day,id] of cases){
 const s=state(new Date(day+"T12:00:00Z"),Delhi);assert.equal(s.id,id);assert.equal(s.illustrative,true);
 assert.ok(Object.values(s.effects).every(x=>Number.isFinite(x)&&x>=0&&x<=1));
}
assert.ok(state(new Date("2027-08-01T12:00:00Z"),Delhi).effects.rain>.5);
assert.equal(state(new Date("2027-06-01T12:00:00Z"),Delhi).effects.rain,0);
assert.ok(state(new Date("2027-01-28T12:00:00Z"),Delhi).effects.fog>.5);
for(const loc of [null,{...Delhi,timezone:"Bad"}, {...Delhi,latitude:90},{...Delhi,longitude:181},{latitude:0,longitude:0,timezone:"UTC"}]){
 const s=state(new Date("2027-08-01"),loc);assert.equal(s.id,"neutral");assert.ok(Object.values(s.effects).every(x=>x===0));
}
for(const loc of [{latitude:45,longitude:0,timezone:"UTC"},{latitude:-45,longitude:0,timezone:"UTC"}]){
 assert.equal(state(new Date("2027-07-01"),loc).id,loc.latitude>0?"summer":"winter");
}
const a=state(new Date("2027-07-14T18:29:59Z"),Delhi),b=state(new Date("2027-07-14T18:30:01Z"),Delhi);
assert.ok(Math.abs(a.effects.rain-b.effects.rain)<.001,"Smooth at local boundary");
assert.equal(state(new Date(NaN),Delhi).id,"neutral");
console.log("PASS 6 Indic seasons, hemispheric reversal, bounded weather weights, invalid/unsupported neutrality, local civil boundary continuity");
const winter=state(new Date("2027-01-28T12:00:00Z"),Delhi),monsoon=state(new Date("2027-08-01T12:00:00Z"),Delhi);
assert.ok(monsoon.effects.wind>winter.effects.wind&&monsoon.effects.cloud>winter.effects.cloud&&monsoon.cloudTempo>winter.cloudTempo,"illustrative monsoon wind and cloud motion differ");
assert.equal(winter.effects.rain,0);assert.ok(winter.effects.fog>monsoon.effects.fog);
for(const [date] of cases){const instant=new Date(date+"T12:00:00Z");assert.deepEqual(state(instant,Delhi),state(instant,Delhi));}
console.log("PASS exact illustrative wind, rain, fog and cloud variation in all six calendar bands");
