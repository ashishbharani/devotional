"""Require equal generated output except the one qualified runtime and exact release markers."""
from pathlib import Path
import hashlib, json, re, sys
a,b=map(Path,sys.argv[1:3])
def files(p):return {x.relative_to(p).as_posix():x for x in p.rglob('*') if x.is_file()}
old,new=files(a),files(b)
assert old.keys()==new.keys(), (sorted(old.keys()-new.keys()),sorted(new.keys()-old.keys()))
runtime='javascripts/hdc-find-hero-motion.js'
def gitblob(x):
 return hashlib.sha1(b'blob '+str(len(x)).encode()+b'\0'+x).hexdigest()
assert gitblob(old[runtime].read_bytes())=='6577c7fa85762fef10f6e11ea91d0fb705dbf9d0'
assert gitblob(new[runtime].read_bytes())=='4209a29ceccfe7371b6b7a81919e39c1f88a4fc9'
token=re.compile(rb'const VERSION = "([0-9a-f]{12})";')
p,q=old['sw.js'].read_bytes(),new['sw.js'].read_bytes()
pt,qt=token.findall(p),token.findall(q)
assert len(pt)==len(qt)==1 and pt!=qt
assert p.replace(b'const VERSION = "'+pt[0]+b'";',b'const VERSION = "'+qt[0]+b'";',1)==q,'unexpected worker difference'
marker=lambda x:b'<meta name="hdc-reader-release" content="'+x+b'">'
reader=[]
for path in sorted(old):
 x,y=old[path].read_bytes(),new[path].read_bytes()
 if path in (runtime,'sw.js'):continue
 if x==y:continue
 assert path.startswith('reader/') and path.endswith('.html'),path
 assert x.count(marker(pt[0]))==1 and y.count(marker(qt[0]))==1,path
 assert x.replace(marker(pt[0]),marker(qt[0]),1)==y,path
 reader.append(path)
assert reader
print(json.dumps({'files':len(old),'exactlyIdentical':len(old)-len(reader)-2,'runtime':runtime,'workerVersion':[pt[0].decode(),qt[0].decode()],'exactOneMarkerReaderHTML':len(reader),'preservedHTMLPaths':sum(k.endswith('.html') for k in old)},indent=2))
