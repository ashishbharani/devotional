"""Convert five edition-pinned witnesses. Use system Python with lxml."""
import hashlib, json, re, sys
from pathlib import Path
from lxml import etree, html

src,dst=map(Path,sys.argv[1:])
manifest_path=dst/'edition-sources.json'
manifest=json.loads(manifest_path.read_text())
WIKI='https://creativecommons.org/licenses/by-sa/4.0/'
GRETIL='https://creativecommons.org/licenses/by-nc-sa/4.0/'
BASE='https://gretil.sub.uni-goettingen.de/gretil/corpustei/'
XMLID='{http://www.w3.org/XML/1998/namespace}id'
sha=lambda b:hashlib.sha256(b).hexdigest()
ws=lambda s:' '.join(s.split())
xt=lambda el:ws(''.join(el.itertext()))
def lines(s):
 return '\n'.join(ws(l) for l in s.replace('\u200b','').splitlines() if ws(l))
def ch(i,title,opening=None):
 r=dict(number=i,title=title,passages=[])
 if opening:r['openingNote']=opening
 return r
def add(c,stem,ref,t,prefix='Passage'):
 assert t.strip()
 c['passages'].append(dict(id=stem+'-'+ref.replace('.','-'),label=prefix+' '+ref,text=t.strip()))
def save(stem,title,lang,label,suffix,url,credit,license_url,note,c):
 slug=stem+suffix; file=slug+'.json'
 license='CC BY-SA 4.0' if license_url==WIKI else 'CC BY-NC-SA 4.0'
 data=(json.dumps(dict(schema=1,id=slug,title=title,language=lang,license=license,chapters=c),ensure_ascii=False,indent=2)+'\n').encode()
 (dst/file).write_bytes(data)
 manifest['editions'][slug]=dict(languageLabel=label,credit=credit,sourceUrl=url,sourceSha256=sha(raw),license=license,licenseUrl=license_url,note=note,download=file,sha256=sha(data))
 print(slug,[len(x['passages']) for x in c],sha(raw),sha(data))
def xml(name,expected):
 global raw
 raw=(src/name).read_bytes();assert sha(raw)==expected
 root=etree.fromstring(raw,parser=etree.XMLParser(resolve_entities=False,no_network=True,collect_ids=False))
 assert [x.get('target') for x in root.findall('.//{*}licence')]==[GRETIL]
 return root.find('.//{*}body')
def wiki(lang,rev):
 global raw
 raw=(src/(lang+'.html')).read_bytes()
 root=html.fromstring(raw)
 assert re.search(rb'"wgRevisionId":'+str(rev).encode()+rb'[,}]',raw)
 assert root.xpath('//link[@rel="license"]/@href')==[WIKI+'deed.'+lang]
 return root.xpath('//*[@id="mw-content-text"]/*[contains(@class,"mw-parser-output")]')[0],f'https://{lang}.wikisource.org/wiki/Special:PermanentLink/{rev}'
body=xml('pr.xml','4c23695a408f690ea9e06c85239917873e58f38ca90b599eb882920dc031977b')
intro=body[0]
peace='\n'.join(xt(x) for x in intro if x.tag.endswith('}lg') or xt(x).startswith('oṃ śāntiḥ'))
assert peace.count('śāntiḥ')==6
cs=[ch(i,f'Question {i}',peace if i==1 else None) for i in range(1,7)]
for d in body:
 if not len(d):continue
 p=xt(d[0])
 if not (m:=re.match(r'^START PrUp (\d+)\.(\d+)(?:\s|$)',p)):continue
 i,j=map(int,m.groups()); assert j==len(cs[i-1]['passages'])+1
 body_lines=[p[m.end():].strip()] if p[m.end():].strip() else []
 for el in list(d)[1:]:
  assert el.tag.rsplit('}',1)[-1] in ('lg','p','l')
  body_lines.extend(xt(t) for t in el if t.tag.endswith('}l')) if el.tag.endswith('}lg') else body_lines.append(xt(el))
 s='\n'.join(body_lines)
 s,n=re.subn(r'\s*[|/]*\s*PrUp_\d+\.\d+\s*[|/]*\s*$', '',s)
 assert n==1,(i,j,s[-60:])
 add(cs[i-1],'prashna',f'{i}.{j}',s)
assert [len(c['passages']) for c in cs]==[16,13,12,11,7,8]
save('prashna','Prashna Upanishad','sa-Latn','Sanskrit in Roman script (IAST)','-upanishad',BASE+'sa_praznopaniSad-comm.xml','Sansknet Project; Reinhold Grünendahl and Maximilian Mehner (normalization); GRETIL / University of Göttingen',GRETIL,'Complete six-question root text of this source. Source invocation retained; reading labels and formatting adapted; commentary and translation excluded.',cs)

