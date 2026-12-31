"""No-publish exact signed #346 account overlay; candidate worker semantics, diagnostic version."""
import argparse,base64,hashlib,json,re,shutil,subprocess
from pathlib import Path
from firebase_fresh_account_bundle import publish,NAMES,PINS,TAG,FIND_PRELOAD,FRESH_NOTICE,git_blob,PRODUCTION_SITE,PRIVATE_TEST_SITE,make_assets,integrity_map
from reader_release import stamp

def sha(data):return hashlib.sha256(data).hexdigest()
def inventory(root):
    return {p.relative_to(root).as_posix():(p.stat().st_size,sha(p.read_bytes())) for p in root.rglob("*") if p.is_file()}
def splice_once(s,old,new):
    assert s.count(old)==1,old[:80]
    return s.replace(old,new,1)
def insert_from(source,start,end):
    a=source.index(start);b=source.index(end,a)
    return source[a:b]

def overlay_worker(old,template,entries,version):
    # Derive the exact candidate worker logic from the pinned source fixture.
    graph=re.search(r"^const PRACTICE_GRAPH = .*;$",old,re.M)
    assert graph
    additions=insert_from(template,"// Independent account-generation cache","const GRAPH_CACHE")
    additions=additions.replace("__HDC_ACCOUNT_BUNDLES__",json.dumps(entries,separators=(",",":")))
    out=splice_once(old,graph[0],graph[0]+"\n"+additions.rstrip("\n"))
    old_line='      cache: "reload", integrity: PRACTICE_GRAPH[new URL(url).pathname.slice(scopeUrl.pathname.length)] || ""'
    new_line=next(l for l in template.splitlines() if l.startswith('      cache: "reload", integrity: PRACTICE_GRAPH'))
    out=splice_once(out,old_line,new_line)
    out=splice_once(out,"    await self.skipWaiting();",insert_from(template,"    // The immutable config and core","    await self.skipWaiting();")+"    await self.skipWaiting();")
    out=splice_once(out,'self.addEventListener("fetch", (event) => {',insert_from(template,"// Old SRI-tagged pages",'self.addEventListener("fetch", (event) => {')+'self.addEventListener("fetch", (event) => {')
    anchor="  const path = url.pathname.slice(scopeUrl.pathname.length);"
    out=splice_once(out,anchor,anchor+"\n"+insert_from(template,"  if (!url.search && immutableAccountPath.test(path))","  if (!url.search && /^javascripts\\/practice-").rstrip("\n"))
    shell_match=re.search(r"^const SHELL = (\[[^\n]+\]);$",out,re.M);assert shell_match
    shell=json.loads(shell_match[1]);assert all("javascripts/"+n in shell for n in NAMES)
    assert not set(shell)&set(entries)
    shell.extend(entries)
    out=splice_once(out,shell_match[0],"const SHELL = "+json.dumps(shell,separators=(",",":"))+";")
    version_match=re.search(r'const VERSION = "[0-9a-f]{12}";',out);assert version_match
    out=splice_once(out,version_match[0],f'const VERSION = "{version}";')
    assert "__HDC_" not in out and len(shell)==len(set(shell))
    return out,shell

