"""Verify and unpack the two exact official npm packages into disposable tools.
No repository package/lock changes, no install scripts, no network in this helper.
"""
import base64
import hashlib
import json
from pathlib import Path, PurePosixPath
import sys
import tarfile

PINS={
 "playwright":("1.66.1","sha512-dc9JMi1mUPTn0lNKkxLZQBFbFV3pU2xJjjCKx6mNi20ipII36WjWGsf+Yh/J7HrL5dxl4QtR3G892K/FLabMPw=="),
 "playwright-core":("1.66.1","sha512-lP5efAl+gYWinAxY57w9Nmrx84KG5xTxwNkMp+wygEFVXHLLjSIoVqRqW0DgJlLcTdr4qOKjyiyMb3tLHxJBAg=="),
}
def unpack(root,name):
 version,expected=PINS[name]
 source=root/(name+"-"+version+".tgz")
 data=source.read_bytes()
 actual="sha512-"+base64.b64encode(hashlib.sha512(data).digest()).decode()
 if actual!=expected:raise ValueError("official npm package digest mismatch")
 target=root/"node_modules"/name
 target.mkdir(parents=True,exist_ok=False)
 with tarfile.open(source,"r:gz") as f:
  members=f.getmembers()
  for m in members:
   p=PurePosixPath(m.name)
   if not p.parts or p.parts[0]!="package" or p.is_absolute() or ".." in p.parts or not(m.isfile() or m.isdir()):
    raise ValueError("unsafe package member")
  # Keep the entire verified archive under its own package directory.
  f.extractall(target,filter="data")
 package=target/"package"
 # Move regular verified package members up one level for normal Node resolution.
 for item in package.iterdir():item.rename(target/item.name)
 package.rmdir()
 meta=json.loads((target/"package.json").read_text())
 assert meta["name"]==name and meta["version"]==version
 assert meta.get("dependencies",{})==({"playwright-core":version} if name=="playwright" else {})
 assert not meta.get("optionalDependencies")
 print("Verified official package",name,version,actual)
if __name__=="__main__":
 root=Path(sys.argv[1]).resolve()
 for name in PINS:unpack(root,name)
 browsers=json.loads((root/"node_modules/playwright-core/browsers.json").read_text())["browsers"]
 webkit=next(b for b in browsers if b["name"]=="webkit")
 assert webkit["revision"]=="2413" and webkit["browserVersion"]=="27.2" and webkit["baseHash"]=="89ba57fa07876230a8da067603e79e30281af544"
 print("Verified official WebKit revision",webkit["revision"],webkit["browserVersion"])