body=xml('ti.xml','cd4be84057fba6a6cf8332ff47deb7e7f8ce96d5834be3cfc699d0d84e02627d')
cs=[]
for d in body.findall('{*}div'):
 i=int(d.get('n')); c=ch(i,['Śikṣā Vallī','Brahmānanda Vallī','Bhṛgu Vallī'][i-1]);cs.append(c)
 refs=[]
 for el in d:
  if el.tag.endswith('}p'):
   if rid:=el.get(XMLID):
    ref=rid.removeprefix('TaittU_'); assert re.fullmatch(fr'{i}\.\d+\.\d+',ref);refs.append(ref)
    add(c,'taittiriya',ref,xt(el))
   else:
    t=xt(el); assert t.startswith('iti ') and c['passages']; c['passages'][-1]['text']+='\n'+t
  elif el.tag.endswith('}note') and not el.get(XMLID) and el.get('target') in {'#TaittU_2.1.1','#TaittU_3.1.1'}:
   invocation=xt(el)
   m=re.match(r'^(oṃ .*?oṃ śāntiḥ śāntiḥ śāntiḥ /{1,2})(?: |$)',invocation)
   assert m and len(m[1]) < 500
   c['openingNote']=m[1]
 assert len(refs)==len(set(refs)) and sorted(set(int(r.split('.')[1]) for r in refs))==list(range(1,[12,9,10][i-1]+1))
assert [len(c['passages']) for c in cs]==[23,13,15]
save('taittiriya','Taittiriya Upanishad','sa-Latn','Sanskrit in Roman script (IAST)','-upanishad',BASE+'sa_taittirIyopaniSad-zaMkarabhASya.xml','Ivan Andrijanić (input and contribution); Maximilian Mehner (TEI normalization); GRETIL / University of Göttingen',GRETIL,'Complete three-vallī root text of this witness. Section endings and separately marked peace invocations retained; reading format adapted; commentary and translation excluded.',cs)

b,url=wiki('ta',1526476)
runs=[]
for p in b.xpath('./section/p'):
 s=ws(re.sub(r'\[[^\[\]]*\]','',p.text_content()));assert '[' not in s and ']' not in s
 if m:=re.match(r'^(\d+)\.\s*',s):
  assert int(m[1])==len(runs)+1;runs.append([s[m.end():]])
 elif s and runs:runs[-1].append(s)
compact=lambda x:re.sub(r'\s+','',x)
assert len(runs)==30 and compact(runs[20][0])==compact(runs[20][1])
runs[20].pop(0)
assert all(len(v)==(7 if i==29 else 8) for i,v in enumerate(runs,1))
cs=[]
for k in range(3):
 c=ch(k+1,f'Poems {10*k+1}–{10*k+10}');cs.append(c)
 for i in range(10*k+1,10*k+11):add(c,'tiruppavai',str(i),'\n'.join(runs[i-1]),'Poem')
save('tiruppavai','Tiruppavai','ta','Original Tamil','',url,'Tamil Wikisource contributors (revision 1526476)',WIKI,'Thirty original poems of Andal. Bracketed glossary notes and one repeated heading omitted; formatting adapted. The source’s combined final line in poem 29 is retained. No translation.',cs)

b,url=wiki('mr',227113)
p=b.xpath('./div[@class="poem"]');assert len(p)==1
s=ws(p[0].text_content())
opening,sep,s=s.partition('॥ जय जय रघुवीर समर्थ ॥');assert sep
pieces=re.split(r'(॥\s*([०-९]+)\s*॥|॥७६।)',s)
digits=str.maketrans('०१२३४५६७८९','0123456789')
assert len(pieces)==616
cs=[]
for i in range(1,206):
 body,marker,n=pieces[(i-1)*3:i*3];assert (int(n.translate(digits)) if n else 76)==i
 if i%25==1:cs.append(ch(len(cs)+1,f'Verses {i}–{min(i+24,205)}',(opening+sep) if i==1 else None))
 content=re.sub(r'(^|\s)[०-९]+\s*[-–]\s*[०-९]+(?=\s)',r'\1',body).strip()
 add(cs[-1],'manache',str(i),content+marker,'Verse')
assert pieces[-1].strip()==sep; cs[-1]['closingNote']=pieces[-1].strip()
save('manache-shlok','Manache Shlok','mr','Original Marathi','',url,'Marathi Wikisource contributors (revision 227113)',WIKI,'205 numbered verses of Samarth Ramdas with their source punctuation. Reading sections adapted; source grouping labels omitted. No translation.',cs)

b,url=wiki('as',209372)
containers=b.xpath('./div[@class="prp-pages-output"]');assert len(containers)==5
body=containers[-1]; assert len(body.xpath('./center'))==47
cs=[]; opening=[]; pending=[]; c=None; i=0
for e in body.xpath('./div|./center'):
 t=lines(e.text_content())
 if e.tag=='center' and t not in {'ঘোষা','পদ','----'} and not pending:
  assert c is not None and t
  i+=1;add(c,'gunamala',str(i),t,'Source block')
 elif t=='ঘোষা':
  c=ch(len(cs)+1,f'Refrain and verses {len(cs)+1}');cs.append(c)
  pending=opening+['ঘোষা']; opening=[]
 elif t.startswith('−:সমাপ্ত:'):
  assert c;c['closingNote']=t
 elif t.startswith('⸻') or t=='----':
  continue
 elif c is None:
  opening.append(t)
 elif t=='পদ':
  pending.append(t);c['openingNote']='\n'.join(pending);pending=[]
 else:
  assert pending and t;pending.append(t)
assert [len(c['passages']) for c in cs]==[5,7,7,8,7,9] and i==43 and cs[-1]['closingNote'] and all(c.get('openingNote') for c in cs)
save('gunamala','Gunamala','as','Original Assamese','',url,'Assamese Wikisource contributors (revision 209372)',WIKI,'Complete poem as transcribed in this facsimile-based witness, from invocation through colophon. Source block grouping and reading format adapted; publisher’s preface omitted. No translation.',cs)
manifest_path.write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
