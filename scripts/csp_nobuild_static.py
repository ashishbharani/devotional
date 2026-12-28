#!/usr/bin/env python3
"""Read-only Divine Hindu Cosmos CSP qualification prototype. No production writes.
Requires separately verified normalized artifact inventory and literal reviewed policy manifest.
Browser network is fail-closed: route fulfillment only from verified nonmedia files or exact
synthetic probes; unreachable loopback proxy prevents unhandled public requests.
"""
import argparse, base64, hashlib, html, json, mimetypes, re
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit, urljoin, unquote

ORIGIN="https://ashishbharani.github.io"
PREFIX="/devotional/"
POLICY_MANIFEST_SHA="5880d8cd3f84e8d917b52c323f4c730070cfbbbfc78aa470f53e998d6920a4a8"
EXEC_TYPES={"","text/javascript","application/javascript","module"}
DATA_TYPES={"application/json","application/ld+json"}
MEDIA=re.compile(r"\.(?:mp3|wav|ogg|oga|opus|m4a|aac|flac|mp4|webm|m4v|mov|vtt|srt)$",re.I)
JAVASCRIPT=re.compile(r"javascript:",re.I)
HEX=re.compile(r"^[0-9a-f]{64}$")
def sha(b):return hashlib.sha256(b).hexdigest()
def hash64(s):return base64.b64encode(hashlib.sha256(s.encode("utf-8")).digest()).decode()
def must(ok,msg): 
    if not ok:raise AssertionError(msg)
def clean_url(v):return re.sub(r"[\x00-\x20\x7f]+","",html.unescape(v or ""))
def file_url(path):
    return ORIGIN+PREFIX+(path[:-10] if path.endswith("index.html") else path)
def project_path(url):
    u=urlsplit(url)
    p=unquote(u.path)
    return (u.scheme=="https" and u.netloc=="ashishbharani.github.io" and
            p.startswith(PREFIX) and not any(x in (".","..") for x in p.split("/"))
            and "\\" not in p and "\x00" not in p)

class Page(HTMLParser):
    def __init__(self,path):
        super().__init__(convert_charrefs=False)
        self.path=path; self.scripts=[]; self.data=Counter(); self.external=[]
        self.events=[]; self.jsurls=[]; self.errors=[]; self.csp=[]; self.active=None
        self.svgdepth=0
    def handle_starttag(self,tag,attrs):
        names=[k.lower() for k,v in attrs]; a={k.lower():v for k,v in attrs}
        if tag=="svg":self.svgdepth+=1
        if tag=="base":self.errors.append("unreviewed base element")
        if tag=="script":
            if self.active is not None or len(names)!=len(set(names)):self.errors.append("nested or duplicate script attributes")
            if self.svgdepth:self.errors.append("SVG script")
            self.active=(a,[])
        for k,v in attrs:
            k=k.lower()
            if k.startswith("on"):self.events.append(k)
            if k=="srcdoc":self.errors.append("srcdoc")
            if k in {"src","href","xlink:href","action","formaction","data","poster","srcset"}:
                cv=clean_url(v)
                if (k=="srcset" and JAVASCRIPT.search(cv)) or cv.lower().startswith("javascript:"):self.jsurls.append(k)
        if tag=="meta" and (a.get("http-equiv") or "").lower()=="content-security-policy":self.csp.append(a.get("content") or "")
    def handle_startendtag(self,tag,attrs):
        if tag=="script":self.errors.append("self-closing script")
        self.handle_starttag(tag,attrs)
        if tag=="svg":self.svgdepth=max(0,self.svgdepth-1)
    def handle_data(self,data):
        if self.active is not None:self.active[1].append(data)
    def handle_entityref(self,name):
        if self.active is not None:self.active[1].append("&"+name+";")
    def handle_charref(self,name):
        if self.active is not None:self.active[1].append("&#"+name+";")
    def handle_endtag(self,tag):
        if tag=="svg":self.svgdepth=max(0,self.svgdepth-1)
        if tag!="script":return
        if self.active is None:self.errors.append("stray script close");return
        a,parts=self.active;self.active=None
        body="".join(parts); typ=(a.get("type") or "").strip().lower()
        if typ in DATA_TYPES:
            if "src" in a:self.errors.append("external data script")
            try:json.loads(body)
            except Exception:self.errors.append("invalid JSON data script")
            self.data[typ]+=1;return
        if typ not in EXEC_TYPES:self.errors.append("unreviewed script type:"+typ);return
        if "src" in a:
            if body.strip():self.errors.append("external script with inline body")
            if not a["src"]:self.errors.append("empty script src");return
            url=urljoin(file_url(self.path),a["src"])
            if not project_path(url):self.errors.append("off-project static script")
            else:self.external.append(a["src"])
        elif body.strip():self.scripts.append((hash64(body),body))
        else:self.errors.append("empty executable script body")
    def finish(self):
        self.close()
        if self.active is not None:self.errors.append("unterminated script")
        return self

