/* Native lossless clean-plate asset feasibility, test only. No deployment. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {gzipSync,gunzipSync} from "node:zlib";
import {chromium} from "playwright";
const root="work/darshan-bell-native-assets";mkdirSync(root,{recursive:true});
const sha=b=>createHash("sha256").update(b).digest("hex");
const blob=b=>createHash("sha1").update(Buffer.concat([Buffer.from("blob "+b.length+"\0"),b])).digest("hex");
const image=readFileSync("docs/assets/living-light/c143acafc1a27244.webp");
assert.equal(sha(image),"c143acafc1a27244d250099c7110f4051e8befd884ddf9c322bcda1bc163f574");
const src=readFileSync("scripts/darshan_bell_media_342_candidate.js");
assert.equal(blob(src),"b08dcc8c212f606c6223d960eecd6daf7afde331");
const text=src.toString("utf8");
function exactSpan(a,b){assert.equal(text.split(a).length,2);assert.equal(text.split(b).length,2);return text.slice(text.indexOf(a),text.indexOf(b));}
const native=exactSpan("const area=","// Only erase")+exactSpan("function* buildBellPatches()","function failBellPreparation(");
const expected=[
 [58,0,131,272,"403057985705dcc0d97e1e4b20a450b3c73d68c72954db785514d1a35392dcd5"],
 [8,0,98,327,"dfc8c0e5cd0fcd814c2faedbb757b7e57e4b4d55469bc16cd084d045f0dcb206"],
 [965,0,130,228,"625f22b3a62266ef1fe512f06554eb9ce77bb301c6bba6181650c4f3db56c057"],
 [912,0,107,324,"d0c895b8adf63c14a15e84927c3e44481520d31d5594223a8c23f3a253226d57"]
];
let browser=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
try{
 assert.equal(browser.version(),"151.0.7922.34");
 const context=await browser.newContext({serviceWorkers:"block",offline:true});let attempted=[];
 await context.route("**/*",r=>{attempted.push(r.request().resourceType());return r.abort();});
 const p=await context.newPage();await p.setContent('<img id="source" src="data:image/webp;base64,'+image.toString("base64")+'">'); 
 const result=await p.evaluate(async native=>{
  const plate=document.getElementById("source");await plate.decode();
  if(plate.naturalWidth!==1672||plate.naturalHeight!==941)throw Error("Exact image dimensions required");
  const patches=new Function("plate",native+";const it=buildBellPatches();for(;;){const r=it.next();if(r.done)return r.value;}")(plate);
  const pack=a=>{let str="";for(let i=0;i<a.length;i+=8192)str+=String.fromCharCode(...a.subarray(i,i+8192));return btoa(str);};
  const clone=(source,w,h)=>{const c=document.createElement("canvas");c.width=w;c.height=h;const ctx=c.getContext("2d");ctx.drawImage(source,0,0);return pack(ctx.getImageData(0,0,w,h).data);};
  const rows=[];
  for(const {canvas,x,y} of patches){
   const w=canvas.width,h=canvas.height,ctx=canvas.getContext("2d"),raw=ctx.getImageData(0,0,w,h).data,raw64=pack(raw);
   const png=canvas.toDataURL("image/png"),im=new Image();im.src=png;await im.decode();
   const bmp=await createImageBitmap(await (await fetch(png)).blob());
   const roundImage=clone(im,w,h),roundBitmap=clone(bmp,w,h);bmp.close();
   const q=document.createElement("canvas");q.width=w;q.height=h;const qc=q.getContext("2d");qc.putImageData(new ImageData(raw,w,h),0,0);
   const roundRaw=pack(qc.getImageData(0,0,w,h).data);
   rows.push({x,y,w,h,raw:raw64,png:png.split(",")[1],roundImage,roundBitmap,roundRaw});
  }
  return rows;
 },native);
 assert.equal(result.length,4);assert.deepEqual(attempted,[]);
 const rows=[];
 for(let i=0;i<result.length;i++){
  const a=result[i],e=expected[i],raw=Buffer.from(a.raw,"base64"),png=Buffer.from(a.png,"base64"),gzip=gzipSync(raw,{level:9}),im=Buffer.from(a.roundImage,"base64"),bmp=Buffer.from(a.roundBitmap,"base64"),rr=Buffer.from(a.roundRaw,"base64");
  assert.deepEqual([a.x,a.y,a.w,a.h],e.slice(0,4));
  assert.equal(sha(raw),e[4],"Exact original native patch raw SHA must match independent hosted receipt");
  assert(gunzipSync(gzip).equals(raw));
  const pngExact=raw.equals(im)&&raw.equals(bmp),rawCanvasExact=raw.equals(rr);
  if(pngExact)writeFileSync(root+"/patch-"+(i+1)+".png",png);
  if(rawCanvasExact)writeFileSync(root+"/patch-"+(i+1)+".rgba.gz",gzip);
  rows.push({x:a.x,y:a.y,w:a.w,h:a.h,sourceRGBA:sha(raw),pngBytes:png.length,pngSHA:sha(png),gzipBytes:gzip.length,gzipSHA:sha(gzip),pngImageExact:raw.equals(im),pngBitmapExact:raw.equals(bmp),rawCanvasExact,imageRGBA:sha(im),bitmapRGBA:sha(bmp),roundRawRGBA:sha(rr)});
 }
 const receipt={diagnosticOnly:true,releaseQualified:false,browser:browser.version(),sourceImage:sha(image),rows,rawBytes:rows.reduce((n,r)=>n+r.w*r.h*4,0),totalPNG:rows.reduce((n,r)=>n+r.pngBytes,0),totalGzip:rows.reduce((n,r)=>n+r.gzipBytes,0),allPNG:rows.every(r=>r.pngImageExact&&r.pngBitmapExact),allRawCanvas:rows.every(r=>r.rawCanvasExact),noNetwork:true};
 writeFileSync(root+"/receipt.json",JSON.stringify(receipt,null,2));console.log("NATIVE_ASSET_FEASIBILITY",JSON.stringify(receipt));
 assert(receipt.allPNG||receipt.allRawCanvas,"No exact lossless candidate asset format; do not use approximations");
 await context.close();
}finally{await browser.close();}
