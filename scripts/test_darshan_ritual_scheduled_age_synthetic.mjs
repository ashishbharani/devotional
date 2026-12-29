/* Actual shower source, deterministic overdue-timer lifecycle fixture. No browser or media. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';
const bytes=readFileSync(process.argv[2]||'docs/javascripts/living-light-ritual.js');
const blob=createHash('sha1').update(Buffer.concat([Buffer.from('blob '+bytes.length+'\0'),bytes])).digest('hex');
assert.equal(blob,'fb3e74c3aa0db9c2db35e4889705eb208e513a51');
const src=bytes.toString('utf8'),a=src.indexOf('let showerGeneration=0,'),b=src.indexOf('const stopMotionShower=',a);
assert(a>=0&&b>a);
const original=src.slice(a,b);
const starts=[0,960,1910,2850,3780,4720,5670,6630,7560,8500,9460,10410,11360,12310,13250];
const minSpacing=Math.min(...starts.slice(1).map((v,i)=>v-starts[i]));
assert.equal(minSpacing,930);assert(529+1939+100<3*minSpacing);
function expected(total,index,elapsed){
 const start=starts[index],late=Math.max(0,Math.floor(elapsed-start)),out=[];
 for(let j=0;j<total;j++){
  const i=j+index*53,band=i%3;
  let delay=i*97%530,duration=1160+i*119%780;
  if(j===total-1){delay=430;duration=1780;}
  if(index===starts.length-1&&j===total-1){delay=420;duration=1330;}
  const lifespan=Math.min(duration,15000-start-delay);
  if(late>=delay+lifespan)continue;
  out.push({at:elapsed,delay:delay-late,duration:lifespan,turn:(i*37%360)+'deg',
   x:(band===0?83+(i*17%15):band===1?35+(i*19%20):(i%2===0?54+(i*17%9):79+(i*17%17)))+'%'});
 }
 return out;
}
function run(total,stallUntil=null){
 let now=0,id=0,max=0;const timers=new Map(),created=[],counts=[],words={textContent:''};
 const petals={children:[],clientHeight:193,replaceChildren(){this.children.length=0},append(frag){
  for(const dot of frag.children){this.children.push(dot);dot.parent=this;created.push({at:now,delay:parseInt(dot.values['--delay']),duration:parseInt(dot.values['--dur']),turn:dot.values['--turn'],x:dot.values['--x']})}
  max=Math.max(max,this.children.length);counts.push({at:now,count:this.children.length,created:frag.children.length});
 }};
 const context={performance:{now:()=>now},matchMedia:()=>({matches:total===18}),words,petals,petalTimer:null,root:{hasAttribute:()=>false},
  setTimeout:(fn,ms)=>{const key=++id;timers.set(key,{at:now+ms,fn});return key},clearTimeout:key=>timers.delete(key),
  document:{createDocumentFragment:()=>({children:[],append(dot){this.children.push(dot)}}),createElement:()=>{const d={values:{},parent:null,addEventListener(){},remove(){const p=this.parent;if(p){const i=p.children.indexOf(this);if(i>=0)p.children.splice(i,1);this.parent=null}}};d.style={setProperty:(k,v)=>d.values[k]=v};return d;}}
 };
 runInNewContext(original,context);
 context.shower();
 const expectedRows=[...expected(total,0,0)];
 let wave=1;
 if(stallUntil!==null)now=stallUntil;
 while(timers.size){
  const [key,timer]=[...timers].sort((x,y)=>x[1].at-y[1].at||x[0]-y[0])[0];
  now=Math.max(now,timer.at);timers.delete(key);
  if(wave<starts.length){assert.equal(timer.at,starts[wave]);expectedRows.push(...expected(total,wave,now));wave++}
  timer.fn();
 }
 assert.deepEqual(created,expectedRows,'Actual source events match independent scheduled-age formula exactly');
 assert.equal(words.textContent,'The flower offering is complete.');
 assert.equal(now,15000);assert.equal(petals.children.length,0);
 assert(max<=3*total,'At most three live/grace windows overlap even without animationend delivery');
 if(stallUntil===null)assert.equal(created.length,starts.length*total);
 else{
  assert(created.length<starts.length*total,'Expired overdue waves are intentionally not restarted');
  assert(created.some(e=>e.at===stallUntil&&e.delay<0),'Surviving partial petals resume with negative CSS delay');
  assert(counts.filter(x=>x.at===stallUntil).every(x=>x.count<=3*total));
 }
 return{total,stallUntil,created:created.length,max,completed:now,atStall:counts.filter(x=>x.at===stallUntil)};
}
const receipts=[run(25),run(18),run(25,9000),run(18,9000)];
console.log('PASS actual scheduled-age shower normal + burst',JSON.stringify(receipts));
