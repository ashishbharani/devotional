"""Seven exact original Sanskrit root verses from the separate 1924 Madras print."""
from __future__ import annotations
import hashlib
import html
import json
import re

SLUG = 'paduka-panchaka'
SOURCE = SLUG + '-print-witness.json'
RIGHTS = 'Public domain (historical Sanskrit text)'
LICENSE = 'https://creativecommons.org/publicdomain/mark/1.0/'
URL = 'https://archive.org/details/in.ernet.dli.2015.283748'
SCAN = 'https://archive.org/download/in.ernet.dli.2015.283748/page/'
PAGES = [101,103,105,107,109,110,114]
LEAVES = [669,671,673,675,677,678,682]
WITNESS_HASH = 'e635eeb62508bd2ceb1909a46a4109e1b594683909c5fe712572ac0988d8a169'
BOOK_HASH = '77dec187054a8d40ab7cc56f9d30d093a70461e8962dcd72cb92c3a2ae62a73f'


def require(value, message):
    if not value:
        raise ValueError('Paduka Panchaka exact 1924 edition: ' + message)


def project(raw):
    require(hashlib.sha256(raw).hexdigest() == WITNESS_HASH, 'exact witness bytes')
    witness=json.loads(raw)
    require(witness['schema']==1 and witness['sourceUrl']==URL and witness['units']==7 and witness['numberedVerses']==list(range(1,8)) and witness['textualHolds']==0 and witness['exactIndependentAgreements']==7, 'confirmed seven numbered verses')
    require(witness['printedPages']==PAGES and [x['leaf'] for x in witness['pageWitnesses']]==LEAVES, 'exact historical locations')
    require(all(x['url']==SCAN+f"n{x['leaf']}.jpg" and re.fullmatch(r'[0-9a-f]{64}',x['sha256']) for x in witness['pageWitnesses']), 'individual original scan hashes')
    units=witness['unitsExact']; require(len(units)==7, 'all seven roots')
    passages=[]; locations={}
    for n,(u,p,l) in enumerate(zip(units,PAGES,LEAVES),1):
        text=u['text']; pid=f'{SLUG}-1924-{n}'; number=str(n).translate(str.maketrans('0123456789','०१२३४५६७८९'))
        require(u['number']==n and u['printedPage']==p and u['leaf']==l and hashlib.sha256(text.encode()).hexdigest()==u['sha256'], 'exact verse and leaf identity')
        require(re.search(r'॥\s*'+number+r'\s*॥$',text) and all(c.isspace() or c=='-' or '\u0900'<=c<='\u097f' for c in text), 'original printed text and number')
        passages.append({'id':pid,'label':f'Verse {n}','text':text}); locations[pid]=(p,l)
    return {'schema':1,'id':SLUG,'title':'Paduka Panchaka','language':'sa','license':RIGHTS,'chapters':[{'number':1,'title':'Complete 1924 Sanskrit root text','openingNote':'पादुकापञ्चकम्\nशिवोक्तम्','passages':passages}]},locations


def validate(book, edition, directory):
    expected,locations=project((directory/SOURCE).read_bytes())
    require(book==expected, 'complete nonblended root text')
    require(edition['sourceUrl']==URL and edition['sourceFile']==SOURCE and edition['sourceSha256']==WITNESS_HASH and edition['sha256']==BOOK_HASH and edition['license']==RIGHTS and edition['licenseUrl']==LICENSE and edition['displayScript']=='source' and edition['printedPages']==PAGES and edition['numberedPassages']==7 and edition['ancillaryUnits']==0 and not edition.get('supplementary'), 'approved exact source and rights')
    book['paduka1924PrintPages']=locations


def passage_credit(book, passage):
    ref=book.get('paduka1924PrintPages',{}).get(passage['id'])
    if not ref:return ''
    page,leaf=ref
    note=' (pagination inferred)' if page==101 else ''
    return f'<p class="hdc-reader-credit" data-reader-passage-source><a href="{html.escape(URL+f"/page/n{leaf}/mode/1up")}">1924 printed source p. {page}{note}</a> · archive scan leaf {leaf}</p>'
