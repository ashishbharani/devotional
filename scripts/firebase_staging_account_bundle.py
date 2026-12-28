"""Create a private loopback-only staged account bundle from an exact #325 build.

Never changes repository source, live configuration, or provider data. Run only on
a disposable COPY of a strict build, before serving it on localhost:18763.
"""
from base64 import b64encode
from hashlib import sha1, sha256
import argparse
import json
from pathlib import Path
import re

PROJECT = "divine-hindu-cosmos"
ORIGIN = "http://localhost:18763"
PINS = {
    "abp-firebase-config.js": "c2c44736fd320866047a446a402c27eb0a53e815",
    "abp-firebase.js": "84b93e1f4cb7dbd14f3cca81e7f9ecf3492b592d",
    "abp-favourites.js": "02dbbd7590793e9da4dc3f78fac6026a535e89c3",
    "abp-auth.js": "c910c44885d8568be55c3cc57bfd4d505fb35d6d",
}
NAMES = tuple(PINS)
CONFIG_LINE = b"const config = window.abpFirebaseConfig || {};"
TAG = re.compile(r'<script\s+src="([^"]*javascripts/)(abp-firebase-config\.js|abp-firebase\.js|abp-favourites\.js|abp-auth\.js)"\s*></script>')
READER_MARKER = re.compile(r'<meta name="hdc-reader-release" content="[0-9a-f]{12}">')
MAX_BUNDLE = 128 * 1024
CACHE = "hdc-immutable-firebase-account-v1"

def git_blob(data):
    return sha1(f"blob {len(data)}\0".encode() + data).hexdigest()

def config_checked(config):
    required = {"apiKey","authDomain","projectId","storageBucket","messagingSenderId","appId"}
    if not isinstance(config, dict) or set(config) != required:
        raise ValueError("Expected only the six staging SDK fields")
    if any(not isinstance(v, str) or not v or len(v)>200 or any(ord(c)<32 for c in v) for v in config.values()):
        raise ValueError("Invalid staging configuration field")
    if (config["projectId"] != PROJECT or config["authDomain"] != PROJECT+".firebaseapp.com"
        or config["storageBucket"] not in {PROJECT+".firebasestorage.app",PROJECT+".appspot.com"}
        or not re.fullmatch(r"[0-9]+",config["messagingSenderId"])
        or not re.fullmatch(r"1:[0-9]+:web:[0-9a-f]+",config["appId"])):
        raise ValueError("Staging project identity mismatch")
    if not re.fullmatch(r"[A-Za-z0-9_-]{20,128}",config["apiKey"]):
        raise ValueError("Malformed public SDK key")
    return config

def bundle(assets, config, guest=False):
    if set(assets) != set(NAMES) or any(git_blob(assets[n]) != PINS[n] for n in NAMES):
        raise ValueError("Exact original and safeguards script pins required")
    config = config_checked(config)
    provider = assets["abp-firebase.js"]
    if provider.count(CONFIG_LINE) != 1:
        raise ValueError("Provider binding source changed")
    # Only the compatible staged bundle can see the new configuration.
    # The legacy URL and window.abpFirebaseConfig remain exactly old.
    code = json.dumps(config,sort_keys=True,separators=(",",":"),ensure_ascii=True).encode()
    binding = (b"const config = {};" if guest else
        b'const config = location.origin === "' + ORIGIN.encode() + b'" ? Object.freeze(' + code + b') : {};')
    provider = provider.replace(CONFIG_LINE,binding)
    # One classic synchronous script replaces four adjacent classic scripts.
    # Reject any already-active generation; never replace a live provider.
    data = (b'/* Private loopback account bundle; no global config overwrite. */\n'
            b'(() => {\n"use strict";\n'
            b'if (window.abpFirebase || window.abpFavourites) return;\n'
            + provider + b'\n;\n' + assets["abp-favourites.js"] + b'\n;\n'
            + assets["abp-auth.js"] + b'\n})();\n')
    if len(data)>MAX_BUNDLE:
        raise ValueError("Staging bundle exceeds byte cap")
    digest = sha256(data).hexdigest()
    return "javascripts/firebase-account-"+digest+".js", data