def parse(path,b):
    must(b"\x00" not in b,path+": NUL")
    text=b.decode("utf-8",errors="strict").replace("\r\n","\n").replace("\r","\n")
    must(not text.startswith("\ufeff"),path+": unexpected BOM")
    p=Page(path);p.feed(text);return p.finish()

class Artifact:
    def __init__(self,root,inventory,inventory_sha,commit):
        self.root=Path(root).resolve()
        raw=Path(inventory).read_bytes()
        must(sha(raw)==inventory_sha,"independent inventory digest mismatch")
        d=json.loads(raw);must(d.get("commit")==commit,"exact post-pager commit mismatch")
        self.files=d.get("files");must(isinstance(self.files,dict) and self.files,"bad normalized inventory")
        for name,pin in self.files.items():
            must(not name.startswith("/") and "\\" not in name and
                 not any(x in (".","..","") for x in name.split("/")) and HEX.fullmatch(pin),"invalid manifest path/pin")
        self.verified=set()
    def read(self,name):
        must(name in self.files,"unmanifested resource: "+name)
        must(not MEDIA.search(name),"media denied: "+name)
        p=(self.root/name).resolve();must(p.is_relative_to(self.root) and p.is_file(),"missing or escaped artifact file: "+name)
        b=p.read_bytes();must(sha(b)==self.files[name],"artifact byte mismatch: "+name);self.verified.add(name);return b

def load_reviewed(path):
    b=Path(path).read_bytes();must(sha(b)==POLICY_MANIFEST_SHA,"reviewed literal manifest changed; require explicit source review")
    m=json.loads(b)
    must(len(m["reviewed"])==14 and m["expectedInlineEvents"]==0,"policy manifest shape")
    for x in m["reviewed"]:must(len(base64.b64decode(x["hash"],validate=True))==32,"hash shape")
    return m

def family(m,path):
    for f in ("home","recitation","legacy"):
        if path==m["families"][f]["path"]:return f
    return "material"

def static_gate(a,m):
    html_paths=sorted(k for k in a.files if k.endswith(".html"))
    must(len(html_paths)==m["htmlCount"],"HTML route inventory drift")
    actual_root={p.relative_to(a.root).as_posix() for p in a.root.rglob("*.html") if p.is_file()}
    must(actual_root==set(html_paths),"extra or missing generated HTML")
    families=Counter(); hashes=Counter(); data=Counter(); errors=[]; srcs=set(); exemplar=None
    for path in html_paths:
        p=parse(path,a.read(path));f=family(m,path);families[f]+=1
        counts=Counter(h for h,b in p.scripts);hashes.update(counts);data.update(p.data)
        conf=m["families"][f]
        if p.events or p.jsurls or p.errors:errors.append((path,{"eventCount":len(p.events),"javascriptURLCount":len(p.jsurls),"errors":p.errors}))
        if len(p.scripts)!=conf["perPage"] or not set(counts)<=set(conf["hashes"]):errors.append((path,"unexpected executable count/hash"))
        if f=="material":
            if any(counts[h]!=1 for h in m["sharedMaterialStatic"]) or sum(counts[h] for h in m["materialScopeVariants"])!=1:errors.append((path,"Material static/scope partition"))
            if exemplar is None:exemplar=next((b for h,b in p.scripts if h==m["sharedMaterialStatic"][0]),None)
        if f=="home" and set(counts)!=set(conf["hashes"]):errors.append((path,"Home four fingerprint partition"))
        if f=="recitation":
            if p.csp!=[conf["csp"]] or p.external!=[conf["external"]] or p.scripts:errors.append((path,"standalone strict CSP / executable scope"))
        if f=="legacy" and p.external:errors.append((path,"legacy must not execute external script"))
        for src in p.external:
            url=urljoin(file_url(path),src);srcs.add(url)
            candidate=unquote(urlsplit(url).path)[len(PREFIX):]
            if candidate not in a.files or MEDIA.search(candidate):errors.append((path,"external script absent from verified inventory"))
    expected=Counter({x["hash"]:x["count"] for x in m["reviewed"]})
    must(not errors,"static gate violations (first 15 routes, no raw payload): "+repr(errors[:15]))
    must(hashes==expected and sum(hashes.values())==m["expectedExecutableBlocks"],"exact reviewed fingerprint/count mismatch")
    must(families==Counter({k:v["count"] for k,v in m["families"].items()}),"route family count mismatch")
    must(data==Counter(m["expectedDataScriptCounts"]),"inert JSON script count changed; review data/source")
    must(exemplar and hash64(exemplar)==m["sharedMaterialStatic"][0],"missing exact approved positive body")
    print(json.dumps({"static":"PASS","html":len(html_paths),"families":families,"inlineHashes":len(hashes),"inlineBlocks":sum(hashes.values()),"inlineEvents":0,"javascriptUrls":0,"data":data,"distinctExternalScriptURLs":len(srcs)}))
    return exemplar

