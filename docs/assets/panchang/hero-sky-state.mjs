/* Shared, lazy, local calculated sky state for visible outdoor scenes and
   explicitly selected Auto reading light. Uses the existing pinned Panchang
   astronomy and site-selected location; never requests device geolocation. */
import { astronomy } from "./panchang-engine.mjs";
import { localDateKey, localDayBounds } from "./date-time.mjs";
import { solarEvents, moonEvents } from "./astronomy.mjs";
import { loadSettings } from "./settings.mjs";

export const getSiteLocation=()=>loadSettings().location;
// Seasonal art is optional and independent of the astronomical result/cache.
// A missing offline season module must never degrade calculated sky behavior.
let seasonModule;
export async function getIllustrativeHeroSeason(instant,where=getSiteLocation()){
 try{const mod=await(seasonModule??=import("./hero-season-state.mjs").catch(()=>null));return mod?.getHeroSeasonState(instant,where)||null;}
 catch{return null;}
}
const eventsCache=new Map(),stateCache=new Map();
const smooth01=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)};
export function getLocalSkyState(instant=new Date(),where=getSiteLocation()){
 if(!(instant instanceof Date)||!Number.isFinite(instant.getTime())
  ||!where||!Number.isFinite(where.latitude)||!Number.isFinite(where.longitude)
  ||Math.abs(where.latitude)>90||Math.abs(where.longitude)>180||!where.timezone)throw new Error("Astronomical time/location unavailable");
 const dayKey=localDateKey(instant,where.timezone);
 const eventKey=[dayKey,where.latitude,where.longitude,where.altitude,where.timezone].join("|");
 // Cache exact instant, avoiding any hidden rounding of astronomical results.
 const stateKey=eventKey+"|"+instant.getTime();
 if(stateCache.has(stateKey))return stateCache.get(stateKey);
 const observer=new astronomy.Observer(where.latitude,where.longitude,where.altitude||0);
 const altitude=(body,date=instant,refraction=null)=>{
  const eq=astronomy.Equator(body,date,observer,true,true);
  return astronomy.Horizon(date,observer,eq.ra,eq.dec,refraction).altitude;
 };
 const sunAltitude=altitude(astronomy.Body.Sun),moonAltitude=altitude(astronomy.Body.Moon,instant,"normal");
 let daily=eventsCache.get(eventKey);
 if(!daily){
  const bounds=localDayBounds(dayKey,where.timezone,where.timezoneOffset??0);
  daily={...solarEvents(dayKey,where,bounds),...moonEvents(dayKey,where,bounds)};
  if(eventsCache.size>16)eventsCache.clear();eventsCache.set(eventKey,daily);
 }
 const above=(rise,set,alt)=>{
  if(rise&&set)return rise<set ? instant>=rise&&instant<set : instant<set||instant>=rise;
  // Poles or civil days with a missing rise/set retain computed altitude;
  // no invented rise/set times or fixed clock-time assumptions.
  return alt>0;
 };
 const moonAbove=above(daily.moonrise,daily.moonset,moonAltitude);
 const sunAbove=above(daily.sunrise,daily.sunset,sunAltitude);
 const rising=altitude(astronomy.Body.Sun,new Date(instant.getTime()+300000))>sunAltitude;
 const near=(event)=>event&&Math.abs(instant-event)<=10*60000;
 let name;
 if(near(daily.sunrise))name="Sunrise";
 else if(near(daily.sunset))name="Sunset";
 else if(sunAbove)name="Daylight";
 else if(sunAltitude>=-6)name=rising?"Dawn":"Dusk";
 else if(sunAltitude>=-18)name=rising?"Morning twilight":"Evening twilight";
 else name="Night";
 const phaseAngle=astronomy.MoonPhase(instant),phaseFraction=astronomy.Illumination(astronomy.Body.Moon,instant).phase_fraction;
 if(!Number.isFinite(phaseAngle)||!Number.isFinite(phaseFraction)||phaseFraction<0||phaseFraction>1)throw new Error("Invalid lunar phase");
 const state={name,moonAbove,sunAbove,sunAltitude,moonAltitude,rising,phaseAngle,phaseFraction,
  daylight:smooth01((sunAltitude+10)/13),highDay:smooth01((sunAltitude-3)/26),
  daily,locationName:where.name,timezone:where.timezone,defaultLocation:where.id==="delhi"&&!where.source,dayKey};
 if(stateCache.size>32)stateCache.clear();stateCache.set(stateKey,state);
 return state;
}
