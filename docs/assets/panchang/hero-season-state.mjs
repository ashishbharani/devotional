/* Illustrative seasonal atmosphere only, independent of astronomy, forecasts,
   traditional dates and ritual timings. Uses an already selected site location.
   Indic approximate civil bands follow the site's Seasonal Practice guide
   (CCRAS overview noted there); not a region's actual climate or calendar date.
   Temperate fallback uses conventional 3-month civil bands, not weather.
   Equatorial, polar, unsupported or invalid locations retain neutral art. */
const palette=(sky,ambient,cloudTempo)=>Object.freeze({sky:Object.freeze(sky),ambient:Object.freeze(ambient),cloudTempo});
const WEATHER=Object.freeze({
 neutral:[0,0,0,0,0],shishira:[.35,0,.8,.18,.17],vasanta:[.45,0,.12,.45,.25],
 grishma:[.18,0,0,.38,.10],varsha:[.8,.72,.18,.65,.18],sharada:[.4,0,.14,.24,.18],
 hemanta:[.40,0,.55,.24,.16],spring:[.40,0,.10,.4,.20],summer:[.18,0,0,.35,.12],
 autumn:[.35,0,.17,.35,.16],winter:[.35,0,.55,.18,.16]
});
const NEUTRAL=palette([1,1,1],[1,1,1],1);
const PALETTES=Object.freeze({
 shishira:palette([.97,1.005,1.035],[.985,1.005,1.015],.92),
 vasanta:palette([1.025,1.015,.985],[1.02,1.015,.995],1.02),
 grishma:palette([1.045,1.015,.96],[1.03,1.01,.975],.90),
 varsha:palette([.96,1.005,1.065],[.985,1.005,1.035],1.20),
 sharada:palette([1.025,1.005,.985],[1.02,1.005,.99],1.00),
 hemanta:palette([.985,1.005,1.03],[.99,1.005,1.02],.94),
 spring:palette([1.025,1.015,.985],[1.02,1.015,.995],1.02),
 summer:palette([1.045,1.015,.96],[1.03,1.01,.975],.90),
 autumn:palette([1.025,1.005,.985],[1.02,1.005,.99],1.00),
 winter:palette([.97,1.005,1.035],[.985,1.005,1.015],.92)
});
const INDIC=[[1,15,"shishira"],[3,15,"vasanta"],[5,15,"grishma"],[7,15,"varsha"],[9,15,"sharada"],[11,15,"hemanta"]];
const NORTH=[[3,1,"spring"],[6,1,"summer"],[9,1,"autumn"],[12,1,"winter"]];
const SOUTH=[[3,1,"autumn"],[6,1,"winter"],[9,1,"spring"],[12,1,"summer"]];
const day=(year,month,date)=>{
 const d=new Date(0);d.setUTCFullYear(year,month-1,date);return d.getTime()/86400000;
};
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
function result(scheme,id,p,effects=WEATHER.neutral){
 return {scheme,id,sky:[...p.sky],ambient:[...p.ambient],cloudTempo:p.cloudTempo,effects:Object.fromEntries(["cloud","rain","fog","wind","interior"].map((k,i)=>[k,effects[i]])),illustrative:true};
}
const neutral=()=>result("neutral","neutral",NEUTRAL);
export function getHeroSeasonState(instant,where){
 if(!(instant instanceof Date)||!Number.isFinite(instant.getTime())||!where
  ||!Number.isFinite(where.latitude)||Math.abs(where.latitude)>90
  ||!Number.isFinite(where.longitude)||Math.abs(where.longitude)>180
  ||typeof where.timezone!=="string"||!where.timezone)return neutral();
 let bands,scheme;
 // This is the site’s approximate Indic calendar palette, not a claim about
 // onset of monsoon, climate zone, snowfall or precise local seasonal dates.
 if(["Asia/Kolkata","Asia/Calcutta"].includes(where.timezone)&&where.latitude>=6&&where.latitude<=38&&where.longitude>=67&&where.longitude<=98){
  bands=INDIC;scheme="indic-calendar-approx";
 }else if(Math.abs(where.latitude)>=25&&Math.abs(where.latitude)<=60){
  bands=where.latitude>0?NORTH:SOUTH;scheme="temperate-calendar-approx";
 }else return neutral();
 let local;
 try{
  const f=new Intl.DateTimeFormat("en-CA",{timeZone:where.timezone,calendar:"gregory",numberingSystem:"latn",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"});
  local=Object.fromEntries(f.formatToParts(instant).filter(p=>p.type!=="literal").map(p=>[p.type,Number(p.value)]));
 }catch{return neutral();}
 const {year,month,day:date,hour,minute,second}=local;
 if(!Number.isInteger(year)||year<100||year>9998||!Number.isInteger(date))return neutral();
 const at=day(year,month,date)+(hour*3600+minute*60+second)/86400;
 const boundaries=[year-1,year,year+1].flatMap(y=>bands.map(([m,d,id])=>({at:day(y,m,d),id})));
 const i=boundaries.findIndex(b=>b.at>at)-1;
 if(i<1||i>=boundaries.length-1)return neutral();
 const current=boundaries[i],before=boundaries[i-1],after=boundaries[i+1];
 let a=current,b=current,t=0;
 // A 14-day smooth transition centred on each approximate civil boundary.
 if(at-current.at<7){a=before;b=current;t=smooth((at-current.at+7)/14);}
 else if(after.at-at<7){a=current;b=after;t=smooth((at-after.at+7)/14);}
 const p=PALETTES[a.id],q=PALETTES[b.id];
 return result(scheme,current.id,{sky:mix(p.sky,q.sky,t),ambient:mix(p.ambient,q.ambient,t),
  cloudTempo:p.cloudTempo+(q.cloudTempo-p.cloudTempo)*t},mix(WEATHER[a.id],WEATHER[b.id],t));
}
