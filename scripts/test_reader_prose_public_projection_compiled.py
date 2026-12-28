"""Independent compiled public projection and immutable delivery comparison."""
import gzip,json,re,sys
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit
base,cand=map(Path,sys.argv[1:3])
def files(r):return {p.relative_to(r).as_posix():p for p in r.rglob('*') if p.is_file()}
old,new=files(base),files(cand)
assert old.keys()==new.keys(), 'generated route/asset path mismatch'
rootfields=('schema','book','language','status','sourceSha256')
unitfields=set('sourceSha256 text historicalPassageId historicalTextSha256 printedPage printedPages pdfPage sourceLeaves sanskritPdfPages sanskritPrintedPages editionNote historicalTypography sourceFootnoteMarkers historicalPrintedSegments'.split())
editionfields=set('kind translator year edition source sourceURL sourceWitness sourcePrintPages translationScan sanskritScan sanskritEdition sanskritSourceURL sourceBook typographyNote'.split())
class Structure(HTMLParser):
    def __init__(self,raw):
        super().__init__();self.ids=[];self.links=[];self.passage=[];self.heading=[];self.h=None
        self.feed(raw.decode('utf-8'))
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if 'id' in a:self.ids.append(a['id'])
        if tag=='a' and 'href' in a:self.links.append(a['href'])
        if 'data-reader-passage' in a:self.passage.append((a.get('id'),a['data-reader-passage'],a.get('data-reader-source-sha256')))
        if tag in ('h1','h2','h3','h4','h5','h6'):self.h=[tag,a.get('id'),'']
    def handle_data(self,data):
        if self.h is not None:self.h[2]+=data
    def handle_endtag(self,tag):
        if self.h is not None and tag==self.h[0]:self.heading.append(tuple(self.h));self.h=None
    def signature(self):return self.ids,self.links,self.passage,self.heading
a,b=old['sw.js'].read_bytes(),new['sw.js'].read_bytes()
pat=br'const VERSION = "([0-9a-f]{12})";'
va,vb=re.findall(pat,a),re.findall(pat,b)
assert len(va)==len(vb)==1 and va[0]!=vb[0]
assert a.replace(b'const VERSION = "'+va[0]+b'";',b'const VERSION = "'+vb[0]+b'";',1)==b
marker=lambda v:b'<meta name="hdc-reader-release" content="'+v+b'">'
packs=units=0;changed=[];reader=0;source_pages=0
for path in sorted(old):
    aa,bb=old[path].read_bytes(),new[path].read_bytes()
    if aa==bb:continue
    if path.startswith('assets/reader-translations/') and path.endswith('.json') and path!='assets/reader-translations/index.json':
        src,out=json.loads(aa),json.loads(bb)
        assert 'translations' in src,path
        expected={k:src[k] for k in rootfields};expected['translations']={};expected['editionSources']={}
        for pid,unit in src['translations'].items():
            cohort=src['reviewCohorts'][unit['reviewId']] if unit.get('reviewId') else src
            page=cohort['review']['evidence'];entry={k:v for k,v in unit.items() if k in unitfields};entry['sourcePage']=page
            edition={k:v for k,v in cohort.get('edition',{}).items() if k in editionfields}
            assert expected['editionSources'].setdefault(page,edition)==edition,(path,pid)
            expected['translations'][pid]=entry
        assert expected==out,path
        packs+=1;units+=len(out['translations']);changed.append(path)
    elif path.startswith('reader/') and path.endswith('.html'):
        if marker(va[0]) in aa:
            assert aa.count(marker(va[0]))==bb.count(marker(vb[0]))==1,path
            aa=aa.replace(marker(va[0]),marker(vb[0]),1)
        if aa!=bb:
            sa,sb=Structure(aa),Structure(bb)
            assert sa.signature()==sb.signature(),('Reader structure/IDs/links/headings changed',path)
            if b'<strong>Review:</strong>' in aa:
                assert b'<strong>Review:</strong>' not in bb,path
                source_pages+=1
            reader+=1
    elif path=='search/search_index.json':
        src,out=json.loads(aa),json.loads(bb)
        assert src.get('config')==out.get('config')
        assert [d['location'] for d in src['docs']]==[d['location'] for d in out['docs']]
        for x,y in zip(src['docs'],out['docs']):
            if not x['location'].startswith('reader/'):assert x==y,x['location']
        changed.append(path)
    elif path=='sitemap.xml.gz':
        assert gzip.decompress(aa)==gzip.decompress(bb)
    elif path in ('javascripts/abp-i18n.js','sw.js'):
        changed.append(path)
    else:raise AssertionError(('unapproved generated asset change',path))
assert packs==11 and units==1363,(packs,units)
assert source_pages==33,source_pages
print('PASS immutable route inventory, exact public reading payload and edition locators, Reader structural signatures, non-Reader search records and worker version',len(old),packs,units,source_pages,reader,changed)
