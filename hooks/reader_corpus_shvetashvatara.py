"""Pinned complete 1917 original Sanskrit Śvetāśvatara print witness, no translation."""
from __future__ import annotations
import hashlib
import html
import json
import re

SLUG = 'shvetashvatara-upanishad'
SOURCE = SLUG + '-print-witness.json'
SHA = 'db9fe8e9b324ade1f89951bf08d7b77bacee9a90ba114bc2682cd9d3e94bff71'
BOOK_SHA = '3edb71dc0f8d58f5cb7979b1dc786a07f53944d931088fdcbf0be672b2847bd2'
URL = 'https://archive.org/details/ishaetc108upanishadsnirnaysagar_202001'
SCAN = 'https://archive.org/download/ishaetc108upanishadsnirnaysagar_202001/page/'
LICENSE = 'https://creativecommons.org/publicdomain/zero/1.0/'
COUNTS = [16,17,21,22,14,23]
ANCILLARY = ['title','ch1','opening','preface','end1','ch2','end2','ch3','end3','ch4','end4','ch5','end5','ch6','end6','closing','colophon']


def require(value, message):
    if not value:
        raise ValueError('Shvetashvatara exact 1917 edition: ' + message)


def passage_id(key):
    return f'{SLUG}-1917-{key.replace(".","-")}'


def project(raw):
    require(hashlib.sha256(raw).hexdigest() == SHA, 'source witness byte identity')
    witness = json.loads(raw)
    require(witness['schema']==1 and witness['sourceUrl']==URL and witness['licenseUrl']==LICENSE and witness['license']=='CC0 1.0 Universal', 'source and explicit reuse')
    require(witness['printedPages']==list(range(121,128)) and witness['chapterVerseCounts']==COUNTS and witness['numberedPassages']==113 and witness['ancillaryUnits']==17, 'exact print extent')
    scans=witness['sourceImages']
    require(len(scans)==8 and [i['scan'] for i in scans]==[0,*range(134,141)] and all(i['url']==SCAN+f"n{i['scan']}.jpg" and re.fullmatch(r'[0-9a-f]{64}',i['sha256']) for i in scans), 'title and seven scan identities')
    require(len(witness['reconciliation'])==12 and len(witness['whitespaceOnlyDifferences'])==4,'dual transcription and reconciliation inventory')
    units=witness['units']; indices=[u['id'] for u in units]
    expected=[]
    for ch,count in enumerate(COUNTS,1):
        if ch==1: expected += ['title','ch1','opening','preface']
        else: expected += [f'ch{ch}']
        expected += [f'{ch}.{n}' for n in range(1,count+1)] + [f'end{ch}']
    expected += ['closing','colophon']
    require(indices==expected and len(set(indices))==130 and [k for k in indices if '.' not in k]==ANCILLARY, 'every numbered and ancillary unit in original order')
    chapters=[]; pages={}; bridges={}; title=None
    labels={'opening':'Opening peace formula','preface':'Opening prefatory words','closing':'Closing peace formula','colophon':'Edition colophon'}
    for u in units:
        k,s=u['id'],u['text']; p=u['printedPages']; pid=passage_id(k)
        require(s and all(c.isspace() or '\u0900'<=c<='\u097f' for c in s),'native unmodified original')
        require(p and p==list(range(p[0],p[-1]+1)) and all(121<=n<=127 for n in p),'precise contiguous printed locators')
        pages[pid]=p
        if len(p)>1:bridges[k]=p
        if k=='title':
            require(s.endswith('॥ ११ ॥'),'exact printed work number');title={'id':pid,'label':'Printed title · edition work no. 11','text':s};continue
        if k.startswith('ch'):
            ch=int(k[2:]);chapters.append({'number':ch,'title':f'Chapter {ch}','passages':[]})
            if ch==1:chapters[0]['passages'].append(title)
        if '.' in k:
            num=k.split('.')[1].translate(str.maketrans('0123456789','०१२३४५६७८९'))
            require(re.search(r'॥\s*'+num+r'\s*॥$',s),'printed verse number '+k)
            label=f'Verse {k}'
        else:label='Printed chapter heading' if k.startswith('ch') else 'Chapter closure' if k.startswith('end') else labels[k]
        chapters[-1]['passages'].append({'id':pid,'label':label,'text':s})
    require(bridges=={'1.14':[121,122],'2.17':[122,123],'3.20':[123,124],'4.18':[124,125],'6.19':[126,127]},'exact five page bridges')
    return {'schema':1,'id':SLUG,'title':'Shvetashvatara Upanishad','language':'sa','license':'CC0 1.0 Universal','chapters':chapters},pages


def validate(book, edition, directory):
    expected,pages=project((directory/SOURCE).read_bytes())
    require(book==expected, 'every unit reconciles to exact pinned print witness')
    require(edition['sourceUrl']==URL and edition['sourceFile']==SOURCE and edition['sourceSha256']==SHA and edition['sha256']==BOOK_SHA and edition['license']=='CC0 1.0 Universal' and edition['licenseUrl']==LICENSE and edition['displayScript']=='source' and edition['printedPages']==list(range(121,128)) and edition['editionNumber']==11 and edition['numberedPassages']==113 and edition['ancillaryUnits']==17 and not edition.get('supplementary'), 'exact edition provenance and extent')
    book['shvetashvataraPrintPages']=pages


def passage_credit(book, passage):
    pages=book.get('shvetashvataraPrintPages',{}).get(passage['id'])
    if not pages:return ''
    return '<p class="hdc-reader-credit" data-reader-passage-source>' + ' · '.join(f'<a href="{html.escape(URL+f"/page/n{p+13}/mode/1up")}">1917 printed source p. {p}</a>' for p in pages) + '</p>'