def directive(m,kind="union",project=False,wasm=False):
    h=[x["hash"] for x in m["reviewed"]] if kind=="union" else m["families"][kind]["hashes"]
    src=(ORIGIN+PREFIX) if project else "'self'"
    tokens=[src]+["'sha256-"+x+"'" for x in h]+(["'wasm-unsafe-eval'"] if wasm else [])
    return "base-uri 'self'; object-src 'none'; form-action 'self'; script-src "+" ".join(tokens)+"; script-src-attr 'none'"

SYN=PREFIX+"__hdc_csp_probe__/"
ESCAPE="/__hdc_csp_other_project__/escape.js"
PROBE_JS=r"""
window.__probe={external:true,evalBlocked:false,functionBlocked:false,worker:null,wasm:null,done:false};
try { eval("window.__evalEscaped=true") } catch(e) { window.__probe.evalBlocked=true }
try { new Function("window.__functionEscaped=true")() } catch(e) { window.__probe.functionBlocked=true }
window.__probe.worker=new Promise(resolve=>{
  try { const w=new Worker("./worker.js"); w.onmessage=e=>{resolve(e.data);w.terminate()};w.onerror=()=>resolve("blocked-or-failed"); }
  catch(e){resolve("blocked-or-failed")}
});
window.__probe.wasm=WebAssembly.compile(new Uint8Array([0,97,115,109,1,0,0,0])).then(()=> "compiled",()=> "blocked");
const attempts=[];
for (const src of ["data:text/javascript,window.__dataEscaped%3Dtrue",URL.createObjectURL(new Blob(["window.__blobEscaped=true"],{type:"text/javascript"})),"/ __dummy__".replace(" ",""),"https://invalid.example/never.js","./redirect.js"]) {
  attempts.push(new Promise(resolve=>{
    const s=document.createElement("script");s.src=src;s.onload=()=>resolve("loaded");s.onerror=()=>resolve("blocked-or-failed");
    document.head.append(s);
  }));
}
Promise.all([window.__probe.worker,window.__probe.wasm,...attempts]).then(([worker,wasm,...scripts])=>{window.__probe.worker=worker;window.__probe.wasm=wasm;window.__probe.scripts=scripts;window.__probe.done=true});
"""
PROBE_JS=PROBE_JS.replace('"/ __dummy__".replace(" ","")',json.dumps(ESCAPE+"?direct=1"))

INIT=r"""(() => {
 window.__cspEvents=[]; window.__cspHistoryWitness=0;
 window.abpFindHistory=()=>window.__cspHistoryWitness++;
 document.addEventListener("securitypolicyviolation",e=>{
  const b=e.blockedURI||"";let category=b;
  if(b.startsWith("https://ashishbharani.github.io/"))category=new URL(b).pathname;
  else if(b.startsWith("https://"))category="external";
  else if(b.startsWith("data:"))category="data";
  else if(b.startsWith("blob:"))category="blob";
  const witness={directive:e.effectiveDirective,disposition:e.disposition,blocked:category};
  window.__cspEvents.push(witness);console.debug("__HDC_CSP_EVENT__"+JSON.stringify(witness));
 });
})();"""

