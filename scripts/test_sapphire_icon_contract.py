"""Static PWA icon contract: exact approved emblem, opaque variants, safe geometry."""
from pathlib import Path
import hashlib,json,math,sys
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from scripts.pwa_icon import decode_rgba_png
BRAND=ROOT/'docs/assets/images/hdc-brand'
manifest=json.loads((ROOT/'docs/manifest.webmanifest').read_text())
assert {k:manifest[k] for k in ('name','short_name','id','start_url','scope','display','background_color','theme_color')}=={
    'name':'Divine Hindu Cosmos','short_name':'Divine Hindu Cosmos','id':'/devotional/','start_url':'/devotional/','scope':'/devotional/',
    'display':'standalone','background_color':'#0a2050','theme_color':'#aebed1'}
expected=[
    (192,'any','pwa-sapphire-192-31adb186-v2.png'),
    (512,'any','pwa-sapphire-512-31adb186-v2.png'),
    (192,'maskable','pwa-sapphire-maskable-192-31adb186-v2.png'),
    (512,'maskable','pwa-sapphire-maskable-512-31adb186-v2.png')]
home = (ROOT/'templates/living-light/index.html').read_text()
# Android's native launch field is a dark sapphire sampled from the immutable
# launcher icon design. The already approved soft Home canvas stays independent.
layout=(ROOT/'scripts/sapphire_icon_layout.mjs').read_text()
assert '<stop offset=".67" stop-color="#0a2050"/>' in layout
assert 'linear-gradient(154deg,#b6cde1 0,#9bb7d0 49%,#7d9cbd 100%)' in home
assert 'html[data-light]:not([data-tone],[data-clear]) body{background:#9bb7d0}' in home
assert 'id=living-chrome-colour name=theme-color content=#aebed1' in home
assert manifest['icons']==[{'src':'assets/images/hdc-brand/'+name,'sizes':f'{n}x{n}','type':'image/png','purpose':purpose} for n,purpose,name in expected]
source=(BRAND/'pwa-tab-512-31adb186-v1.png').read_bytes()
assert hashlib.sha256(source).hexdigest()=='f3f53797044176717ae598699fc5be4d574e07b682fe93c19d8cdc08228dbd6c'
w,h,pixels=decode_rgba_png(source);assert (w,h)==(512,512)
radius=max(math.hypot(i%w+.5-w/2,i//w+.5-h/2)/w for i,alpha in enumerate(pixels[3::4]) if alpha)
# Conservative original source footprint plus two pixels of resampling margin.
assert radius*.76+2/512<.5 and radius*.64+2/512<.4
# Native field changes only; retain the approved launcher, touch and favicon PNGs byte-for-byte.
approved_png_sha256={
    'pwa-sapphire-192-31adb186-v2.png':'8f99ebbb163965b205185083b0663f2bc42712f248317300435573340f5f45ee',
    'pwa-sapphire-512-31adb186-v2.png':'920e0d0045fecddfa3373d00606cc34388bcad6dbb49d66e03240c42e28b0e9f',
    'pwa-sapphire-maskable-192-31adb186-v2.png':'f99cddf0d39c72a0bb3d12c2f4a7f36641cb7a2e5c2a38ba52f5c528a5b9c0f4',
    'pwa-sapphire-maskable-512-31adb186-v2.png':'7075d41c2f2087de9db071546accec3a56ff138024d73a519671959789a8488b',
    'apple-touch-sapphire-180-31adb186-v2.png':'05afd22275a8f0fa1c4dc2bad50b2fccdcdb0a6ccdff18c184ad21310f658e7a',
    'favicon-sapphire-48-31adb186-v2.png':'5121de76c580fc50ba504512e7237d58db9745e1e80b276e6f7085ccca955e75',
}
for n,name in [(n,name)for n,_,name in expected]+[(180,'apple-touch-sapphire-180-31adb186-v2.png'),(48,'favicon-sapphire-48-31adb186-v2.png')]:
    raw=(BRAND/name).read_bytes()
    assert hashlib.sha256(raw).hexdigest()==approved_png_sha256[name],name
    w,h,pixels=decode_rgba_png(raw)
    assert (w,h)==(n,n) and all(a==255 for a in pixels[3::4]),name
    blue=sum(b>r and b>g and b-r>20 for r,g,b in zip(pixels[::4],pixels[1::4],pixels[2::4]))/(w*h)
    assert blue>.68,(name,blue)
for p in (ROOT/'templates/living-light/index.html',ROOT/'theme/main.html'):
    s=p.read_text()
    assert 'favicon-sapphire-48-31adb186-v2.png' in s and 'pwa-sapphire-192-31adb186-v2.png' in s and 'apple-touch-sapphire-180-31adb186-v2.png' in s
assert 'favicon: assets/images/hdc-brand/favicon-sapphire-48-31adb186-v2.png' in (ROOT/'mkdocs.yml').read_text()
print('PASS 6 opaque blue icon variants, preserved approved source, explicit any/maskable purposes, conservative safe-circle geometry, literal and inner head fallback links, unchanged manifest identity, sapphire native launch and unchanged soft Home canvas.')