def replace_page(html, entries):
    matches = list(TAG.finditer(html))
    if not matches:
        # Literal Home, standalone studio and other non-account pages.
        if any(n in html for n in NAMES):
            raise ValueError("Unrecognized legacy account-script markup")
        return html, False
    if len(matches)!=4 or tuple(x.group(2) for x in matches)!=NAMES:
        raise ValueError("Account scripts missing, reordered or duplicated")
    if len({x.group(1) for x in matches})!=1:
        raise ValueError("Mixed account script URL prefixes")
    if any(html[a.end():b.start()].strip() for a,b in zip(matches,matches[1:])):
        raise ValueError("Account scripts not adjacent")
    if any(html.count(n)!=1 for n in NAMES):
        raise ValueError("Unrecognized extra account-script reference")
    prefix=matches[0].group(1)
    tag="\n".join('<script src="'+prefix+Path(bundle_path).name+'" integrity="'+integrity+
         '" crossorigin="anonymous"></script>' for bundle_path,integrity in entries)
    return html[:matches[0].start()]+tag+html[matches[-1].end():], True

# The isolated worker verifies bytes independently even if the old runtime
# served a stale/corrupted response. Never use a different asset as fallback.
SW_BLOCK = r'''
  if (!url.search && /^javascripts\/firebase-account-[0-9a-f]{64}\.js$/.test(path)) {
    event.respondWith((async () => {
      const expected = path.slice("javascripts/firebase-account-".length, -3);
      const verify = async response => {
        if (!response || !response.ok || response.type !== "basic") return false;
        const bytes = await response.clone().arrayBuffer();
        if (!bytes.byteLength || bytes.byteLength > 128 * 1024) return false;
        const actual = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
          .map(x => x.toString(16).padStart(2,"0")).join("");
        return actual === expected;
      };
      try {
        const retained = await caches.open("hdc-immutable-firebase-account-v1");
        const cached = await retained.match(request) || await (await caches.open(SHELL_CACHE)).match(request);
        if (await verify(cached)) {
          try { await retained.put(request, cached.clone()); } catch (_) {}
          return cached;
        }
        const response = await fetch(request, {cache:"reload", credentials:"same-origin"});
        if (!(await verify(response))) return Response.error();
        try { await retained.put(request,response.clone()); } catch (_) {}
        return response;
      } catch (_) { return Response.error(); }
    })());
    return;
  }
'''
def worker_rewrite(worker, entries, version):
    v = re.search(r'const VERSION = "[0-9a-f]{12}";',worker)
    shell = re.search(r'^const SHELL = (\[[^\n]+\]);$',worker,re.M)
    key = 'integrity: PRACTICE_GRAPH[new URL(url).pathname.slice(scopeUrl.pathname.length)] || ""'
    anchor = '  const path = url.pathname.slice(scopeUrl.pathname.length);'
    install_anchor = "    await self.skipWaiting();"
    if (not v or not shell or worker.count(key)!=1 or worker.count(anchor)!=1
        or worker.count(install_anchor)!=1 or CACHE in worker):
        raise ValueError("Unexpected exact predecessor worker structure")
    paths=json.loads(shell[1])
    if any(path in paths for path,_ in entries) or not all("javascripts/"+name in paths for name in NAMES):
        raise ValueError("Unexpected shell inventory")
    # Preserve original URLs and pre-cache staged account atomically.
    paths.extend(path for path,_ in entries)
    worker=worker.replace(v[0],f'const VERSION = "{version}";',1)
    worker=worker.replace(shell[0],"const SHELL = "+json.dumps(paths,separators=(",",":"))+";",1)
    integrity_map = json.dumps(dict(entries),separators=(",",":"))
    worker=worker.replace(key,key[:-2]+f'({integrity_map}[new URL(url).pathname.slice(scopeUrl.pathname.length)] || "")',1)
    worker=worker.replace(anchor,anchor+SW_BLOCK,1)
    retain = """
    // Browser SRI validated the staged bundle during shell installation.
    // Retain these exact bytes across future old/new controller replacement.
    const accountRetained = await caches.open(%s);
    for (const accountPath of %s) {
      const accountURL = new URL(accountPath, scopeUrl).href;
      const accountResponse = await cache.match(accountURL);
      if (!accountResponse) throw Error("Staged account shell asset missing");
      await accountRetained.put(accountURL,accountResponse.clone());
    }
""" % (json.dumps(CACHE),json.dumps([path for path,_ in entries]))
    worker=worker.replace(install_anchor,retain+install_anchor,1)
    return worker

