// Exact independent USNO source fixtures; no network access during tests.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { calculatePanchangDay, calculatePanchangMonth } from "../docs/assets/panchang/panchang-adapter.mjs";
import { solarEvents, moonEvents } from "../docs/assets/panchang/astronomy.mjs";
import { localDayBounds, localDateKey } from "../docs/assets/panchang/date-time.mjs";
import { MOON_REFERENCES } from "./fixtures/moon-reference.mjs";
const json = JSON.parse(await readFile(new URL("./fixtures/usno-international-reference.json", import.meta.url), "utf8"));
const labels = ["sunrise","sunset","moonrise","moonset"];
const minute = d => Math.round(d.getTime()/60000);
const events = (date, location) => ({...solarEvents(date, location, localDayBounds(date,location.timezone,location.timezoneOffset)), ...moonEvents(date,location)});
let paired=0, absent=0;
for (const row of MOON_REFERENCES) {
  const location={...row, altitude:0, timezone:"Asia/Kolkata", timezoneOffset:330};
  const day=events(row.date,location);
  for(const field of labels) {
    if(row[field]===null) assert.equal(day[field],null,field);
    else {assert.ok(day[field]); assert.equal(minute(day[field]),minute(new Date(row.date+"T"+row[field]+":00+05:30")),field);}
  }
}
for(const row of json.cases){
  const {date,latitude,longitude,timezone,timezoneOffset,id}=row;
  const location={id,name:id,latitude,longitude,timezone,timezoneOffset,altitude:0};
  const bounds=localDayBounds(date,timezone,timezoneOffset);
  assert.equal(+bounds.start,+new Date(row.utcStart));assert.equal(+bounds.end,+new Date(row.utcEnd));
  const refs=Object.fromEntries(labels.map(x=>[x,new Set()]));
  for(const req of row.referenceRequests){
    assert.equal(createHash("sha256").update(req.raw).digest("hex"),req.sha256);
    const data=JSON.parse(req.raw).properties.data;
    assert.equal(data.tz*60,req.offsetMinutes);assert.equal(data.isdst,false);
    for(const [kind,source] of [["sun",data.sundata],["moon",data.moondata]]) for(const e of source){
      if(!["Rise","Set"].includes(e.phen)||!e.time)continue;
      const d=new Date(Date.parse(date+"T"+e.time+":00Z")-req.offsetMinutes*60000);
      if(d>=bounds.start&&d<bounds.end&&localDateKey(d,timezone)===date)refs[kind+e.phen.toLowerCase()].add(+d);
    }
  }
  const day=events(date,location);
  // Match the actual rounded reference minute, not invented reference seconds;
  // native Swiss tolerance and every prior golden test remain unchanged.
  for(const field of labels){
    assert.ok(refs[field].size<=1,id+field);
    if(!refs[field].size){assert.equal(day[field],null,id+field);absent++;}
    else {assert.ok(day[field]);assert.equal(minute(day[field]),minute(new Date([...refs[field]][0])),id+field);paired++;}
  }
  const result=await calculatePanchangDay(date,{location,convention:"amanta"});
  for(const field of labels)assert.equal(result[field]?.getTime()??null,day[field]?.getTime()??null,id+field);
  if(id.startsWith("tromso")){
    assert.equal(result.state,"unsupported-sunrise-boundary");assert.equal(result.error,true);
    assert.ok(result.missingBoundaries.includes("sunrise")&&result.missingBoundaries.includes("sunset"));
    for(const key of ["tithis","sunriseTithi","sunriseNakshatra","festivals","observances","shubhMuhurtas","rahuKalam"])assert.equal(result[key],undefined,key);
    const copy=structuredClone(result);assert.equal(copy.moonrise?.getTime()??null,result.moonrise?.getTime()??null);
    const [year,month]=date.split("-").map(Number);const days=await calculatePanchangMonth(year,month,{location,convention:"amanta"});
    assert.equal(days.filter(d=>d.state==="unsupported-sunrise-boundary").length,days.length);
    assert.ok(days.every(d=>d.error===true&&d.sunriseTithi===undefined));
  }else{
    assert.equal(result.state,undefined);assert.equal(result.error,undefined);assert.ok(result.sunriseTithi.name);assert.equal(result.locationDate,date);
  }
}
assert.equal(json.cases.length,6);assert.equal(paired,17);assert.equal(absent,7);
await assert.rejects(calculatePanchangDay("2026-02-31",{location:{latitude:69,longitude:19,timezone:"Europe/Oslo"},convention:"amanta"}),/Invalid Panchang date/);
await assert.rejects(calculatePanchangDay("2026-06-21",{location:{latitude:69,longitude:19,timezone:"bad-zone"},convention:"amanta"}),RangeError);
console.log("PASS USNO rounded minutes: 8 former India reference rows (now exercised), 6 international cases, 17 paired and 7 absent fields, 2 DST 23h windows, +14 date line, typed polar 61 unavailable monthly records, no ritual values, invalid input remains error.");

 // Independent historical civil boundaries and non-hour DST (source metadata
 // retained separately; published minutes are not invented seconds).
