"""Exact, original-only Ambuda CC0 Nārāyaṇa Upaniṣad witness (1948, no. 18)."""
from __future__ import annotations
import hashlib
import html
import json
import re
import xml.etree.ElementTree as ET

SLUG = 'narayana-upanishad'
SOURCE = 'narayana-upanishad-source.xml'
URL = 'https://ambuda.org/texts/narayanatharvashiraupanishat/'
XML_URL = 'https://ambuda.org/texts/downloads/narayanatharvashiraupanishat.xml'
SHA = 'acfe9e1ca0adcead6d29936a68166b17f173c9820890c3be0e9b41b576a9addc'
RIGHTS = 'CC0 1.0 Universal'
LICENSE = 'https://creativecommons.org/publicdomain/zero/1.0/'
PROJECT = 'https://ambuda.org/proofing/iishaadi-vinshottropnissdh/'
SCAN = 'https://archive.org/details/IsadiVimsottaropanishadahSktTextOnly194'
NS = {'t': 'http://www.tei-c.org/ns/1.0'}
T = '{' + NS['t'] + '}'

def require(value, message):
    if not value:
        raise ValueError('Narayana exact edition: ' + message)

def sha(raw):
    return hashlib.sha256(raw).hexdigest()

def space(s):
    return re.sub(r'\s+', ' ', s).strip()

def reading(node):
    """Use only the source's explicit whitespace corrigenda; retain lexical content."""
    if node.tag == T+'choice':
        require([x.tag for x in node] == [T+'sic', T+'corr'] and node[0].text == ' ' and not node[1].text,
                'unexpected editorial correction')
        return ''
    if node.tag == T+'pb':
        require(node.attrib == {'n': '152'}, 'unexpected page break')
        return ''
    return (node.text or '') + ''.join(reading(x)+(x.tail or '') for x in node)

def project(raw):
    require(len(raw)==7795 and sha(raw)==SHA, 'source byte identity')
    root = ET.fromstring(raw)
    require(root.tag==T+'TEI', 'TEI root')
    require(root.findtext('.//t:availability/t:p',namespaces=NS)=='Distributed by Ambuda under a Creative Commons CC0 1.0 Universal Licence (public domain)', 'explicit reuse terms')
    bibl=root.find('.//t:sourceDesc/t:bibl',NS)
    require(bibl.findtext('t:title',namespaces=NS)=='ईशादिविंशोत्तरशतोपनिषदः' and bibl.findtext('t:editor/t:name',namespaces=NS)=='नारायण राम आचार्य' and bibl.findtext('t:date',namespaces=NS)=='१९४८', 'exact print edition')
    body=root.find('.//t:body',NS)
    require([(x.tag.removeprefix(T),x.attrib.get('n')) for x in body]==[('title','title1'),('lg','lg1'),('p','p1'),('p','p2'),('trailer','trailer1'),('trailer','trailer2')], 'all six source blocks')
    require(len(body.findall('.//t:choice',NS))==2 and len(body.findall('.//t:pb',NS))==1 and not any(body.findall('.//t:'+tag,NS) for tag in ('gap','unclear','supplied')), 'editorial markup inventory')
    title=space(reading(body[0]));require(title.endswith('॥ १८ ॥'), 'printed title work number')
    opening='\n'.join(space(reading(x)) for x in body[1]);require(len(body[1])==2 and all(x.tag == T+'l' for x in body[1]), 'opening verse lines')
    peace=space(reading(body[2]));closing=space(reading(body[4]));trailer=space(reading(body[5]));require(peace==closing and trailer.endswith('॥ १८ ॥'), 'opening and closing distinct blocks')
    before=space(body[3].text or '');after=space(body[3][0].tail or '');text=space(before+' '+after)
    pattern=r'॥\s*([१-५])\s*॥'; matches=list(re.finditer(pattern,text))
    require([m.group(1) for m in matches]==list('१२३४५') and matches[-1].end()==len(text), 'five exact contiguous numbered units')
    result=[{'id':SLUG+'-1948-opening-verse','label':'Opening verse (unnumbered in print)','text':opening}, {'id':SLUG+'-1948-opening-peace','label':'Opening peace formula (unnumbered in print)','text':peace}]
    pages={result[0]['id']:[151],result[1]['id']:[151]}
    start=0
    for num,m in enumerate(matches,1):
        end=m.end(); pid=f'{SLUG}-1948-{num}'; result.append({'id':pid,'label':f'Numbered passage {num}','text':text[start:end].strip()});pages[pid]=[151] if end<=len(before) else [152] if start>len(before) else [151,152];start=end
    result += [{'id':SLUG+'-1948-closing-peace','label':'Closing peace formula (unnumbered in print)','text':closing},{'id':SLUG+'-1948-colophon','label':'Closing colophon · edition work no. 18','text':trailer}]
    pages.update({result[-2]['id']:[152],result[-1]['id']:[152]})
    require(pages[f'{SLUG}-1948-4']==[151,152] and all(all(c.isspace() or '\u0900'<=c<='\u097f' for c in p['text']) for p in result),'source page boundary and native script')
    return {'schema':1,'id':SLUG,'title':'Narayana Upanishad','language':'sa','license':RIGHTS,'chapters':[{'number':1,'title':'Complete Nirnayasagara original (1948, no. 18)','passages':result}]},pages

def validate(book, edition, directory):
    raw=(directory/SOURCE).read_bytes();expected,pages=project(raw)
    require(book==expected, 'every passage must reconcile to pinned XML')
    require(edition['sourceUrl']==URL and edition['sourceSha256']==SHA and edition['sourceXmlUrl']==XML_URL and edition['sourceFile']==SOURCE and edition['license']==RIGHTS and edition['licenseUrl']==LICENSE and edition['displayScript']=='source' and edition['printedPages']==[151,152] and edition['editionNumber']==18 and edition['numberedPassages']==5 and edition['ancillaryUnits']==4 and not edition.get('supplementary'), 'edition provenance and exact extent')
    book['narayanaPrintPages']=pages

def passage_credit(book, passage):
    pages=book.get('narayanaPrintPages',{}).get(passage['id'])
    if not pages:return ''
    return '<p class="hdc-reader-credit" data-reader-passage-source>'+ ' · '.join(f'<a href="{PROJECT}{n+15}/">Nirnayasagara source proofing p. {n}</a>' for n in pages)+'</p>'
