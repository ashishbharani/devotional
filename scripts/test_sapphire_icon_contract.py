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
    'display':'standalone','background_color':'#9bb7d0','theme_color':'#aebed1'}
expected=[
    (192,'any','pwa-sapphire-192-31adb186-v2.png'),
    (512,'any','pwa-sapphire-512-31adb186-v2.png'),
    (192,'maskable','pwa-sapphire-maskable-192-31adb186-v2.png'),
    (512,'maskable','pwa-sapphire-maskable-512-31adb186-v2.png')]
home = (ROOT/'templates/living-light/index.html').read_text()
assert f"linear-gradient(154deg,#b6cde1 0,{manifest['background_color']} 49%,#7d9cbd 100%)" in home
assert f"html[data-light]:not([data-tone],[data-clear]) body{{background:{manifest['background_color']}}}" in home
assert manifest['icons']==[{'src':'assets/images/hdc-brand/'+name,'sizes':f'{n}x{n}','type':'image/png','purpose':purpose} for n,purpose,name in expected]
source=(BRAND/'pwa-tab-512-31adb186-v1.png').read_bytes()
assert hashlib.sha256(source).hexdigest()=='f3f53797044176717ae598699fc5be4d574e07b682fe93c19d8cdc08228dbd6c'
w,h,pixels=decode_rgba_png(source);assert (w,h)==(512,512)
radius=max(math.hypot(i%w+.5-w/2,i//w+.5-h/2)/w for i,alpha in enumerate(pixels[3::4]) if alpha)
# Conservative original source footprint plus two pixels of resampling margin.
assert radius*.76+2/512<.5 and radius*.64+2/512<.4
for n,name in [(n,name)for n,_,name in expected]+[(180,'apple-touch-sapphire-180-31adb186-v2.png'),(48,'favicon-sapphire-48-31adb186-v2.png')]:
    w,h,pixels=decode_rgba_png((BRAND/name).read_bytes())
    assert (w,h)==(n,n) and all(a==255 for a in pixels[3::4]),name
    blue=sum(b>r and b>g and b-r>20 for r,g,b in zip(pixels[::4],pixels[1::4],pixels[2::4]))/(w*h)
    assert blue>.68,(name,blue)
for p in (ROOT/'templates/living-light/index.html',ROOT/'theme/main.html'):
    s=p.read_text()
    assert 'favicon-sapphire-48-31adb186-v2.png' in s and 'pwa-sapphire-192-31adb186-v2.png' in s and 'apple-touch-sapphire-180-31adb186-v2.png' in s
assert 'favicon: assets/images/hdc-brand/favicon-sapphire-48-31adb186-v2.png' in (ROOT/'mkdocs.yml').read_text()
print('PASS 6 opaque blue icon variants, preserved approved source, explicit any/maskable purposes, conservative safe-circle geometry, literal and inner head fallback links, unchanged manifest identity.')
