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

// Independent, higher-resolution model comparison for the existing Apia
// rounded-USNO HOLD. The standard sea-level model event is not an observation
// and does not establish actual atmospheric or terrain-dependent membership.
const apiaModel = JSON.parse(await readFile(new URL("./fixtures/jpl-apia-moonset-reference.json", import.meta.url), "utf8"));
assert.equal(createHash("sha256").update(apiaModel.raw, "utf8").digest("hex"), apiaModel.rawSha256);
assert.equal(Buffer.byteLength(apiaModel.raw, "utf8"), apiaModel.rawUtf8Bytes);
assert.match(apiaModel.raw, /^API VERSION: 1\.2\nAPI SOURCE: NASA\/JPL Horizons API/);
assert.match(apiaModel.raw, /Target body name: Moon \(301\)\s+\{source: DE441\}/);
assert.match(apiaModel.raw, /Center body name: Earth \(399\)\s+\{source: DE441\}/);
assert.match(apiaModel.raw, /Center geodetic : 188\.25, -13\.8333, 0\.0\s+\{E-lon\(deg\),Lat\(deg\),Alt\(km\)\}/);
assert.match(apiaModel.raw, /Center pole\/equ : ITRF93/);
assert.match(apiaModel.raw, /Atmos refraction: NO \(AIRLESS\)/);
assert.match(apiaModel.raw, /Azi_\(a-app\), Elev_\(a-app\),\s+Ang-diam,/);
assert.equal(apiaModel.nominalRefractionArcminutes, 34);
assert.equal(apiaModel.cadenceSeconds, 1);
assert.equal(apiaModel.expectedEpochs, 61);
const modelMatch = apiaModel.raw.match(/\$\$SOE\n([\s\S]+?)\n\$\$EOE/);
assert.ok(modelMatch);
const modelSamples = modelMatch[1].trim().split("\n").map(line => {
  const cells = line.split(",").map(x => x.trim());
  assert.equal(cells.length, 7);
  assert.equal(cells[6], "");
  const epoch = cells[0].match(/^2011-Dec-30 (\d\d:\d\d:\d\d)\.000$/);
  assert.ok(epoch, cells[0]);
  const utc = Date.parse("2011-12-30T" + epoch[1] + "Z");
  const elevation = Number(cells[4]);
  const diameter = Number(cells[5]);
  assert.ok(cells[4] && cells[5] && Number.isFinite(elevation) && Number.isFinite(diameter));
  assert.ok(elevation >= -90 && elevation <= 90 && diameter > 0);
  // Airless apparent elevation in degrees; diameter in arcseconds. Semidiameter
  // converts diameter/(2*3600). Adopt USNO's 34' nominal horizon refraction.
  return {utc, residual: elevation + diameter / 7200 + 34 / 60};
});
assert.equal(modelSamples.length, apiaModel.expectedEpochs);
assert.equal(modelSamples[0].utc, Date.parse(apiaModel.referenceStart));
assert.equal(modelSamples.at(-1).utc, Date.parse(apiaModel.referenceEnd));
for (let i = 1; i < modelSamples.length; i++) {
  assert.equal(modelSamples[i].utc - modelSamples[i - 1].utc, 1000);
  assert.ok(modelSamples[i].residual < modelSamples[i - 1].residual);
}
const crossings = modelSamples.flatMap((row, i) =>
  i && modelSamples[i - 1].residual > 0 && row.residual < 0
    ? [[modelSamples[i - 1].utc, row.utc]] : []);
assert.equal(crossings.length, 1);
const [modelStart, modelEnd] = crossings[0];
assert.deepEqual(crossings[0], apiaModel.expectedBracket.map(x => Date.parse(x)));
const cutoff = Date.parse(apiaModel.civilCutoff);
assert.equal(cutoff, Date.parse(civil.hold.event)); // original USNO minute HOLD
assert.ok(modelEnd < cutoff);
assert.ok(modelSamples.find(x => x.utc === cutoff).residual < 0);
const before = civilResults.get(apiaModel.beforeDate);
const after = civilResults.get(apiaModel.afterDate);
const beforeLocation = before.location;
const afterLocation = after.location;
for (const location of [beforeLocation, afterLocation]) {
  assert.equal(location.latitude, apiaModel.latitude);
  assert.equal(location.longitude, apiaModel.longitude);
  assert.equal(location.altitude, apiaModel.altitudeMetres);
  assert.equal(location.timezone, apiaModel.timezone);
}
assert.equal(beforeLocation.timezoneOffset, apiaModel.beforeOffsetMinutes);
assert.equal(afterLocation.timezoneOffset, apiaModel.afterOffsetMinutes);
const beforeBounds = localDayBounds(apiaModel.beforeDate, apiaModel.timezone, apiaModel.beforeOffsetMinutes);
const afterBounds = localDayBounds(apiaModel.afterDate, apiaModel.timezone, apiaModel.afterOffsetMinutes);
assert.equal(+beforeBounds.start, Date.parse("2011-12-29T10:00:00Z"));
assert.equal(+beforeBounds.end, cutoff);
assert.equal(+afterBounds.start, cutoff);
assert.equal(+afterBounds.end, Date.parse("2011-12-31T10:00:00Z"));
assert.throws(() => localDayBounds(apiaModel.skippedDate, apiaModel.timezone, apiaModel.beforeOffsetMinutes), /Civil date does not exist/);
const earlierMoonset = before.amanta.moonset;
assert.ok(earlierMoonset instanceof Date);
assert.ok(+earlierMoonset >= modelStart && +earlierMoonset < modelEnd);
assert.equal(localDateKey(earlierMoonset, apiaModel.timezone), apiaModel.beforeDate);
assert.equal(after.amanta.moonset, null);
assert.equal(apiaMoonsets.length, 1);
assert.equal(+apiaMoonsets[0], +earlierMoonset);
console.log("PASS independent JPL DE441 Apia standard-model membership: 61 one-second samples, one descending crossing in 09:59:51–52 UTC, before IANA skip boundary; original rounded-USNO HOLD and observational uncertainty retained.");
