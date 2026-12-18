import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const server=spawn(process.execPath,['scripts/serve_header_preview.mjs'],{
  env:{...process.env,HDC_PREVIEW_PORT:'0'},stdio:['ignore','pipe','inherit']
});
let browser;
const report={scope:'Pixel contrast of sampled visible primary headings; actual rendered underlay, not all text or WCAG certification. Image framing is computed, not a claim about editorial crop approval.',samples:[]};
try{
  const [data]=await Promise.race([once(server.stdout,'data'),once(server,'exit').then(([code])=>{throw Error('preview exited '+code);})]);
  const base=String(data).match(/http:\/\/\S+/)?.[0];
  assert.ok(base,'preview address');
  browser=await chromium.launch();
  for(const width of [320,768,1440])for(const mode of ['soft','dark']){
    const context=await browser.newContext({viewport:{width,height:920},deviceScaleFactor:1,reducedMotion:'reduce',serviceWorkers:'block'});
    try{
      await context.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
      await context.addInitScript(mode=>localStorage.setItem('dhc-blend-display',mode),mode);
      const page=await context.newPage();
      for(const [route,art] of [
        ['','#welcome .ghat-home-frame figure img'],
        ['#darshan','#shrine-plate'],
        ['find/','.sc-room-gateway .sc-rail-art'],
        ['library/','.sc-room-gateway .sc-rail-art'],
        ['panchang/','.sc-room-gateway .sc-rail-art'],
        ['reader/','.sc-room-rail .sc-rail-art'],
        ['tools/',null]
      ]){
        await page.goto(base+route,{waitUntil:'load'});
        const title=page.locator('h1:visible').first();
        await title.waitFor();
        await title.scrollIntoViewIfNeeded();
        await page.evaluate(()=>document.fonts.ready);
        const metrics=await title.evaluate(el=>{
          const s=getComputedStyle(el), range=document.createRange();
          range.selectNodeContents(el);
          let n=el, layers=[];
          while(n&&layers.length<12){
            const st=getComputedStyle(n);
            if(st.backgroundImage!=='none')layers.push({tag:n.tagName,background:st.backgroundImage});
            n=n.parentElement;
          }
          return {title:el.textContent.trim(),fg:s.color,fontSize:parseFloat(s.fontSize),fontWeight:parseFloat(s.fontWeight),
            imageBehind:layers.some(x=>/url\(/.test(x.background)),layers:layers.map(x=>x.tag),
            outsideViewport:[...range.getClientRects()].some(r=>r.left< -1||r.right>innerWidth+1)};
        });
        const artSample=art?await page.locator(art).first().evaluate(async el=>{
          const s=getComputedStyle(el),r=el.getBoundingClientRect();
          const isImage=el instanceof HTMLImageElement;
          const urls=[...s.backgroundImage.matchAll(/url\(["']?([^)"']+)["']?\)/g)];
          let natural=isImage?[el.naturalWidth,el.naturalHeight]:null;
          const sizing=isImage?s.objectFit:s.backgroundSize.split(',')[0].trim();
          const position=isImage?s.objectPosition:s.backgroundPosition.split(',')[0].trim();
          if(!isImage&&urls.length){
            const img=new Image();img.src=urls[0][1];
            await img.decode().then(()=>natural=[img.naturalWidth,img.naturalHeight]).catch(()=>{});
          }
          const visible=r.width>0&&r.height>0&&s.visibility==='visible';
          let frame=null, fit=null;
          if(visible&&natural?.every(v=>v>0)&&/^(50% 50%|center center)$/.test(position)){
            const [w,h]=natural;
            const autoNoCrop=isImage&&sizing==='fill'&&Math.abs(r.width/r.height-w/h)<.015;
            if(sizing==='contain'||autoNoCrop){
              const scale=Math.min(r.width/w,r.height/h);
              const fw=w*scale,fh=h*scale;
              frame={left:r.x+(r.width-fw)/2,top:r.y+(r.height-fh)/2,right:r.x+(r.width+fw)/2,bottom:r.y+(r.height+fh)/2};
              // Sample clipping ancestors in viewport coordinates, not the
              // viewport itself; a tall image may legitimately require scroll.
              fit=true;
              for(let p=el.parentElement;p&&p!==document.body;p=p.parentElement){
                const st=getComputedStyle(p),b=p.getBoundingClientRect();
                if(/hidden|clip/.test(st.overflowX)&&(frame.left<b.left-1||frame.right>b.right+1))fit=false;
                if(/hidden|clip/.test(st.overflowY)&&(frame.top<b.top-1||frame.bottom>b.bottom+1))fit=false;
              }
            }else if(sizing==='cover')fit=Math.abs(r.width/r.height-w/h)<.015;
          }
          return {visible,box:[Math.round(r.width),Math.round(r.height)],natural,sizing,position,imageLayers:urls.length,frame,fit};
        }).catch(()=>null):null;
        const titleBox=await title.boundingBox();
        const before=(await title.screenshot({animations:'disabled'})).toString('base64');
        await title.evaluate(el=>{
          el.dataset.pixelAuditStyle=el.getAttribute('style')??'';
          el.style.setProperty('color','transparent','important');
          el.style.setProperty('text-shadow','none','important');
        });
        let after;
        try{
          // Keep the title box and any decorative background, hiding only the glyphs.
          after=(await title.screenshot({animations:'disabled'})).toString('base64');
        }finally{await title.evaluate(el=>{
          const old=el.dataset.pixelAuditStyle;
          if(old)el.setAttribute('style',old);else el.removeAttribute('style');
          delete el.dataset.pixelAuditStyle;
        });}
        const contrast=await page.evaluate(async({before,after,fg,fontSize,fontWeight,photo,titleBox})=>{
          const pixels=async b64=>{
            const image=new Image();image.src='data:image/png;base64,'+b64;
            await image.decode();
            const canvas=Object.assign(document.createElement('canvas'),{width:image.width,height:image.height});
            const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);return {width:image.width,height:image.height,rgba:ctx.getImageData(0,0,image.width,image.height).data};
          };
          const rgb=fg.match(/[\d.]+/g)?.slice(0,3).map(Number);
          const lum=values=>values.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
          if(!rgb||rgb.length!==3)return {error:'unsupported text colour'};
          const a=await pixels(before),b=await pixels(after);
          if(a.width!==b.width||a.height!==b.height)return {error:'text and underlay crops moved'};
          const values=[], overPhoto=[], fontLum=lum(rgb);
          for(let i=0;i<a.rgba.length;i+=4){
            const ink=[a.rgba[i],a.rgba[i+1],a.rgba[i+2]], bg=[b.rgba[i],b.rgba[i+1],b.rgba[i+2]];
            const sameAsInk=ink.every((v,j)=>Math.abs(v-rgb[j])<=10), changed=ink.some((v,j)=>Math.abs(v-bg[j])>=18);
            if(!sameAsInk||!changed)continue;
            const l=lum(bg);
            const ratio=(Math.max(l,fontLum)+.05)/(Math.min(l,fontLum)+.05);
            values.push(ratio);
            const x=titleBox.x+(i/4)%a.width,y=titleBox.y+Math.floor(i/4/a.width);
            if(photo&&x>=photo.left&&x<photo.right&&y>=photo.top&&y<photo.bottom)overPhoto.push(ratio);
          }
          values.sort((a,b)=>a-b);
          const rounding=v=>v===undefined?null:Number(v.toFixed(3));
          return {coreInkPixels:values.length,min:rounding(values[0]),p05:rounding(values[Math.floor(values.length*.05)]),
            overPhotoPixels:overPhoto.length,overPhotoMin:rounding(overPhoto.length?Math.min(...overPhoto):undefined),
            threshold:fontSize>=24||(fontSize>=18.67&&fontWeight>=700)?3:4.5};
        },{before,after,fg:metrics.fg,fontSize:metrics.fontSize,fontWeight:metrics.fontWeight,photo:artSample?.frame,titleBox});
        report.samples.push({width,mode,route:route||'Home',...metrics,contrast,art:artSample});
      }
    }finally{await context.close();}
  }
  assert.equal(report.samples.length,42);
}finally{
  await writeFile('sacred-art-pixels.json',JSON.stringify(report,null,2));
  for(const s of report.samples)console.log(JSON.stringify(s));
  await browser?.close();
  server.kill();
}
