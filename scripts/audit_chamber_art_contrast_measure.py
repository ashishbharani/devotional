"""Local visual audit, requires existing Pillow + NumPy; no package installation."""
from pathlib import Path
from PIL import Image
import numpy as np,json,re,sys
root=Path(sys.argv[1]); data=json.loads((root/'meta.json').read_text()); out=[]
assert len(data)==32
def lum(a):
    z=np.asarray(a)/255.
    z=np.where(z<=.04045,z/12.92,((z+.055)/1.055)**2.4)
    return z@[.2126,.7152,.0722]
for m in data:
    a=np.array(Image.open(root/(m['id']+'.png')).convert('RGB')).astype(float)
    b=np.array(Image.open(root/(m['id']+'-background.png')).convert('RGB')).astype(float)
    assert a.shape==b.shape, ('Unstable paired screenshot',m['id'],a.shape,b.shape)
    for x in m['items']:
        col=list(map(float,re.findall(r'[\d.]+',x['color'])[:3]))
        x0,y0=max(0,int(x['x'])),max(0,int(x['y']))
        x1,y1=min(a.shape[1],int(np.ceil(x['x']+x['w']))),min(a.shape[0],int(np.ceil(x['y']+x['h'])))
        if x1<=x0 or y1<=y0: continue
        old=a[y0:y1,x0:x1];bg=b[y0:y1,x0:x1]
        # Exclude faint antialiased pixels and incidental non-glyph changes.
        mask=(np.max(np.abs(old-bg),axis=-1)>=20)
        mask &= np.linalg.norm(old-np.array(col),axis=-1)<np.linalg.norm(bg-np.array(col),axis=-1)
        if mask.sum()<8:continue
        l=lum(col);v=lum(bg[mask]);ratio=(np.maximum(l,v)+.05)/(np.minimum(l,v)+.05)
        fontsize=float(x['font'].replace('px',''));weight=int(x['weight']) if x['weight'].isdigit() else 400
        threshold=3 if fontsize>=24 or (fontsize>=18.66 and weight>=700) else 4.5
        out.append({'id':m['id'],'text':x['text'][:100],'min':float(np.min(ratio)),'pct5':float(np.percentile(ratio,5)),'threshold':threshold,'below':int((ratio<threshold).sum()),'glyph_samples':int(mask.sum())})
assert len(out)>=176, f'Missing samples: {len(out)}'
failed=[x for x in out if x['below']]
for x in sorted(out,key=lambda x:x['min'])[:10]:print(x)
print(f'{len(out)} measured samples; {len(failed)} contain pixels below respective 4.5/3 contrast threshold')
(root/'contrast-results.json').write_text(json.dumps(out,indent=2))
assert not failed, failed