def probe_html(body):
    # A real project script body is positively exercised; the mutated body
    # attempts to run a sentinel and MUST NOT get the reviewed digest.
    return ("<!doctype html><meta charset=utf-8><title>synthetic CSP qualification</title>"
      "<script>"+body+"</script><script>"+body+"\nwindow.__modifiedEscaped=true;</script>"
      '<button id="event" onclick="window.__eventEscaped=true">event</button>'
      '<a id="javascript" href="javascript:window.__javascriptEscaped=true;void 0">javascript URL</a>'
      '<script src="./probe.js"></script>').encode()

def make_route(a,m,headers,body,requests,synthetic=False,strict_families=False):
    def route(r):
        q=r.request; u=urlsplit(q.url);path=unquote(u.path)
        requests.append({"type":q.resource_type,"path":path if u.netloc=="ashishbharani.github.io" else "off-origin"})
        if q.resource_type=="media" or MEDIA.search(path):return r.abort()
        # All responses below are synthetic, not real network/external scripts.
        if synthetic and u.netloc=="ashishbharani.github.io":
            if path==SYN+"index.html":return r.fulfill(status=200,body=probe_html(body),content_type="text/html",headers=headers)
            if path==SYN+"probe.js":return r.fulfill(status=200,body=PROBE_JS,content_type="text/javascript")
            if path==SYN+"worker.js":return r.fulfill(status=200,body="postMessage('ok')",content_type="text/javascript")
            if path==SYN+"redirect.js":return r.fulfill(status=302,headers={"Location":ORIGIN+ESCAPE+"?redirect=1"})
            if path==ESCAPE:
                marker="__redirectEscaped" if u.query=="redirect=1" else "__directEscaped"
                return r.fulfill(status=200,body="window."+marker+"=true",content_type="text/javascript")
        if not project_path(q.url):return r.abort()
        name=path[len(PREFIX):]
        if not name or name.endswith("/"):name+="index.html"
        if name not in a.files:return r.fulfill(status=404,body="unavailable in exact offline replay")
        raw=a.read(name);mime=mimetypes.guess_type(name)[0] or "application/octet-stream"
        if name.endswith((".mjs",".js")):mime="text/javascript"
        if name.endswith(".wasm"):mime="application/wasm"
        h={"Cache-Control":"no-store"}
        if name.endswith(".html"):
            f=family(m,name)
            if f not in ("recitation","legacy"):
                h.update(headers)
                if strict_families:
                    # Only enable after the union cross-document proof.
                    h["Content-Security-Policy"]=directive(m,kind=f,project=True)
            elif f=="legacy" and strict_families:h.update({"Content-Security-Policy":"script-src 'none'; script-src-attr 'none'"})
            # standalone source meta remains untouched, never relaxed.
        return r.fulfill(status=200,body=raw,content_type=mime,headers=h)
    return route