const civil = JSON.parse(await readFile(new URL("./fixtures/usno-civil-boundary-reference.json", import.meta.url), "utf8"));
let civilPaired = 0;
const apiaMoonsets = [];
const civilResults = new Map();
for (const row of civil.cases) {
  const location={id:row.timezone,name:row.timezone,latitude:row.latitude,longitude:row.longitude,timezone:row.timezone,timezoneOffset:row.offset,altitude:0};
  const bounds=localDayBounds(row.date,location.timezone,location.timezoneOffset);
  assert.equal(+bounds.start,+new Date(row.start));assert.equal(+bounds.end,+new Date(row.end));
  assert.equal(localDateKey(bounds.start,location.timezone),row.date);
  assert.equal(localDateKey(new Date(+bounds.end-1),location.timezone),row.date);
  assert.notEqual(localDateKey(new Date(+bounds.start-1),location.timezone),row.date);
  assert.notEqual(localDateKey(bounds.end,location.timezone),row.date);
  const event=events(row.date,location);
  for(const [index,label] of civil.fields.entries()) {
    const ref=row.events[index];
    if(ref==="HOLD") { if(event[label]) apiaMoonsets.push(event[label]);continue; }
    assert.ok(event[label],row.date+" "+label);
    assert.equal(minute(event[label]),minute(new Date(ref)),row.date+" "+label);
    civilPaired++;
  }
  const amanta=await calculatePanchangDay(row.date,{location,convention:"amanta"});
  const purnimanta=await calculatePanchangDay(row.date,{location,convention:"purnimanta"});
  for(const day of [amanta,purnimanta]){
    assert.equal(day.error,undefined);
    assert.equal(day.locationDate,row.date);
    assert.ok(day.sunriseTithi.name&&day.sunriseNakshatra.name&&day.sunriseYoga.name&&day.sunriseKarana.name);
    assert.ok(day.shubhMuhurtas.brahma);
    assert.equal(localDateKey(day.nextSunrise,location.timezone),localDateKey(bounds.end,location.timezone));
    for(const label of civil.fields)assert.equal(day[label]?.getTime()??null,event[label]?.getTime()??null);
  }
  assert.equal(amanta.sunriseTithi.index,purnimanta.sunriseTithi.index);
  civilResults.set(row.date,{location,amanta});
}
assert.equal(civilPaired,22);
// The same rounded USNO event lies exactly at the excluded local-date
// boundary. Do not treat its minute-level reference as a membership ruling.
assert.equal(apiaMoonsets.length,1);
assert.equal(minute(apiaMoonsets[0]),minute(new Date(civil.hold.event)));
const apia=civilResults.get("2011-12-29").location;
assert.throws(()=>localDayBounds("2011-12-30",apia.timezone,apia.timezoneOffset),/Civil date does not exist/);
await assert.rejects(calculatePanchangDay("2011-12-30",{location:apia,convention:"amanta"}),/Civil date does not exist/);
assert.equal(+civilResults.get("2011-12-29").amanta.nextSunrise,+civilResults.get("2011-12-31").amanta.sunrise);
const sao=civilResults.get("2018-11-03").location;
assert.equal(+civilResults.get("2018-11-03").amanta.nextSunrise,+civilResults.get("2018-11-04").amanta.sunrise);
for(const convention of ["amanta","purnimanta"]){
  const saoMonth=await calculatePanchangMonth(2018,11,{location:sao,convention});
  assert.equal(saoMonth.length,30);assert.equal(saoMonth.filter(d=>d.error).length,0);
  const apiaMonth=await calculatePanchangMonth(2011,12,{location:apia,convention});
  assert.equal(apiaMonth.filter(d=>!d.error).length,30);
  const skipped=apiaMonth.filter(d=>d.error);
  assert.equal(skipped.length,1);assert.equal(skipped[0].date,"2011-12-30");
  assert.equal(skipped[0].state,"nonexistent-civil-date");
  assert.equal(skipped[0].sunriseTithi,undefined);assert.equal(skipped[0].shubhMuhurtas,undefined);
}
console.log("PASS civil-date boundary repair: 22 USNO rounded fields, one reference membership HOLD, both traditions, exact adjacent dates and four actual monthly calendars.");