def stage(site, config, origin):
    if origin != ORIGIN:
        raise ValueError("Private staging only on the existing loopback origin")
    site = Path(site).resolve()
    if site.name != "firebase-private-staging-site":
        raise ValueError("Use a disposable copy named firebase-private-staging-site")
    assets={n:(site/"javascripts"/n).read_bytes() for n in NAMES}
    bundles=[bundle(assets,config),bundle(assets,config,guest=True)]
    if len({path for path,_ in bundles}) != 2 or any((site/path).exists() for path,_ in bundles):
        raise ValueError("Already staged or duplicate bundle")
    entries=[(path,"sha256-"+b64encode(sha256(data).digest()).decode()) for path,data in bundles]
    worker_path=site/"sw.js"
    worker=worker_path.read_text(encoding="utf-8")
    changes={}
    routes=0
    for page in sorted(site.rglob("*.html")):
        html=page.read_text(encoding="utf-8")
        updated,changed=replace_page(html,entries)
        if changed:
            changes[page]=updated
            routes+=1
    if not routes or not (site/"favourites/index.html") in changes:
        raise ValueError("Missing generated account route")
    # Distinct stage worker version binds exact prior worker and account bytes.
    signature=sha256(worker.encode()+b"\0"+b"\0".join(data for _,data in bundles))
    for page,html in changes.items():
        signature.update(page.relative_to(site).as_posix().encode()+b"\0")
        signature.update(sha256(html.encode()).digest())
    version=signature.hexdigest()[:12]
    new_worker=worker_rewrite(worker,entries,version)
    # Validate the whole plan before touching the disposable output.
    for page in sorted((site/"reader").rglob("*.html")):
        html=changes.get(page,page.read_text(encoding="utf-8"))
        if "hdc-reader-release" in html:
            html,count=READER_MARKER.subn(f'<meta name="hdc-reader-release" content="{version}">',html)
            if count!=1:
                raise ValueError("Invalid Reader release marker")
            changes[page]=html
    for path,data in bundles: (site/path).write_bytes(data)
    for page,html in changes.items():
        page.write_text(html,encoding="utf-8")
    worker_path.write_text(new_worker,encoding="utf-8")
    if any(git_blob((site/"javascripts"/n).read_bytes())!=PINS[n] for n in NAMES):
        raise AssertionError("Legacy asset changed")
    return {"bundles":[{"path":path,"sha256":sha256(data).hexdigest(),"sri":integrity,"bytes":len(data)}
                       for (path,data),(_,integrity) in zip(bundles,entries)],
            "account_routes":routes,"changed_html":len(changes),"worker_version":version,
            "project":PROJECT,"origin":ORIGIN,"legacy_assets_intact":True}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--site",type=Path,required=True)
    p.add_argument("--config",type=Path,required=True)
    p.add_argument("--origin",required=True)
    args=p.parse_args()
    print(json.dumps(stage(args.site,json.loads(args.config.read_text(encoding="utf-8")),args.origin),indent=2))

if __name__=="__main__":
    main()
