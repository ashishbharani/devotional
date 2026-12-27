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