def do_synthetic(browser,a,m,body,mode,project,wasm=False):
    req=[];policy=directive(m,project=project,wasm=wasm);key="Content-Security-Policy-Report-Only" if mode=="report-only" else "Content-Security-Policy"
    ctx=browser.new_context(service_workers="block");ctx.add_init_script(INIT)
    ctx.route("**/*",make_route(a,m,{key:policy},body,req,synthetic=True))
    p=ctx.new_page()
    try:
        response=p.goto(ORIGIN+SYN+"index.html",wait_until="load")
        must(response and response.status==200 and response.headers.get(key.lower())==policy,"actual CSP response header not observed")
        p.evaluate("window.dispatchEvent(new PopStateEvent('popstate'))")
        p.locator("#event").click();p.locator("#javascript").click()
        p.wait_for_function("window.__probe?.done===true")
        if mode=="enforce":
            p.wait_for_function("window.__cspEvents.some(e=>e.disposition==='enforce'&&e.blocked==='inline') && window.__cspEvents.some(e=>e.disposition==='enforce'&&e.blocked==='eval')")
        else:
            p.wait_for_function("window.__cspEvents.some(e=>e.disposition==='report')")
        p.wait_for_load_state("load")
        observed=p.evaluate("""()=>({history:window.__cspHistoryWitness,probe:window.__probe,events:window.__cspEvents,
          escaped:Object.fromEntries(['modified','event','javascript','eval','function','data','blob','direct','redirect'].map(k=>[k,!!window['__'+k+'Escaped']]))})""")
        print(json.dumps({"synthetic":mode,"projectPath":project,"wasm":wasm,"observed":observed,"requests":req}))
        must(observed["probe"]["external"] and observed["probe"]["worker"]=="ok","positive external script or local worker failed")
        must(observed["history"]>0,"approved real inline hash did not execute")
        if mode=="enforce":
            must(observed["history"]==1,"modified copy executed alongside approved body")
            for k in ("modified","event","javascript","eval","function","data","blob"):
                must(not observed["escaped"][k],"unexpected executable sentinel: "+k)
            must(observed["probe"]["evalBlocked"] and observed["probe"]["functionBlocked"],"runtime eval not blocked")
            must(observed["probe"]["wasm"]==("compiled" if wasm else "blocked"),"WASM exception behavior differs; review browser")
            if project:
                must(not observed["escaped"]["direct"],"project path failed to block direct off-project script")
                # Path matching after redirect may be ignored by browser CSP.
                # Do not hide this: fail strict-path assurance when escape was requested or executed.
                redirect_requested=any(x["path"]==ESCAPE and x["type"]=="script" for x in req)
                direct_blocked=any(x["blocked"]==ESCAPE and x["disposition"]=="enforce" for x in observed["events"])
                must(direct_blocked,"missing enforced off-project path violation")
                must(not observed["escaped"]["redirect"] and not redirect_requested,
                     "strict project-path limitation: same-host redirect reached off-project script (synthetic only)")
        else:
            must(any(x["disposition"]=="report" for x in observed["events"]),"report-only policy not observed")
            must(observed["escaped"]["modified"],"report-only unexpectedly prevented harmless mutation probe")
    finally:ctx.close()

def doc_id(p):return p.evaluate("()=>({origin:performance.timeOrigin,marker:window.__hdcCspDocumentMarker||null})")
def do_nav(browser,a,m,mode,project=False,strict_families=False):
    req=[];policy=directive(m,project=project);key="Content-Security-Policy-Report-Only" if mode=="report-only" else "Content-Security-Policy"
    ctx=browser.new_context(viewport={"width":390,"height":844},service_workers="block",reduced_motion="reduce")
    ctx.add_init_script(INIT);ctx.route("**/*",make_route(a,m,{key:policy},"",req,strict_families=strict_families))
    p=ctx.new_page(); all_events=[]; doc_headers=[]
    def console(msg):
        value=msg.text
        if value.startswith("__HDC_CSP_EVENT__"):
            all_events.append(json.loads(value[len("__HDC_CSP_EVENT__"):]))
    def response(res):
        if res.request.is_navigation_request() and res.request.frame==p.main_frame:
            doc_headers.append((urlsplit(res.url).path,res.headers.get(key.lower())))
    p.on("console",console);p.on("response",response)
    try:
        r=p.goto(ORIGIN+PREFIX+"find/",wait_until="load");must(r and r.headers.get(key.lower()),"actual route header missing")
        p.locator("#abp-q").wait_for(state="visible")
        p.evaluate("window.__hdcCspDocumentMarker='find'");old=doc_id(p)
        forms=p.locator(".hdc-find-forms");forms.locator(":scope > summary").click()
        forms.locator('details[name="find-devotional-form"] > summary').filter(has_text=re.compile("^Scripture$")).click()
        go=forms.get_by_role("link",name="Open Scriptures and Books Library",exact=True);must(go.is_visible(),"contextual Library link absent")
        go.click();p.wait_for_url(ORIGIN+PREFIX+"library/");p.locator("#hdc-library-query").wait_for(state="visible")
        must(doc_id(p)==old,"Material contextual direct route should retain same document")
        p.go_back();p.wait_for_url(ORIGIN+PREFIX+"find/");p.locator("#abp-q").wait_for(state="visible");must(doc_id(p)==old,"contextual Back lost document")
        boundaries=[]
        for room,selector in [("library","#hdc-library-query"),("panchang",".hdc-panchang-glance")]:
            prior=doc_id(p)
            gateway=p.locator('.hdc-bottom-navigation a[data-living-room="'+room+'"]')
            p.wait_for_function("room=>document.querySelector('.hdc-bottom-navigation a[data-living-room='+room+']')?.hash==='#'+room",arg=room)
            gateway.click();p.wait_for_url(ORIGIN+PREFIX+"#"+room);p.wait_for_function("room=>document.documentElement.dataset.roomActive===room",arg=room)
            home=doc_id(p);must(home["origin"]!=prior["origin"] and home["marker"] is None,"animated Home gateway did not establish new document")
            cta=p.locator("#"+room+" .gal-copy .action.primary");must(cta.evaluate("a=>a.href")==ORIGIN+PREFIX+room+"/","canonical full CTA changed")
            cta.click();p.wait_for_url(ORIGIN+PREFIX+room+"/");p.locator(selector).wait_for(state="visible")
            inner=doc_id(p);must(inner["origin"]!=home["origin"],"Home CTA did not create new Material document")
            boundaries.append({"room":room,"innerToHomeNewDocument":True,"homeToInnerNewDocument":True})
            p.go_back();p.wait_for_url(ORIGIN+PREFIX+"#"+room);p.wait_for_function("room=>document.documentElement.dataset.roomActive===room",arg=room)
            p.go_back();p.wait_for_url(ORIGIN+PREFIX+"find/");p.locator("#abp-q").wait_for(state="visible")
        print(json.dumps({"nav":mode,"projectPath":project,"strictFamilies":strict_families,"crossDocumentWitnesses":boundaries,"contextualSameDocument":True,"contextualBackSameDocument":True,"eventsAllDocuments":all_events,"documentHeaders":doc_headers,"requests":len(req)}))
        must(len(doc_headers)>=5 and all(h for path,h in doc_headers),"missing actual CSP header on document transition")
        must(not any(x["path"]=="off-origin" for x in req),"guest attempted off-origin request; synthetic network denied")
        must(not all_events,"guest policy violation across navigation (report-only/enforce): "+repr(all_events[:10]))
    finally:ctx.close()

