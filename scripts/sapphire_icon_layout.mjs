// Renders a new vector icon layout around the unchanged approved devotional emblem.
// The linked 512px emblem bytes remain untouched. Inkscape is used only to export
// the design layout during authoring; deployment uses the checked-in PNGs.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const src=resolve(process.argv[2]||'docs/assets/images/hdc-brand/pwa-tab-512-31adb186-v1.png');
const out=resolve(process.argv[3]||'docs/assets/images/hdc-brand');
const svgOut=resolve(process.argv[4]||out);
const art=readFileSync(src);
if(createHash('sha256').update(art).digest('hex')!=='f3f53797044176717ae598699fc5be4d574e07b682fe93c19d8cdc08228dbd6c')throw Error('Approved immutable emblem changed');
mkdirSync(out,{recursive:true});mkdirSync(svgOut,{recursive:true});
function layout(fill){
 const extent=512*fill,inset=(512-extent)/2;
 return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="512" height="512" viewBox="0 0 512 512">
<title>Divine Hindu Cosmos — sapphire emblem icon</title>
<defs>
 <radialGradient id="base" cx="48%" cy="38%" r="76%">
  <stop offset="0" stop-color="#2559b4"/><stop offset=".32" stop-color="#173f89"/>
  <stop offset=".67" stop-color="#0a2050"/><stop offset="1" stop-color="#06122c"/>
 </radialGradient>
 <linearGradient id="silk" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="#77a4e4" stop-opacity=".16"/>
  <stop offset=".40" stop-color="#255aa8" stop-opacity="0"/>
  <stop offset="1" stop-color="#000b25" stop-opacity=".38"/>
 </linearGradient>
 <radialGradient id="halo" cx="50%" cy="50%" r="50%">
 <stop offset="0" stop-color="#2d75d9" stop-opacity=".34"/><stop offset=".7" stop-color="#245db7" stop-opacity=".10"/><stop offset="1" stop-color="#1c4c99" stop-opacity="0"/>
 </radialGradient>
 <linearGradient id="engraving" x1="0" y1="0" x2="1" y2="1">
 <stop stop-color="#83a9ea" stop-opacity=".38"/><stop offset=".5" stop-color="#3d70c5" stop-opacity=".13"/><stop offset="1" stop-color="#1c386e" stop-opacity=".16"/>
 </linearGradient>
</defs>
<rect width="512" height="512" fill="url(#base)"/>
<rect width="512" height="512" fill="url(#silk)"/>
<circle cx="256" cy="256" r="242" fill="url(#halo)"/>
<circle cx="256" cy="256" r="223" fill="none" stroke="#071a43" stroke-width="3" stroke-opacity=".42"/>
<circle cx="256" cy="256" r="220" fill="none" stroke="url(#engraving)" stroke-width="1.8"/>
<circle cx="256" cy="256" r="210" fill="none" stroke="#447cce" stroke-opacity=".13" stroke-width="1"/>
<image x="${inset}" y="${inset}" width="${extent}" height="${extent}" xlink:href="data:image/png;base64,${art.toString('base64')}" />
</svg>`;
}
for(const [variant,fill,sizes] of [['any',.76,[192,512,180,48]],['maskable',.64,[192,512]]]){
 const svg=join(svgOut,`sapphire-layout-${variant}.svg`);
 writeFileSync(svg,layout(fill));
 for(const size of sizes){
   const name=variant==='maskable'?`pwa-sapphire-maskable-${size}-31adb186-v2.png`:size===180?'apple-touch-sapphire-180-31adb186-v2.png':size===48?'favicon-sapphire-48-31adb186-v2.png':`pwa-sapphire-${size}-31adb186-v2.png`;
   execFileSync('inkscape',[svg,'--export-type=png',`--export-filename=${join(out,name)}`,`--export-width=${size}`,`--export-height=${size}`],{stdio:'pipe'});
 }
}
