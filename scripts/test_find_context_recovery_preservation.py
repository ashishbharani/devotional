"""Require equal generated output except the one qualified runtime and exact release markers."""
from pathlib import Path
import gzip, hashlib, json, re, sys
from xml.etree import ElementTree as ET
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
# Sitemap spacing alone is intentionally compacted. Require exact content,
# order, escaping, and gzip parity, never broadly ignore sitemap differences.
x,y=old['sitemap.xml'].read_bytes(),new['sitemap.xml'].read_bytes()
fold=lambda b:re.sub(rb'>[ \t\r\n]+<',b'><',b).strip()
assert fold(x)==fold(y),'sitemap changed beyond inter-element spacing'
def records(raw):
    ns='{http://www.sitemaps.org/schemas/sitemap/0.9}'
    root=ET.fromstring(raw)
    assert root.tag==ns+'urlset'
    items=[]
    for row in root:
        assert row.tag==ns+'url'
        assert [n.tag for n in row] in ([ns+'loc'],[ns+'loc',ns+'lastmod'])
        items.append(tuple((n.tag,n.text,tuple(sorted(n.attrib.items()))) for n in row))
    return items
assert records(x)==records(y)
def shape(raw):
    return [(n.tag,tuple(sorted(n.attrib.items())),(n.text or '').strip(),(n.tail or '').strip(),len(n)) for n in ET.fromstring(raw).iter()]
assert shape(x)==shape(y),'sitemap parsed node order, attributes, text, tail and child counts'
assert hashlib.sha256(x).hexdigest()=='7566bddd133e5c0dc094d3df7c4d89c47238c7017d4ea9037c7476f8eea47073'
assert hashlib.sha256(y).hexdigest()=='88f75187764dc04855cdc54a16d25967a835ec130b034e2bdcfe5c2465117da0'
assert len(y.splitlines())==len(records(y))+3
assert gzip.decompress(old['sitemap.xml.gz'].read_bytes())==x
assert gzip.decompress(new['sitemap.xml.gz'].read_bytes())==y
assert len(x)-len(y)>=67385
bundle=json.loads(new['assets/stylesheet-bundle.json'].read_bytes())['bundle']
helpers=['sitemap.xml','assets/i18n.json','search/search_index.json',bundle,'assets/stylesheet-bundle.json']
helpers += [k for k in old if re.fullmatch(r'assets/javascripts/workers/search\..*\.min\.js',k)]
sizes={k:new[k].stat().st_size for k in helpers}
assert sum(sizes.values())<6*1024*1024
reader=[]
for path in sorted(old):
 x,y=old[path].read_bytes(),new[path].read_bytes()
 if path in (runtime,'sw.js','sitemap.xml','sitemap.xml.gz'):continue
 if x==y:continue
 assert path.startswith('reader/') and path.endswith('.html'),path
 assert x.count(marker(pt[0]))==1 and y.count(marker(qt[0]))==1,path
 assert x.replace(marker(pt[0]),marker(qt[0]),1)==y,path
 reader.append(path)
assert reader
print(json.dumps({'files':len(old),'exactlyIdentical':len(old)-len(reader)-4,'runtime':runtime,'workerVersion':[pt[0].decode(),qt[0].decode()],'exactOneMarkerReaderHTML':len(reader),'preservedHTMLPaths':sum(k.endswith('.html') for k in old),'sitemapRows':len(ET.fromstring(new['sitemap.xml'].read_bytes())),'offlineHelperBytes':sum(sizes.values()),'helperSizes':sizes},indent=2))