def main():
    p=argparse.ArgumentParser();p.add_argument("--root",required=True);p.add_argument("--inventory",required=True);p.add_argument("--inventory-sha",required=True);p.add_argument("--commit",required=True);p.add_argument("--reviewed",required=True);p.add_argument("--chrome");p.add_argument("--mode",choices=("static","synthetic","nav"),default="static");p.add_argument("--policy",choices=("report-only","enforce"),default="report-only");p.add_argument("--project-path",action="store_true");p.add_argument("--wasm-probe",action="store_true");p.add_argument("--strict-families",action="store_true");p.add_argument("--union-proof");p.add_argument("--union-proof-sha");args=p.parse_args()
    must(HEX.fullmatch(args.inventory_sha) and re.fullmatch(r"[0-9a-f]{40}",args.commit),"exact digest/commit input")
    m=load_reviewed(args.reviewed);must(args.commit!=m["baselineCommit"],"old live baseline still contains pager event and standalone inline: wait post-pager/post-standalone signed artifact")
    a=Artifact(args.root,args.inventory,args.inventory_sha,args.commit);body=static_gate(a,m)
    if args.mode=="static":return
    if args.strict_families:
        must(args.mode=="nav" and args.policy=="enforce" and args.project_path and args.union_proof and args.union_proof_sha,"family-specific check requires independently supplied exact full union document-boundary proof")
        raw=Path(args.union_proof).read_bytes();must(sha(raw)==args.union_proof_sha,"union proof receipt mismatch")
        proof=json.loads(raw);required={"home-logo","home-primary","library-gateway","panchang-gateway","cta","contextual-direct","back-forward","direct-bookmarks","no-js"}
        must(proof.get("commit")==args.commit and proof.get("passed") is True and proof.get("policy")=="union-enforce" and set(proof.get("covers",[]))>=required,"full exact cross-family proof unavailable; keep union")
    from playwright.sync_api import sync_playwright
    # All intercepted HTTPS requests are fulfilled from immutable artifact/synthetic
    # bytes. The unreachable loopback proxy denies unhandled external requests.
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=args.chrome,args=["--disable-background-networking","--disable-dev-shm-usage"],proxy={"server":"http://127.0.0.1:1"})
        try:
            if args.mode=="synthetic":do_synthetic(b,a,m,body,args.policy,args.project_path,args.wasm_probe)
            else:do_nav(b,a,m,args.policy,args.project_path,args.strict_families)
        finally:b.close()

if __name__=="__main__":main()