def run(base,candidate,receipt_path,template_path):
    assert not candidate.exists()
    before=inventory(base);assert len(before)==9109
    shutil.copytree(base,candidate)
    assets={n:(base/"javascripts"/n).read_bytes() for n in NAMES}
    assert all(git_blob(data)==PINS[n] for n,data in assets.items())
    # Independently re-generate both reviewed production assets, not executed in browser.
    prod=make_assets(assets,PRODUCTION_SITE)
    assert [p for p,_ in prod]==[
      "javascripts/firebase-account-config-14e14e18bccb7cb6c09a3f4b627194c76caa6eaa0a46390b4b8dd85c17c8d64d.js",
      "javascripts/firebase-account-core-df296a3f95c263394d3581696c837dbb91ff774ef167ffc6f21979d994007bcb.js"]
    entries=publish(candidate,PRIVATE_TEST_SITE)
    expected_test=make_assets(assets,PRIVATE_TEST_SITE)
    assert entries==integrity_map(expected_test) and list(entries)==[p for p,_ in expected_test]
    assert all((candidate/p).read_bytes()==b for p,b in expected_test)
    old_worker=(base/"sw.js").read_text(encoding="utf8")
    template=template_path.read_text(encoding="utf8")
    assert git_blob(template_path.read_bytes())=="f39b50fe9e38374cb3b9d2d9ce2f044494c7bef7"
    # Final installed worker already contains #346 seasonal integration. Its precise
    # account-only delta is applied; a diagnostic version binds exact prior bytes,
    # account asset hashes and all transformed account HTML. Native proof is not
    # the future normal build's final version signature.
    sig=hashlib.sha256(old_worker.encode()+b"\0"+b"\0".join(b for _,b in expected_test))
    for page in sorted(candidate.rglob("*.html")):
        sig.update(page.relative_to(candidate).as_posix().encode()+b"\0")
        sig.update(hashlib.sha256(page.read_bytes()).digest())
    version=sig.hexdigest()[:12]
    worker,shell=overlay_worker(old_worker,template,entries,version)
    assert re.search(r'const VERSION = "([0-9a-f]{12})";',old_worker)[1]!=version
    (candidate/"sw.js").write_text(worker,encoding="utf8")
    stamp(candidate,version)
    after=inventory(candidate)
    assert set(after)-set(before)==set(entries) and not set(before)-set(after)
    changed=account=reader=0
    marker=re.compile(r'<meta name="hdc-reader-release" content="[0-9a-f]{12}">')
    for name in sorted(before):
        if name=="sw.js":assert before[name]!=after[name];continue
        if not name.endswith(".html"):assert before[name]==after[name],name;continue
        orig=(base/name).read_text(encoding="utf8");actual=(candidate/name).read_text(encoding="utf8")
        tags=list(TAG.finditer(orig))
        if tags:
            assert len(tags)==4 and tuple(x[2] for x in tags)==NAMES,name
            prefix=tags[0][1]
            pair="\n".join('<script src="'+prefix+Path(path).name+'" integrity="'+sri+'" crossorigin="anonymous"></script>' for path,sri in entries.items())
            actual=splice_once(actual,pair,orig[tags[0].start():tags[-1].end()]);account+=1
        if name=="find/index.html":
            path,sri=next(iter(entries.items()))
            preload='<link rel="preload" as="script" href="../'+path+'" media="(scripting: enabled)" integrity="'+sri+'" crossorigin="anonymous">'
            actual=splice_once(actual,preload,FIND_PRELOAD)
        if name=="favourites/index.html":actual=splice_once(actual,"\n"+FRESH_NOTICE,"")
        if name.startswith("reader/") and "hdc-reader-release" in orig:
            actual=splice_once(actual,'<meta name="hdc-reader-release" content="'+version+'">',marker.search(orig)[0]);reader+=1
        assert actual==orig,name
        changed+=before[name]!=after[name]
    assert account>7000 and reader>3000
    assert all(git_blob((candidate/"javascripts"/n).read_bytes())==PINS[n] for n in NAMES)
    old_shell=json.loads(re.search(r"^const SHELL = (\[[^\n]+\]);$",old_worker,re.M)[1])
    assert shell==old_shell+list(entries)
    keys=lambda paths:[n+"index.html" if not n or n.endswith("/") else n for n in paths]
    old_total=sum(before[n][0] for n in keys(old_shell));new_total=sum(after[n][0] for n in keys(shell))
    delta=sum(after[n][0]-before[n][0] for n in keys(old_shell))+sum(len(b) for _,b in expected_test)
    assert new_total-old_total==delta
    # Preserve original helper subset budget and charge the exact added account payload.
    code=r"""const fs=require('node:fs'),path=require('node:path'),{gzipSync}=require('node:zlib');const root=process.argv[1],extra=JSON.parse(process.argv[2]),helpers=['sitemap.xml','assets/i18n.json','search/search_index.json',...fs.readdirSync(path.join(root,'assets/javascripts/workers')).filter(n=>/^search\..*\.min\.js$/.test(n)).map(n=>'assets/javascripts/workers/'+n)];const bundled=JSON.parse(fs.readFileSync(path.join(root,'assets/stylesheet-bundle.json'),'utf8'));helpers.push(bundled.bundle,'assets/stylesheet-bundle.json',...extra);let decoded=0,gzip=0;for(const key of helpers){const bytes=fs.readFileSync(path.join(root,key));decoded+=bytes.length;gzip+=gzipSync(bytes).length;}console.log(JSON.stringify({decoded,gzip}));"""
    budgets=json.loads(subprocess.check_output(["node","-e",code,str(candidate.resolve()),json.dumps(list(entries))],text=True))
    assert budgets["decoded"]<6*1024*1024 and budgets["gzip"]<1024*1024,budgets
    payload=sum(len(b) for _,b in expected_test)
    assert payload<=48*1024
    receipt={"bundles":[{"path":p,"sha256":sha(b),"sri":entries[p],"bytes":len(b)} for p,b in expected_test],"worker_version":version,"baselineFiles":len(before),"candidateFiles":len(after),"accountRoutes":account,"changedHTML":changed,"readerMarkers":reader,"shellOldRaw":old_total,"shellNewRaw":new_total,"shellDelta":delta,"accountBytes":payload,"helperBudgetWithAccount":budgets}
    receipt_path.parent.mkdir(parents=True,exist_ok=True);receipt_path.write_text(json.dumps(receipt,indent=2)+"\n")
    print("PASS exact signed artifact overlay/inverse, original assets and helper budgets",json.dumps(receipt))
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("base",type=Path);p.add_argument("candidate",type=Path);p.add_argument("receipt",type=Path);p.add_argument("template",type=Path);a=p.parse_args();run(a.base,a.candidate,a.receipt,a.template)
